from typing import Optional
from fastapi import APIRouter, HTTPException, Query
from schemas.inlieu_schema import (
    InLieuCreate,
    InLieuUpdate,
    InLieuCreateResponse,
    RejectPayload,
    BaseAuthorisationResponse,
)
from services.inlieu_service import (
    create_inlieu,
    get_inlieu_record,
    update_inlieu_record,
    list_inlieu,
    get_base_authorisation_for_vehicle,
    get_standard_vehicles,
    get_inlieu_vehicles,
    approve_inlieu,
    reject_inlieu,
    delete_inlieu_record,
)

router = APIRouter(prefix="/inlieu", tags=["In Lieu Authorisation"])


@router.post("", response_model=InLieuCreateResponse)
def save_inlieu(payload: InLieuCreate):
    try:
        new_id = create_inlieu(payload)
        return {"id": new_id, "message": "Data saved successfully"}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to save record: {str(e)}")


@router.get("")
def search_inlieu_endpoint(
    type_of_doc: str = Query(default=None),
    miso_we_pe_no: str = Query(default=None),
    we_pe_title: str = Query(default=None),
    std_veh_nomenclature: str = Query(default=None),
    inlieu_mct_no: str = Query(default=None),
    inlieu_veh_nomenclature: str = Query(default=None),
    status: str = Query(default=None),
    miso_we_pe_id: Optional[int] = Query(default=None),
):
    # In-Lieu MCT No / Vehicle Nomenclature have no backing DB column (no
    # ORBAT table exists) - search_inlieu attaches a deterministic mock
    # value per record and filters against that, never touching the DB
    # for these two fields.
    try:
        return list_inlieu(
            type_of_doc, miso_we_pe_no, we_pe_title, std_veh_nomenclature,
            inlieu_mct_no, inlieu_veh_nomenclature, status, miso_we_pe_id=miso_we_pe_id,
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Search failed: {str(e)}")


# Registered before the dynamic /{record_id} routes below - literal paths
# like "/standard-vehicles" or "/base-authorisation" would otherwise get
# swallowed by FastAPI trying to match them against /{record_id} first.
@router.get("/standard-vehicles")
def search_standard_vehicles_endpoint(
    miso_we_pe_no: str = Query(...),
    term: str = Query(default=None),
):
    try:
        return get_standard_vehicles(miso_we_pe_no, term)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to fetch standard vehicles: {str(e)}")


@router.get("/inlieu-vehicles")
def search_inlieu_vehicles_endpoint(term: str = Query(default=None)):
    try:
        return get_inlieu_vehicles(term)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to fetch in-lieu vehicles: {str(e)}")


@router.get("/base-authorisation", response_model=BaseAuthorisationResponse)
def get_base_authorisation_endpoint(
    miso_we_pe_no: str = Query(...),
    veh_nomenclature: str = Query(default=None),
    mct_id: str = Query(default=None),
):
    try:
        authorisation = get_base_authorisation_for_vehicle(miso_we_pe_no, veh_nomenclature=veh_nomenclature, mct_id=mct_id)
        return {"authorisation": authorisation}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to fetch base authorisation: {str(e)}")


@router.get("/{record_id}")
def get_inlieu_endpoint(record_id: int):
    try:
        record = get_inlieu_record(record_id)
        if record is None:
            raise HTTPException(status_code=404, detail=f"Record {record_id} not found")
        return record
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to fetch record: {str(e)}")


@router.put("/{record_id}")
def update_inlieu_endpoint(record_id: int, payload: InLieuUpdate):
    try:
        update_inlieu_record(record_id, payload)
        return {"id": record_id, "message": "Record updated successfully"}
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to update record: {str(e)}")


@router.patch("/{record_id}/approve")
def approve_endpoint(record_id: int):
    try:
        approve_inlieu(record_id)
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
        reject_inlieu(record_id, reject_type, reject_reason)
        return {"message": "Record rejected"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Reject failed: {str(e)}")


@router.delete("/{record_id}")
def delete_endpoint(record_id: int):
    try:
        delete_inlieu_record(record_id)
        return {"message": "Record deleted"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Delete failed: {str(e)}")
