import hashlib
import hmac
import json
import logging

from django.conf import settings
from django.contrib.auth.models import User
from django.contrib.auth.tokens import default_token_generator
from django.db import IntegrityError, transaction
from django.db.models import Q
from django.utils import timezone
from django.utils.encoding import force_bytes, force_str
from django.utils.http import urlsafe_base64_decode, urlsafe_base64_encode
from requests import RequestException
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from .models import Campaign, CampaignDispatch, Contact, SubscriptionProfile, WebhookEventLog
from .serializers import (
    CampaignSerializer,
    ContactSerializer,
    PasswordResetConfirmSerializer,
    PasswordResetRequestSerializer,
    enforce_contact_limit,
)
from .services import GowaClient, mark_campaign_if_finished, parse_contacts_excel

logger = logging.getLogger(__name__)


class PasswordResetRequestView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "password_reset_request"

    def post(self, request):
        serializer = PasswordResetRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        value = serializer.validated_data["email_or_username"]

        user = None
        if "@" in value:
            user = User.objects.filter(email__iexact=value).first()
        else:
            user = User.objects.filter(username__iexact=value).first()

        debug_payload = {}
        if user:
            uid = urlsafe_base64_encode(force_bytes(user.pk))
            token = default_token_generator.make_token(user)
            frontend_url = getattr(settings, "FRONTEND_RESET_PASSWORD_URL", "http://localhost:5173/reset-password")
            reset_url = f"{frontend_url}?uid={uid}&token={token}"
            logger.warning("Password reset link for %s: %s", user.username, reset_url)
            if settings.DEBUG:
                debug_payload = {"uid": uid, "token": token, "reset_url": reset_url}

        return Response(
            {
                "detail": "Si la cuenta existe, recibirás instrucciones para restablecer la contraseña.",
                **debug_payload,
            }
        )


class PasswordResetConfirmView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "password_reset_confirm"

    def post(self, request):
        serializer = PasswordResetConfirmSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        uid = serializer.validated_data["uid"]
        token = serializer.validated_data["token"]
        password = serializer.validated_data["new_password"]

        try:
            user_id = force_str(urlsafe_base64_decode(uid))
            user = User.objects.get(pk=user_id)
        except (TypeError, ValueError, OverflowError, User.DoesNotExist):
            return Response({"detail": "Token inválido."}, status=400)

        if not default_token_generator.check_token(user, token):
            return Response({"detail": "Token inválido o expirado."}, status=400)

        user.set_password(password)
        user.save(update_fields=["password"])
        return Response({"detail": "Contraseña actualizada correctamente."})


class MeView(APIView):
    def get(self, request):
        profile, _ = SubscriptionProfile.objects.get_or_create(user=request.user, defaults={"tier": "free"})

        return Response(
            {
                "id": request.user.id,
                "username": request.user.username,
                "email": request.user.email,
                "gowa_device_id": profile.gowa_device_id,
                "deployment_mode": settings.DEPLOYMENT_MODE,
                "free_tier_unlimited": settings.FREE_TIER_UNLIMITED,
                "free_tier_contact_limit": settings.FREE_TIER_CONTACT_LIMIT,
                "free_tier_schedule_limit": settings.FREE_TIER_SCHEDULE_LIMIT,
                "monthly_price_usd": settings.MONTHLY_PRICE_USD,
            }
        )

    def post(self, request):
        device_id = str(request.data.get("gowa_device_id", "")).strip()
        profile, _ = SubscriptionProfile.objects.get_or_create(user=request.user, defaults={"tier": "free"})
        profile.gowa_device_id = device_id
        profile.save(update_fields=["gowa_device_id"])
        return Response({"gowa_device_id": profile.gowa_device_id})


class GowaDeviceListView(APIView):
    def get(self, request):
        client = GowaClient()
        try:
            data = client.list_devices()
        except RequestException as exc:
            return Response({"detail": f"No se pudo listar dispositivos en gowa: {exc}"}, status=502)
        return Response(data)

    def post(self, request):
        client = GowaClient()
        device_id = str(request.data.get("device_id", "")).strip()
        try:
            data = client.create_device(device_id=device_id)
        except RequestException as exc:
            return Response({"detail": f"No se pudo crear dispositivo en gowa: {exc}"}, status=502)
        return Response(data)


class GowaDeviceStatusView(APIView):
    def get(self, request, device_id):
        client = GowaClient()
        try:
            data = client.device_status(device_id=device_id)
        except RequestException as exc:
            return Response({"detail": f"No se pudo consultar estado del dispositivo: {exc}"}, status=502)
        return Response(data)


class GowaDeviceLoginQrView(APIView):
    def post(self, request, device_id):
        client = GowaClient()
        try:
            data = client.login_qr(device_id=device_id)
        except RequestException as exc:
            return Response({"detail": f"No se pudo iniciar login por QR: {exc}"}, status=502)
        return Response(data)


class GowaDeviceLoginCodeView(APIView):
    def post(self, request, device_id):
        phone = str(request.data.get("phone", "")).strip()
        if not phone:
            return Response({"detail": "Debe enviar 'phone' para login con código."}, status=400)
        client = GowaClient()
        try:
            data = client.login_with_code(device_id=device_id, phone=phone)
        except RequestException as exc:
            return Response({"detail": f"No se pudo iniciar login por código: {exc}"}, status=502)
        return Response(data)


class GowaDeviceWsUrlView(APIView):
    def get(self, request):
        device_id = str(request.query_params.get("device_id", "")).strip()
        if not device_id:
            return Response({"detail": "Debe enviar device_id como query param."}, status=400)
        client = GowaClient()
        return Response({"device_id": device_id, "ws_url": client.websocket_url(device_id=device_id)})


class GowaWebhookView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        body = request.body or b""
        signature = request.headers.get("X-Hub-Signature-256", "")
        payload = {}
        if body:
            try:
                payload = json.loads(body.decode("utf-8"))
            except (UnicodeDecodeError, json.JSONDecodeError):
                payload = {}

        signature_valid = None
        if settings.GOWA_WEBHOOK_SECRET:
            expected = hmac.new(
                settings.GOWA_WEBHOOK_SECRET.encode("utf-8"),
                body,
                hashlib.sha256,
            ).hexdigest()
            signature_valid = hmac.compare_digest(
                signature.replace("sha256=", ""),
                expected,
            )

        headers_snapshot = {
            "x_hub_signature_256": signature,
            "content_type": request.headers.get("Content-Type", ""),
            "user_agent": request.headers.get("User-Agent", ""),
        }

        WebhookEventLog.objects.create(
            event=str(payload.get("event", "")),
            device_id=str(payload.get("device_id", "")),
            signature=signature,
            signature_valid=signature_valid,
            headers=headers_snapshot,
            payload=payload if isinstance(payload, dict) else {},
            raw_body=body.decode("utf-8", errors="replace"),
        )

        return Response({"ok": True, "signature_valid": signature_valid}, status=200)


class GowaWebhookLogListView(APIView):
    def get(self, request):
        try:
            requested_limit = int(request.query_params.get("limit", "50"))
        except (TypeError, ValueError):
            requested_limit = 50
        limit = min(max(requested_limit, 1), 200)
        rows = (
            WebhookEventLog.objects.values(
                "id",
                "event",
                "device_id",
                "signature_valid",
                "headers",
                "payload",
                "created_at",
            )
            .order_by("-created_at")[:limit]
        )
        return Response({"count": len(rows), "results": list(rows)})


class ContactViewSet(viewsets.ModelViewSet):
    serializer_class = ContactSerializer

    def get_queryset(self):
        qs = Contact.objects.filter(owner=self.request.user)
        search = self.request.query_params.get("search")
        has_notes = self.request.query_params.get("has_notes")
        ordering = self.request.query_params.get("ordering", "-created_at")
        if search:
            qs = qs.filter(Q(name__icontains=search) | Q(phone__icontains=search))
        if has_notes == "true":
            qs = qs.exclude(notes__exact="")
        elif has_notes == "false":
            qs = qs.filter(Q(notes__exact="") | Q(notes__isnull=True))
        if ordering in {"created_at", "-created_at", "name", "-name", "phone", "-phone"}:
            return qs.order_by(ordering)
        return qs.order_by("-created_at")

    def perform_create(self, serializer):
        serializer.save(owner=self.request.user)

    @action(detail=False, methods=["post"], url_path="upload-create")
    def upload_create(self, request):
        file_obj = request.FILES.get("file")
        if not file_obj:
            return Response({"detail": "Debe adjuntar un archivo Excel."}, status=400)

        try:
            parsed_rows = parse_contacts_excel(file_obj)
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=400)

        existing = set(Contact.objects.filter(owner=request.user).values_list("phone", flat=True))
        new_contacts = sum(1 for r in parsed_rows if r.phone not in existing)
        enforce_contact_limit(request.user, new_contacts=new_contacts)

        created = 0
        skipped = 0
        for row in parsed_rows:
            try:
                Contact.objects.create(
                    owner=request.user,
                    name=row.name,
                    phone=row.phone,
                    notes=row.notes,
                )
                created += 1
            except IntegrityError:
                skipped += 1
        return Response({"created": created, "skipped": skipped})

    @action(detail=False, methods=["post"], url_path="upload-upsert")
    def upload_upsert(self, request):
        file_obj = request.FILES.get("file")
        if not file_obj:
            return Response({"detail": "Debe adjuntar un archivo Excel."}, status=400)

        try:
            parsed_rows = parse_contacts_excel(file_obj)
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=400)

        existing = set(Contact.objects.filter(owner=request.user).values_list("phone", flat=True))
        new_contacts = sum(1 for r in parsed_rows if r.phone not in existing)
        enforce_contact_limit(request.user, new_contacts=new_contacts)

        created = 0
        updated = 0
        for row in parsed_rows:
            _, was_created = Contact.objects.update_or_create(
                owner=request.user,
                phone=row.phone,
                defaults={"name": row.name, "notes": row.notes},
            )
            if was_created:
                created += 1
            else:
                updated += 1
        return Response({"created": created, "updated": updated})

    @action(detail=False, methods=["post"], url_path="upload-replace")
    def upload_replace(self, request):
        file_obj = request.FILES.get("file")
        if not file_obj:
            return Response({"detail": "Debe adjuntar un archivo Excel."}, status=400)

        try:
            parsed_rows = parse_contacts_excel(file_obj)
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=400)

        unique_by_phone = {}
        for row in parsed_rows:
            unique_by_phone[row.phone] = row

        new_total = len(unique_by_phone)
        current_total = request.user.contacts.count()
        enforce_contact_limit(request.user, new_contacts=max(0, new_total - current_total))
        if settings.DEPLOYMENT_MODE == "service" and not settings.FREE_TIER_UNLIMITED:
            profile, _ = SubscriptionProfile.objects.get_or_create(
                user=request.user, defaults={"tier": "free"}
            )
            if profile.tier == "free" and new_total > settings.FREE_TIER_CONTACT_LIMIT:
                return Response(
                    {
                        "detail": f"Plan free excedido: máximo {settings.FREE_TIER_CONTACT_LIMIT} contactos en modo servicio."
                    },
                    status=400,
                )

        with transaction.atomic():
            Contact.objects.filter(owner=request.user).delete()
            Contact.objects.bulk_create(
                [
                    Contact(owner=request.user, name=row.name, phone=row.phone, notes=row.notes)
                    for row in unique_by_phone.values()
                ]
            )

        return Response({"replaced": new_total})


class CampaignViewSet(viewsets.ModelViewSet):
    serializer_class = CampaignSerializer

    def get_queryset(self):
        qs = Campaign.objects.filter(owner=self.request.user).prefetch_related("dispatches__contact")
        search = self.request.query_params.get("search")
        status_filter = self.request.query_params.get("status")
        is_active = self.request.query_params.get("is_active")
        if search:
            qs = qs.filter(Q(title__icontains=search) | Q(text__icontains=search))
        if status_filter:
            qs = qs.filter(status=status_filter)
        if is_active in {"true", "false"}:
            qs = qs.filter(is_active=(is_active == "true"))
        return qs

    def perform_create(self, serializer):
        serializer.save(owner=self.request.user)

    def destroy(self, request, *args, **kwargs):
        campaign = self.get_object()
        image = campaign.image
        response = super().destroy(request, *args, **kwargs)
        if image:
            image.delete(save=False)
        return response

    @action(detail=True, methods=["post"], url_path="set-active")
    def set_active(self, request, pk=None):
        campaign = self.get_object()
        raw_value = request.data.get("is_active", True)
        is_active = str(raw_value).lower() in ["1", "true", "yes", "on"]
        campaign.is_active = is_active
        campaign.save(update_fields=["is_active", "updated_at"])
        return Response({"id": campaign.id, "is_active": campaign.is_active})

    @action(detail=True, methods=["post"], url_path="process-now")
    def process_now(self, request, pk=None):
        campaign = self.get_object()
        if not campaign.is_active:
            return Response({"detail": "La campaña está inactiva."}, status=400)

        due = (
            CampaignDispatch.objects.filter(
                campaign=campaign,
                campaign__is_active=True,
                status="pending",
                scheduled_for__lte=timezone.now(),
            )
            .select_related("contact")
            .order_by("scheduled_for")[:10]
        )
        client = GowaClient()
        processed = 0
        for item in due:
            _send_dispatch(item, client)
            processed += 1
        mark_campaign_if_finished(campaign)
        return Response({"processed": processed})


def _send_dispatch(dispatch: CampaignDispatch, client: GowaClient):
    device_id = _resolve_dispatch_device_id(dispatch)
    try:
        result = client.send_campaign_message(
            phone=dispatch.contact.phone,
            text=dispatch.campaign.text,
            link=dispatch.campaign.link,
            image_field=dispatch.campaign.image,
            device_id=device_id,
        )
        dispatch.status = "sent"
        dispatch.sent_at = timezone.now()
        dispatch.gowa_message_id = str((result.get("results") or {}).get("id", ""))
        dispatch.error = ""
    except Exception as exc:
        dispatch.status = "failed"
        dispatch.error = str(exc)
    dispatch.save(update_fields=["status", "sent_at", "gowa_message_id", "error", "updated_at"])


def _resolve_dispatch_device_id(dispatch: CampaignDispatch) -> str:
    campaign_device = (dispatch.campaign.gowa_device_id or "").strip()
    if campaign_device:
        return campaign_device
    profile, _ = SubscriptionProfile.objects.get_or_create(
        user=dispatch.campaign.owner, defaults={"tier": "free"}
    )
    profile_device = (profile.gowa_device_id or "").strip()
    if profile_device:
        return profile_device
    return settings.GOWA_DEVICE_ID
