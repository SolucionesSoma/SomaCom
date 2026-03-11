from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("campaigns", "0003_campaign_is_active"),
    ]

    operations = [
        migrations.AddField(
            model_name="subscriptionprofile",
            name="gowa_device_id",
            field=models.CharField(blank=True, default="", max_length=128),
        ),
        migrations.AddField(
            model_name="campaign",
            name="gowa_device_id",
            field=models.CharField(blank=True, default="", max_length=128),
        ),
    ]
