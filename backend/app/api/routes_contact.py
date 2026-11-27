"""Contact form endpoint storing inquiries in local SQLite telemetry."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Request

from app.api import get_telemetry_store
from app.core.rate_limit import enforce_rate_limit, get_client_ip
from app.models.schemas import ContactRequest, ContactResponse

router = APIRouter()


@router.post(
    "/contact",
    response_model=ContactResponse,
    dependencies=[Depends(enforce_rate_limit)],
)
async def submit_contact_message(
    payload: ContactRequest,
    request: Request,
) -> ContactResponse:
    """Store a user contact submission locally in SQLite without external calls."""
    telemetry = get_telemetry_store()
    row_id = telemetry.record_contact_message(
        name=payload.name,
        email=payload.email,
        subject=payload.subject,
        message=payload.message,
        ip_address=get_client_ip(request),
    )
    return ContactResponse(
        status="received",
        id=row_id,
        message="Thank you! Your message has been received.",
        message_ar="شكراً لك! تم استلام رسالتك بنجاح.",
    )
