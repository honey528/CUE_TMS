from typing import Optional
from fastapi import APIRouter, HTTPException, Query
from schemas.inc_dec_notes_schema import (
    IncDecNotesCreate,
    IncDecNotesUpdate,
    IncDecNotesCreateResponse,
    RejectPayload,
    BaseAuthorisationResponse,
)
from services.inc_dec_notes_service import (
    create_inc_dec_notes,
    get_inc_dec_notes_record,
    update_inc_dec_notes_record,
    list_inc_dec_notes,
    get_base_authorisation_for_vehicle,
    list_scenario_options,
    approve_inc_dec_notes,
    reject_inc_dec_notes,
    delete_inc_dec_notes_record,
)

router = APIRouter(prefix="/inc-dec-notes", tags=["Inc/Dec General Notes"])


@router.post("", response_model=IncDecNotesCreateResponse)
def save_inc_dec_notes(payload: IncDecNotesCreate):
    try:
        new_id = create_inc_dec_notes(payload)
        return {"id": new_id, "message": "Data saved successfully"}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to save record: {str(e)}")


@router.get("")
def search_inc_dec_notes_endpoint(
    type_of_doc: str = Query(default=None),
    miso_we_pe_no: str = Query(default=None),
    we_pe_title: str = Query(default=None),
    veh_nomenclature: str = Query(default=None),
    status: str = Query(default=None),
    miso_we_pe_id: Optional[int] = Query(default=None),
):
    try:
        return list_inc_dec_notes(type_of_doc, miso_we_pe_no, we_pe_title, veh_nomenclature, status, miso_we_pe_id=miso_we_pe_id)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Search failed: {str(e)}")


# Registered before the dynamic /{record_id} routes below - a literal path
# like "/base-authorisation" would otherwise get swallowed by FastAPI
# trying to match it against /{record_id} first.
@router.get("/base-authorisation", response_model=BaseAuthorisationResponse)
def get_base_authorisation_endpoint(
    miso_we_pe_no: str = Query(...),
    veh_nomenclature: str = Query(default=None),
    mct_no: str = Query(default=None),
):
    try:
        authorisation = get_base_authorisation_for_vehicle(miso_we_pe_no, veh_nomenclature, mct_no)
        return {"authorisation": authorisation}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to fetch base authorisation: {str(e)}")
        
@router.get("/scenario-options")
def get_scenario_options_endpoint():
    """
    Hardcoded General Notes Condition sub-options (Unit/Formation/
    Location) - single source of truth shared with save/update
    validation. Registered before /{record_id} for the same reason as
    /base-authorisation above.
    """
    return list_scenario_options()

@router.get("/{record_id}")
def get_inc_dec_notes_endpoint(record_id: int):
    try:
        record = get_inc_dec_notes_record(record_id)
        if record is None:
            raise HTTPException(status_code=404, detail=f"Record {record_id} not found")
        return record
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to fetch record: {str(e)}")


@router.put("/{record_id}")
def update_inc_dec_notes_endpoint(record_id: int, payload: IncDecNotesUpdate):
    try:
        update_inc_dec_notes_record(record_id, payload)
        return {"id": record_id, "message": "Record updated successfully"}
    except ValueError as e:
        status_code = 404 if "not found" in str(e).lower() else 400
        raise HTTPException(status_code=status_code, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to update record: {str(e)}")


@router.patch("/{record_id}/approve")
def approve_endpoint(record_id: int):
    try:
        approve_inc_dec_notes(record_id)
        return {"message": "Record approved"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Approve failed: {str(e)}")


@router.patch("/{record_id}/reject")
def reject_endpoint(record_id: int, payload: RejectPayload):
    reject_type = (payload.reject_type or "").strip().upper()
    if not reject_type:
        raise HTTPException(status_code=400, detail="Reject Type is required.")
    if reject_type not in ["AMENDMENT", "OTHERS", "TYPING ERROR"]:
        raise HTTPException(status_code=400, detail="Invalid Reject Type. Must be AMENDMENT, OTHERS, or TYPING ERROR.")

    reject_reason = (payload.reject_reason or "").strip() if reject_type == "OTHERS" else None
    if reject_type == "OTHERS" and not reject_reason:
        raise HTTPException(status_code=400, detail="Reject Remarks is required when Reject Type is OTHERS.")

    try:
        reject_inc_dec_notes(record_id, reject_type, reject_reason)
        return {"message": "Record rejected"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Reject failed: {str(e)}")


@router.delete("/{record_id}")
def delete_endpoint(record_id: int):
    try:
        delete_inc_dec_notes_record(record_id)
        return {"message": "Record deleted"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Delete failed: {str(e)}")
