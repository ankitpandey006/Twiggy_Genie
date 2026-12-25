import json
import logging

from fastapi import APIRouter
from fastapi.responses import StreamingResponse

from app.schemas import ChatRequest
from app.security import CurrentUser
from app.services.agent import stream_agent

logger = logging.getLogger(__name__)
router = APIRouter()


@router.post("")
async def chat(payload: ChatRequest, user: CurrentUser) -> StreamingResponse:
    history = [item.model_dump() for item in payload.history]

    async def event_source():
        try:
            async for event in stream_agent(user, payload.message, history):
                yield f"data: {json.dumps(event, default=str)}\n\n"
        except Exception as exc:
            logger.exception("Chat stream failed")
            text = str(exc).lower()
            status = getattr(exc, "code", None) or getattr(exc, "status_code", None)
            rate_limited = (
                status == 429
                or "429" in text
                or "resource_exhausted" in text
                or "rate limit" in text
                or "rate_limit" in text
            )
            error = (
                {
                    "type": "error",
                    "code": "rate_limited",
                    "message": "The AI service is rate limited. Wait a moment and try again.",
                }
                if rate_limited
                else {
                    "type": "error",
                    "code": "agent_error",
                    "message": "The Genie could not complete this request. Try again.",
                }
            )
            yield f"data: {json.dumps(error)}\n\n"

    return StreamingResponse(
        event_source(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
