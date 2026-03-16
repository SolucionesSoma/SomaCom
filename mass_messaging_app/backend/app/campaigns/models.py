from django.conf import settings
from django.contrib.auth.models import User
from django.db import models


class SubscriptionProfile(models.Model):
    TIER_CHOICES = (("free", "Free"), ("pro", "Pro"))

    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="subscription")
    tier = models.CharField(max_length=16, choices=TIER_CHOICES, default="free")
    gowa_device_id = models.CharField(max_length=128, blank=True, default="")
    whatsapp_phone = models.CharField(max_length=32, blank=True, default="")
    monthly_price = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.user.username} ({self.tier})"


class Contact(models.Model):
    owner = models.ForeignKey(User, on_delete=models.CASCADE, related_name="contacts")
    name = models.CharField(max_length=150)
    phone = models.CharField(max_length=32)
    notes = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = ("owner", "phone")
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.name} - {self.phone}"


class Campaign(models.Model):
    STATUS_CHOICES = (
        ("draft", "Draft"),
        ("scheduled", "Scheduled"),
        ("completed", "Completed"),
        ("failed", "Failed"),
    )

    owner = models.ForeignKey(User, on_delete=models.CASCADE, related_name="campaigns")
    title = models.CharField(max_length=200)
    text = models.TextField(blank=True, default="")
    link = models.URLField(blank=True, default="")
    image = models.ImageField(upload_to="campaign_images/", blank=True, null=True)
    send_to_all = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)
    gowa_device_id = models.CharField(max_length=128, blank=True, default="")
    start_at = models.DateTimeField()
    end_at = models.DateTimeField()
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="draft")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return self.title


class CampaignDispatch(models.Model):
    STATUS_CHOICES = (
        ("pending", "Pending"),
        ("sent", "Sent"),
        ("failed", "Failed"),
    )

    campaign = models.ForeignKey(Campaign, on_delete=models.CASCADE, related_name="dispatches")
    contact = models.ForeignKey(Contact, on_delete=models.CASCADE, related_name="dispatches")
    scheduled_for = models.DateTimeField()
    sent_at = models.DateTimeField(blank=True, null=True)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="pending")
    gowa_message_id = models.CharField(max_length=128, blank=True, default="")
    error = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["scheduled_for"]

    def __str__(self):
        return f"{self.campaign_id}:{self.contact_id} [{self.status}]"


class WebhookEventLog(models.Model):
    event = models.CharField(max_length=100, blank=True, default="")
    device_id = models.CharField(max_length=128, blank=True, default="")
    signature = models.CharField(max_length=255, blank=True, default="")
    signature_valid = models.BooleanField(null=True, blank=True)
    headers = models.JSONField(default=dict, blank=True)
    payload = models.JSONField(default=dict, blank=True)
    raw_body = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.event or 'unknown'} [{self.created_at}]"


class PasswordResetToken(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="password_reset_tokens")
    code_hash = models.CharField(max_length=128)
    expires_at = models.DateTimeField()
    used_at = models.DateTimeField(blank=True, null=True)
    attempts = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"reset-token:{self.user_id}:{self.created_at}"


def is_service_mode():
    return settings.DEPLOYMENT_MODE == "service"
