import logging

from django.core.mail import mail_admins
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

logger = logging.getLogger(__name__)


class ContactView(APIView):
    permission_classes = (permissions.AllowAny,)

    def post(self, request):
        name = (request.data.get("name") or "").strip()
        email = (request.data.get("email") or "").strip()
        message = (request.data.get("message") or "").strip()
        if not email or not message:
            return Response(
                {"detail": "Email and message are required."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        subject = f"[Compintel Contact] from {name or email}"
        body = f"Name: {name}\nEmail: {email}\n\n{message}"
        try:
            mail_admins(subject, body, fail_silently=False)
        except Exception:
            logger.exception("Contact form mail failed; logging payload instead")
        logger.info("contact: %s | %s | %s", name, email, message[:200])
        return Response({"detail": "Thanks — we received your message."}, status=status.HTTP_202_ACCEPTED)
