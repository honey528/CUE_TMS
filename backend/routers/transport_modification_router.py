from typing import Optional
from fastapi import APIRouter, HTTPException, Query
from schemas.transport_modification_schema import (
    TransportModificationCreate,
    TransportModificationUpdate,
    TransportModificationCreateResponse,
    RejectPayload,
    BaseAuthorisationResponse,
)
from services.transport_modification_service import (
    create_transport_modification,
    get_transport_modification_record,
    update_transport_modification_record,
    list_transport_modifications,
    get_base_authorisation_for_vehicle,
    approve_transport_modification,
    reject_transport_modification,
    delete_transport_modification_record,
)

router = APIRouter(prefix="/transport-modification", tags=["Transport Modification"])


@router.post("", response_model=TransportModificationCreateResponse)
def save_transport_modification(payload: TransportModificationCreate):
    try:
        new_id = create_transport_modification(payload)
        return {"id": new_id, "message": "Data saved successfully"}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to save record: {str(e)}")


@router.get("")
def search_transport_modification_endpoint(
    type_of_doc: str = Query(default=None),
    miso_we_pe_no: str = Query(default=None),
    we_pe_title: str = Query(default=None),
    veh_nomenclature: str = Query(default=None),
    mct_no: str = Query(default=None),
    modification: str = Query(default=None),
    status: str = Query(default=None),
    miso_we_pe_id: Optional[int] = Query(default=None),
):
    try:
        return list_transport_modifications(
            type_of_doc=type_of_doc,
            miso_we_pe_no=miso_we_pe_no,
            we_pe_title=we_pe_title,
            veh_nomenclature=veh_nomenclature,
            modification=modification,
            status_label=status,
            miso_we_pe_id=miso_we_pe_id,
            mct_no=mct_no,
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Search failed: {str(e)}")


@router.get("/base-authorisation", response_model=BaseAuthorisationResponse)
def get_base_authorisation_endpoint(
    miso_we_pe_no: str = Query(...),
    veh_nomenclature: str = Query(default=None),
    mct_no: str = Query(default=None),
):
    try:
        authorisation = get_base_authorisation_for_vehicle(miso_we_pe_no, veh_nomenclature=veh_nomenclature, mct_no=mct_no)
        return {"authorisation": authorisation}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to fetch base authorisation: {str(e)}")


@router.get("/{record_id}")
def get_transport_modification_endpoint(record_id: int):
    try:
        record = get_transport_modification_record(record_id)
        if record is None:
            raise HTTPException(status_code=404, detail=f"Record {record_id} not found")
        return record
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to fetch record: {str(e)}")


@router.put("/{record_id}")
def update_transport_modification_endpoint(record_id: int, payload: TransportModificationUpdate):
    try:
        update_transport_modification_record(record_id, payload)
        return {"id": record_id, "message": "Record updated successfully"}
    except ValueError as e:
        status_code = 404 if "not found" in str(e).lower() else 400
        raise HTTPException(status_code=status_code, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to update record: {str(e)}")


@router.patch("/{record_id}/approve")
def approve_endpoint(record_id: int):
    try:
        approve_transport_modification(record_id)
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
        reject_transport_modification(record_id, reject_type, reject_reason)
        return {"message": "Record rejected"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Reject failed: {str(e)}")


@router.delete("/{record_id}")
def delete_transport_modification_endpoint(record_id: int):
    try:
        delete_transport_modification_record(record_id)
        return {"message": "Record deleted"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Delete failed: {str(e)}")
