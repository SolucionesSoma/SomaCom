import time

from django.conf import settings
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from campaigns.models import CampaignDispatch, SubscriptionProfile
from campaigns.services import GowaClient, mark_campaign_if_finished


class Command(BaseCommand):
    help = "Process scheduled dispatches and send them through gowa."

    def handle(self, *args, **options):
        self.stdout.write("Scheduler started.")
        client = GowaClient()

        while True:
            due_items = (
                CampaignDispatch.objects.select_related("campaign", "contact")
                .filter(status="pending", campaign__is_active=True, scheduled_for__lte=timezone.now())
                .order_by("scheduled_for")[:20]
            )

            if not due_items:
                time.sleep(settings.SCHEDULER_POLL_SECONDS)
                continue

            self.stdout.write(f"Scheduler picked {len(due_items)} dispatch(es) due.")
            for dispatch in due_items:
                with transaction.atomic():
                    # Lock row to avoid duplicate sends if scheduler is scaled.
                    item = (
                        CampaignDispatch.objects.select_for_update()
                        .select_related("campaign", "contact")
                        .get(pk=dispatch.pk)
                    )
                    if item.status != "pending":
                        continue
                    try:
                        self.stdout.write(
                            f"[dispatch:{item.id}] Sending campaign={item.campaign_id} phone={item.contact.phone}"
                        )
                        result = client.send_campaign_message(
                            phone=item.contact.phone,
                            text=item.campaign.text,
                            link=item.campaign.link,
                            image_field=item.campaign.image,
                            device_id=self._resolve_device_id(item),
                        )
                        item.status = "sent"
                        item.sent_at = timezone.now()
                        item.gowa_message_id = str((result.get("results") or {}).get("id", ""))
                        item.error = ""
                        self.stdout.write(
                            f"[dispatch:{item.id}] SENT message_id={item.gowa_message_id or '-'}"
                        )
                    except Exception as exc:
                        item.status = "failed"
                        item.error = str(exc)
                        self.stderr.write(
                            f"[scheduler] send failed dispatch={item.id} campaign={item.campaign_id} device={self._resolve_device_id(item)} error={exc}"
                        )
                        self.stderr.write(f"[dispatch:{item.id}] FAILED: {item.error}")
                    item.save(update_fields=["status", "sent_at", "gowa_message_id", "error", "updated_at"])
                    mark_campaign_if_finished(item.campaign)

    @staticmethod
    def _resolve_device_id(dispatch: CampaignDispatch) -> str:
        profile, _ = SubscriptionProfile.objects.get_or_create(
            user=dispatch.campaign.owner, defaults={"tier": "free"}
        )
        profile_device = (profile.gowa_device_id or "").strip()
        if profile_device:
            return profile_device
        campaign_device = (dispatch.campaign.gowa_device_id or "").strip()
        if campaign_device:
            return campaign_device
        return settings.GOWA_DEVICE_ID
