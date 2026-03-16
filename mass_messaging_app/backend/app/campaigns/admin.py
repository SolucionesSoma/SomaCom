from django.contrib import admin

from .models import Campaign, CampaignDispatch, Contact, PasswordResetToken, SubscriptionProfile, WebhookEventLog

admin.site.register(Contact)
admin.site.register(Campaign)
admin.site.register(CampaignDispatch)
admin.site.register(SubscriptionProfile)
admin.site.register(WebhookEventLog)
admin.site.register(PasswordResetToken)
