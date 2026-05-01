from django.urls import path

from core.views import ContactView
from reports.views import PublicShareReportView

urlpatterns = [
    path("contact/", ContactView.as_view(), name="contact"),
    path("share/<uuid:public_id>/", PublicShareReportView.as_view(), name="share-report"),
]
