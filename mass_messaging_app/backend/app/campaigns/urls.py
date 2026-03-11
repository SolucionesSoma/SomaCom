from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    CampaignViewSet,
    ContactViewSet,
    GowaDeviceListView,
    GowaDeviceLoginCodeView,
    GowaDeviceLoginQrView,
    GowaDeviceStatusView,
    GowaDeviceWsUrlView,
    GowaWebhookLogListView,
    GowaWebhookView,
    MeView,
)

router = DefaultRouter()
router.register(r"contacts", ContactViewSet, basename="contacts")
router.register(r"campaigns", CampaignViewSet, basename="campaigns")

urlpatterns = [
    path("me/", MeView.as_view(), name="me"),
    path("gowa/devices/", GowaDeviceListView.as_view(), name="gowa-devices"),
    path("gowa/devices/<str:device_id>/status/", GowaDeviceStatusView.as_view(), name="gowa-device-status"),
    path("gowa/devices/<str:device_id>/login/qr/", GowaDeviceLoginQrView.as_view(), name="gowa-device-login-qr"),
    path(
        "gowa/devices/<str:device_id>/login/code/",
        GowaDeviceLoginCodeView.as_view(),
        name="gowa-device-login-code",
    ),
    path("gowa/ws-url/", GowaDeviceWsUrlView.as_view(), name="gowa-ws-url"),
    path("gowa/webhook/", GowaWebhookView.as_view(), name="gowa-webhook"),
    path("gowa/webhook-logs/", GowaWebhookLogListView.as_view(), name="gowa-webhook-logs"),
    path("", include(router.urls)),
]
