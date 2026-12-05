"""Alert endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

import runtime
from api.deps import get_db

router = APIRouter(prefix="/api/alerts", tags=["alerts"])


@router.get("")
def list_alerts(
    session_id: int | None = None,
    limit: int = 20,
    db: Session = Depends(get_db),
) -> list[dict]:
    return [a.to_dict() for a in runtime.alert_service.list_alerts(db, session_id, limit=limit)]


@router.get("/types")
def alert_types() -> dict:
    """Metadata: which alert types are live vs gated on not-yet-built modules."""
    from ai.behavior_engine import pending_alert_types

    return {"live": ["STUDENT_AWAY", "LOOKING_AWAY"], "pending": pending_alert_types()}
class TabSwitchRequest(BaseModel):
    seconds_away: float = Field(ge=0, le=86400)


@router.post("/tab-switch", status_code=201)
def record_tab_switch(body: TabSwitchRequest, db: Session = Depends(get_db)) -> dict:
    """Save a 'student left the study tab' alert for the active session."""
    session = runtime.session_service.get_active_session(db)
    if session is None:
        return {"recorded": False, "reason": "no active session"}

    seconds = int(round(body.seconds_away))
    records = runtime.session_service.add_alerts(
        db,
        session.id,
        [
            {
                "alert_type": "TAB_SWITCH",
                "severity": "warning",
                "message": f"You left the study tab for {seconds} seconds.",
            }
        ],
    )
    return {"recorded": True, "alert": records[0].to_dict()}