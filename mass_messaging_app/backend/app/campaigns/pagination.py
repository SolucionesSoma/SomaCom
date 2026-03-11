from django.conf import settings
from rest_framework.pagination import PageNumberPagination


class StandardResultsSetPagination(PageNumberPagination):
    page_size = settings.REST_FRAMEWORK.get("PAGE_SIZE", 10)
    page_size_query_param = "page_size"
    max_page_size = settings.REST_FRAMEWORK.get("API_MAX_PAGE_SIZE", 200)
