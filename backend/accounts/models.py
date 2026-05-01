from django.contrib.auth.models import AbstractUser
from django.db import models


class User(AbstractUser):
    username = None
    email = models.EmailField("email address", unique=True)
    display_name = models.CharField(max_length=150, blank=True)
    company_website_url = models.URLField(
        "company website",
        max_length=2048,
        blank=True,
        help_text="Your public site — used to scrape copy for AI positioning advice vs competitors.",
    )

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = []

    def __str__(self):
        return self.email
