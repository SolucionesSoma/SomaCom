import re
from datetime import timedelta
from pathlib import Path

from django.conf import settings
from django.core.validators import validate_email
from django.utils import timezone
from django.utils.html import strip_tags
from rest_framework import serializers

from .models import Campaign, CampaignDispatch, Contact, SubscriptionProfile
from .services import build_random_schedule


def sanitize_text(value: str, max_len: int, field_name: str) -> str:
    cleaned = strip_tags((value or "").strip())
    cleaned = re.sub(r"[\x00-\x08\x0B\x0C\x0E-\x1F]", "", cleaned)
    if len(cleaned) > max_len:
        raise serializers.ValidationError(f"{field_name} excede {max_len} caracteres.")
    return cleaned


def normalize_phone(phone: str) -> str:
    digits = re.sub(r"\D+", "", phone or "")
    if not digits:
        raise serializers.ValidationError("El teléfono es obligatorio.")
    if len(digits) < 8 or len(digits) > 20:
        raise serializers.ValidationError("El teléfono debe tener entre 8 y 20 dígitos.")
    return digits


class ContactSerializer(serializers.ModelSerializer):
    class Meta:
        model = Contact
        fields = ("id", "name", "phone", "notes", "created_at", "updated_at")
        read_only_fields = ("id", "created_at", "updated_at")

    def validate_name(self, value):
        cleaned = sanitize_text(value, 150, "Nombre")
        if not re.match(r"^[\w\s\-\.\(\)\+]+$", cleaned):
            raise serializers.ValidationError("El nombre contiene caracteres no permitidos.")
        return cleaned

    def validate_phone(self, value):
        return normalize_phone(value)

    def validate_notes(self, value):
        return sanitize_text(value, 1000, "Notas")

    def create(self, validated_data):
        user = validated_data.pop("owner", self.context["request"].user)
        enforce_contact_limit(user, new_contacts=1)
        return Contact.objects.create(owner=user, **validated_data)


class DispatchSerializer(serializers.ModelSerializer):
    contact_name = serializers.CharField(source="contact.name", read_only=True)
    contact_phone = serializers.CharField(source="contact.phone", read_only=True)

    class Meta:
        model = CampaignDispatch
        fields = (
            "id",
            "contact",
            "contact_name",
            "contact_phone",
            "scheduled_for",
            "status",
            "sent_at",
            "error",
        )


class CampaignSerializer(serializers.ModelSerializer):
    dispatches = DispatchSerializer(many=True, read_only=True)
    contact_ids = serializers.ListField(
        child=serializers.IntegerField(min_value=1), write_only=True, required=False
    )

    class Meta:
        model = Campaign
        fields = (
            "id",
            "title",
            "text",
            "link",
            "image",
            "send_to_all",
            "is_active",
            "gowa_device_id",
            "start_at",
            "end_at",
            "status",
            "created_at",
            "updated_at",
            "contact_ids",
            "dispatches",
        )
        read_only_fields = ("id", "status", "created_at", "updated_at", "gowa_device_id")

    def validate_title(self, value):
        return sanitize_text(value, 200, "Título")

    def validate_text(self, value):
        return sanitize_text(value, 4000, "Texto")

    def validate(self, attrs):
        current = self.instance
        text = attrs.get("text", getattr(current, "text", ""))
        link = attrs.get("link", getattr(current, "link", ""))
        image = attrs.get("image", getattr(current, "image", None))
        if not text and not link and not image:
            raise serializers.ValidationError("Debe incluir texto, link o imagen.")
        if image:
            suffix = Path(image.name).suffix.lower().lstrip(".")
            allowed_exts = settings.ALLOWED_CAMPAIGN_IMAGE_EXTENSIONS
            if suffix not in allowed_exts:
                allowed_text = ", ".join(f".{ext}" for ext in allowed_exts)
                raise serializers.ValidationError(
                    {"image": f"Formato no permitido. Solo se aceptan {allowed_text}."}
                )

        start_at = attrs.get("start_at", getattr(self.instance, "start_at", None))
        end_at = attrs.get("end_at", getattr(self.instance, "end_at", None))
        if start_at and end_at:
            if end_at <= start_at:
                raise serializers.ValidationError("end_at debe ser mayor que start_at.")
            if end_at < timezone.now() - timedelta(minutes=1):
                raise serializers.ValidationError("No puede programar campañas completamente en el pasado.")
        return attrs

    def create(self, validated_data):
        user = validated_data.pop("owner", self.context["request"].user)
        request = self.context["request"]
        header_device_id = (request.headers.get("X-Device-Id") or "").strip()
        contact_ids = validated_data.pop("contact_ids", [])
        if not contact_ids and hasattr(request.data, "getlist"):
            contact_ids = [int(x) for x in request.data.getlist("contact_ids") if str(x).strip()]

        send_to_all = validated_data.get("send_to_all", False)
        if send_to_all:
            contacts = list(Contact.objects.filter(owner=user).order_by("id"))
        else:
            contacts = list(Contact.objects.filter(owner=user, id__in=contact_ids).order_by("id"))

        if not contacts:
            raise serializers.ValidationError({"contact_ids": "Debe seleccionar al menos un contacto."})

        enforce_schedule_limit(user, new_schedules=1)

        profile, _ = SubscriptionProfile.objects.get_or_create(user=user, defaults={"tier": "free"})
        effective_device_id = header_device_id or profile.gowa_device_id or settings.GOWA_DEVICE_ID
        if header_device_id and profile.gowa_device_id != header_device_id:
            profile.gowa_device_id = header_device_id
            profile.save(update_fields=["gowa_device_id"])

        validated_data["gowa_device_id"] = effective_device_id
        campaign = Campaign.objects.create(owner=user, status="scheduled", **validated_data)
        _rebuild_pending_dispatches(campaign, contacts)
        return campaign

    def update(self, instance, validated_data):
        request = self.context["request"]
        header_device_id = (request.headers.get("X-Device-Id") or "").strip()
        profile, _ = SubscriptionProfile.objects.get_or_create(
            user=instance.owner, defaults={"tier": "free"}
        )
        if header_device_id and profile.gowa_device_id != header_device_id:
            profile.gowa_device_id = header_device_id
            profile.save(update_fields=["gowa_device_id"])

        effective_device_id = header_device_id or profile.gowa_device_id or settings.GOWA_DEVICE_ID
        old_image = instance.image
        incoming_image = validated_data.get("image", None)
        contact_ids = validated_data.pop("contact_ids", None)
        if contact_ids is None and hasattr(request.data, "getlist"):
            raw_ids = [x for x in request.data.getlist("contact_ids") if str(x).strip()]
            contact_ids = [int(x) for x in raw_ids] if raw_ids else None

        changed_schedule_inputs = any(
            key in validated_data for key in ["start_at", "end_at", "send_to_all"]
        ) or contact_ids is not None

        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        if effective_device_id:
            instance.gowa_device_id = effective_device_id
        instance.save()
        if incoming_image and old_image and old_image.name != instance.image.name:
            old_image.delete(save=False)

        if changed_schedule_inputs:
            if instance.send_to_all:
                contacts = list(Contact.objects.filter(owner=instance.owner).order_by("id"))
            else:
                ids = contact_ids or list(instance.dispatches.values_list("contact_id", flat=True).distinct())
                contacts = list(Contact.objects.filter(owner=instance.owner, id__in=ids).order_by("id"))

            if not contacts:
                raise serializers.ValidationError({"contact_ids": "Debe seleccionar al menos un contacto."})

            _rebuild_pending_dispatches(instance, contacts)
            instance.status = "scheduled"
            instance.save(update_fields=["status", "updated_at"])

        return instance


class PasswordResetRequestSerializer(serializers.Serializer):
    email_or_username = serializers.CharField(max_length=150)
    whatsapp_phone = serializers.CharField(max_length=32)

    def validate_email_or_username(self, value):
        cleaned = sanitize_text(value, 150, "Usuario/Email")
        if "@" in cleaned:
            validate_email(cleaned)
        return cleaned

    def validate_whatsapp_phone(self, value):
        return normalize_phone(value)


class PasswordResetConfirmSerializer(serializers.Serializer):
    email_or_username = serializers.CharField(max_length=150)
    whatsapp_phone = serializers.CharField(max_length=32)
    token = serializers.CharField(max_length=16)
    new_password = serializers.CharField(min_length=8, max_length=128)

    def validate_email_or_username(self, value):
        cleaned = sanitize_text(value, 150, "Usuario/Email")
        if "@" in cleaned:
            validate_email(cleaned)
        return cleaned

    def validate_whatsapp_phone(self, value):
        return normalize_phone(value)

    def validate_new_password(self, value):
        return sanitize_text(value, 128, "Nueva contraseña")


def _rebuild_pending_dispatches(campaign, contacts):
    campaign.dispatches.filter(status="pending").delete()
    schedule = build_random_schedule(len(contacts), campaign.start_at, campaign.end_at)
    CampaignDispatch.objects.bulk_create(
        [
            CampaignDispatch(
                campaign=campaign,
                contact=contact,
                scheduled_for=when,
                status="pending",
            )
            for contact, when in zip(contacts, schedule)
        ]
    )


def enforce_contact_limit(user, new_contacts: int):
    if settings.DEPLOYMENT_MODE != "service":
        return
    profile, _ = SubscriptionProfile.objects.get_or_create(user=user, defaults={"tier": "free"})
    if profile.tier != "free" or settings.FREE_TIER_UNLIMITED:
        return
    limit = settings.FREE_TIER_CONTACT_LIMIT
    if limit >= 0 and user.contacts.count() + new_contacts > limit:
        raise serializers.ValidationError(
            f"Plan free excedido: máximo {limit} contactos en modo servicio."
        )


def enforce_schedule_limit(user, new_schedules: int):
    if settings.DEPLOYMENT_MODE != "service":
        return
    profile, _ = SubscriptionProfile.objects.get_or_create(user=user, defaults={"tier": "free"})
    if profile.tier != "free" or settings.FREE_TIER_UNLIMITED:
        return
    now = timezone.now()
    used = Campaign.objects.filter(
        owner=user, created_at__year=now.year, created_at__month=now.month
    ).count()
    limit = settings.FREE_TIER_SCHEDULE_LIMIT
    if limit >= 0 and used + new_schedules > limit:
        raise serializers.ValidationError(
            f"Plan free excedido: máximo {limit} programaciones por mes en modo servicio."
        )
