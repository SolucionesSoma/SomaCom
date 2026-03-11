import os
from datetime import timedelta
from pathlib import Path
from corsheaders.defaults import default_headers

BASE_DIR = Path(__file__).resolve().parent.parent

SECRET_KEY = os.getenv("DJANGO_SECRET_KEY", "dev-secret-key")
DEBUG = os.getenv("DJANGO_DEBUG", "false").lower() == "true"
ALLOWED_HOSTS = [h.strip() for h in os.getenv("DJANGO_ALLOWED_HOSTS", "*").split(",") if h.strip()]

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "corsheaders",
    "rest_framework",
    "campaigns",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "corsheaders.middleware.CorsMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "core.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [BASE_DIR / "templates"],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.debug",
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "core.wsgi.application"
ASGI_APPLICATION = "core.asgi.application"

DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.postgresql",
        "NAME": os.getenv("POSTGRES_DB", "mass_messaging"),
        "USER": os.getenv("POSTGRES_USER", "mass_user"),
        "PASSWORD": os.getenv("POSTGRES_PASSWORD", "mass_pass"),
        "HOST": os.getenv("POSTGRES_HOST", "db"),
        "PORT": os.getenv("POSTGRES_PORT", "5432"),
    }
}

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

LANGUAGE_CODE = "es-co"
TIME_ZONE = os.getenv("TZ", "America/Bogota")
USE_I18N = True
USE_TZ = True

STATIC_URL = "/static/"
MEDIA_URL = "/media/"
MEDIA_ROOT = BASE_DIR / "uploads"

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

CORS_ALLOW_ALL_ORIGINS = os.getenv("CORS_ALLOW_ALL", "true").lower() == "true"
CORS_ALLOW_HEADERS = list(default_headers) + [
    "x-device-id",
]

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": (
        "rest_framework_simplejwt.authentication.JWTAuthentication",
    ),
    "DEFAULT_PERMISSION_CLASSES": ("rest_framework.permissions.IsAuthenticated",),
    "DEFAULT_PAGINATION_CLASS": "campaigns.pagination.StandardResultsSetPagination",
    "PAGE_SIZE": int(os.getenv("API_PAGE_SIZE", "10")),
    "API_MAX_PAGE_SIZE": int(os.getenv("API_MAX_PAGE_SIZE", "200")),
    "DEFAULT_THROTTLE_CLASSES": (
        "rest_framework.throttling.AnonRateThrottle",
        "rest_framework.throttling.UserRateThrottle",
    ),
    "DEFAULT_THROTTLE_RATES": {
        "anon": os.getenv("API_THROTTLE_ANON", "30/min"),
        "user": os.getenv("API_THROTTLE_USER", "180/min"),
        "password_reset_request": os.getenv("API_THROTTLE_PASSWORD_RESET_REQUEST", "5/hour"),
        "password_reset_confirm": os.getenv("API_THROTTLE_PASSWORD_RESET_CONFIRM", "10/hour"),
    },
}

SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(hours=8),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=7),
    "AUTH_HEADER_TYPES": ("Bearer",),
}

DEPLOYMENT_MODE = os.getenv("DEPLOYMENT_MODE", "local").lower()
FREE_TIER_UNLIMITED = os.getenv("FREE_TIER_UNLIMITED", "false").lower() == "true"
FREE_TIER_CONTACT_LIMIT = int(os.getenv("FREE_TIER_CONTACT_LIMIT", "100"))
FREE_TIER_SCHEDULE_LIMIT = int(os.getenv("FREE_TIER_SCHEDULE_LIMIT", "3"))
MONTHLY_PRICE_USD = os.getenv("MONTHLY_PRICE_USD", "19")

GOWA_BASE_URL = os.getenv("GOWA_BASE_URL", "http://whatsapp_go:3000")
GOWA_API_BASE_PATH = os.getenv("GOWA_API_BASE_PATH", "")
GOWA_WS_BASE_URL = os.getenv("GOWA_WS_BASE_URL", "")
GOWA_BASIC_AUTH = os.getenv("GOWA_BASIC_AUTH", "")
GOWA_DEVICE_ID = os.getenv("GOWA_DEVICE_ID", "")
GOWA_WEBHOOK_SECRET = os.getenv("GOWA_WEBHOOK_SECRET", "")
GOWA_VALIDATE_PHONE_BEFORE_SEND = os.getenv("GOWA_VALIDATE_PHONE_BEFORE_SEND", "false").lower() == "true"
ALLOWED_CAMPAIGN_IMAGE_EXTENSIONS = tuple(
    ext.strip().lower() for ext in os.getenv("ALLOWED_CAMPAIGN_IMAGE_EXTENSIONS", "jpg,jpeg,png").split(",") if ext.strip()
)
SCHEDULER_POLL_SECONDS = int(os.getenv("SCHEDULER_POLL_SECONDS", "1"))
SCHEDULER_MIN_DELAY_SECONDS = int(os.getenv("SCHEDULER_MIN_DELAY_SECONDS", "5"))
SCHEDULER_MAX_DELAY_SECONDS = int(os.getenv("SCHEDULER_MAX_DELAY_SECONDS", "120"))
FRONTEND_RESET_PASSWORD_URL = os.getenv("FRONTEND_RESET_PASSWORD_URL", "http://localhost:5173/reset-password")
