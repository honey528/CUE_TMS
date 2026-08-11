from typing import Optional
from fastapi import APIRouter, HTTPException, Query
from schemas.standard_auth_schema import (
    StandardAuthCreate,
    StandardAuthUpdate,
    StandardAuthCreateResponse,
    RejectPayload,
)
from services.standard_auth_service import (
    create_standard_auth,
    get_standard_auth_record,
    update_standard_auth_record,
    list_standard_auth,
    approve_standard_auth,
    reject_standard_auth,
    delete_standard_auth_record,
    list_vehicle_options,
)


router = APIRouter(prefix="/standard-authorisation", tags=["Standard Authorisation"])


@router.post("", response_model=StandardAuthCreateResponse)
def save_standard_auth(payload: StandardAuthCreate):
    try:
        new_id = create_standard_auth(payload)
        return {"id": new_id, "message": "Data saved successfully"}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to save record: {str(e)}")


@router.get("")
def search_standard_auth_endpoint(
    type_of_doc: str = Query(default=None),
    miso_we_pe_no: str = Query(default=None),
    we_pe_title: str = Query(default=None),
    veh_nomenclature: str = Query(default=None),
    status: str = Query(default=None),
    miso_we_pe_id: Optional[int] = Query(default=None),
):
    try:
        return list_standard_auth(type_of_doc, miso_we_pe_no, we_pe_title, veh_nomenclature, status, miso_we_pe_id=miso_we_pe_id)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Search failed: {str(e)}")


@router.get("/vehicles")
def get_vehicle_options():
    """
    Hardcoded MCT No / Vehicle master list - single source of truth shared
    by the frontend dropdown and this router's own save/update validation.
    Registered BEFORE /{record_id} below - since that route expects an
    int, "vehicles" would otherwise fail int conversion and 422 rather
    than falling through to this route.
    """
    return list_vehicle_options()


@router.get("/{record_id}")
def get_standard_auth_endpoint(record_id: int):
    try:
        record = get_standard_auth_record(record_id)
        if record is None:
            raise HTTPException(status_code=404, detail=f"Record {record_id} not found")
        return record
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to fetch record: {str(e)}")


@router.put("/{record_id}")
def update_standard_auth_endpoint(record_id: int, payload: StandardAuthUpdate):
    try:
        update_standard_auth_record(record_id, payload)
        return {"id": record_id, "message": "Record updated successfully"}
    except ValueError as e:
        status_code = 404 if "not found" in str(e).lower() else 400
        raise HTTPException(status_code=status_code, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to update record: {str(e)}")


@router.patch("/{record_id}/approve")
def approve_endpoint(record_id: int):
    try:
        approve_standard_auth(record_id)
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
        reject_standard_auth(record_id, reject_type, reject_reason)
        return {"message": "Record rejected"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Reject failed: {str(e)}")


@router.delete("/{record_id}")
def delete_endpoint(record_id: int):
    try:
        delete_standard_auth_record(record_id)
        return {"message": "Record deleted"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Delete failed: {str(e)}")