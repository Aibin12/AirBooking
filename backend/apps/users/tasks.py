import logging

from celery import shared_task
from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.mail import EmailMultiAlternatives
from django.template.loader import render_to_string

logger = logging.getLogger(__name__)


def _send_templated_email(
    user_id: int,
    subject: str,
    template_base: str,
    extra_context: dict | None = None,
) -> bool:
    User = get_user_model()
    user = User.objects.filter(pk=user_id).first()
    if not user:
        logger.warning("Cannot send %s email: user_id=%s not found.", template_base, user_id)
        return False

    frontend_url = getattr(settings, "FRONTEND_URL", "http://localhost:5173").rstrip("/")
    context = {
        "email": user.email,
        "first_name": user.first_name,
        "last_name": user.last_name,
        "login_url": f"{frontend_url}/login",
        **(extra_context or {}),
    }
    text_body = render_to_string(f"emails/{template_base}.txt", context)
    html_body = render_to_string(f"emails/{template_base}.html", context)

    msg = EmailMultiAlternatives(
        subject=subject,
        body=text_body,
        from_email=settings.DEFAULT_FROM_EMAIL,
        to=[user.email],
    )
    msg.attach_alternative(html_body, "text/html")
    msg.send(fail_silently=False)
    logger.info("Sent %s email to %s (user_id=%s).", template_base, user.email, user_id)
    return True


@shared_task(bind=True, autoretry_for=(Exception,), retry_backoff=True, max_retries=3)
def send_account_approved_email(self, user_id: int) -> bool:
    """Send account activation email after admin approval."""
    return _send_templated_email(
        user_id=user_id,
        subject="Your AirBooking account is now active",
        template_base="account_approved",
    )


@shared_task(bind=True, autoretry_for=(Exception,), retry_backoff=True, max_retries=3)
def send_account_rejected_email(self, user_id: int, reason: str = "") -> bool:
    """Send notification email when an account is rejected."""
    return _send_templated_email(
        user_id=user_id,
        subject="Update on your AirBooking account request",
        template_base="account_rejected",
        extra_context={"reason": reason},
    )


def dispatch_task_safely(task, *args, **kwargs) -> None:
    """Queue a Celery task without breaking the HTTP request if the broker is down."""
    try:
        task.delay(*args, **kwargs)
    except Exception:
        logger.exception("Failed to dispatch Celery task %s with args=%s", task.name, args)
