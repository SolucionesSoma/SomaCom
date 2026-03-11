from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand


class Command(BaseCommand):
    help = "Create default superuser if not exists"

    def handle(self, *args, **options):
        User = get_user_model()
        username = "admin"
        password = "admin12345"
        email = "admin@example.com"
        if not User.objects.filter(username=username).exists():
            User.objects.create_superuser(username=username, email=email, password=password)
            self.stdout.write(self.style.SUCCESS("Default superuser created: admin/admin12345"))
        else:
            self.stdout.write("Default superuser already exists.")
