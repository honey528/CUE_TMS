from fastapi import APIRouter, HTTPException, Query, Body
import traceback
from schemas.capture_title_schema import (
    CaptureTitleCreate,
    CaptureTitleUpdate,
    CaptureTitleCreateResponse,
    RejectPayload,
    ApprovePayload,
)
from services.capture_title_service import (
    create_capture_title,
    update_capture_title_record,
    get_capture_title_record,
    list_lookup_options,
    search_uploaded_we_pe,
    search_uploaded_we_pe_any_status,
    search_miso_we_pe_service,
    search_miso_we_pe_detailed,
    search_we_pe_title_service,
    search_we_pe_title_detailed_service,
    list_capture_titles,
    approve_capture_title,
    reject_capture_title,
    delete_capture_title_record,
)

router = APIRouter(prefix="/capture-title", tags=["Capture Title"])


@router.post("", response_model=CaptureTitleCreateResponse)
def save_capture_title(payload: CaptureTitleCreate):
    try:
        new_id = create_capture_title(payload)
        return {"id": new_id, "message": "Data saved successfully"}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"Failed to save record: {str(e)}")


@router.get("")
def search_capture_title_endpoint(
    type_of_doc: str = Query(default=None),
    miso_we_pe_no: str = Query(default=None),
    we_pe_title: str = Query(default=None),
    uploaded_we_pe_no: str = Query(default=None),
    status: str = Query(default=None),
    security_classification: str = Query(default=None),
    arm_service: str = Query(default=None),
    sponsor_directorate: str = Query(default=None),
    is_new_we_pe: str = Query(default=None),
    superseded_we_pe_no: str = Query(default=None),
    effective_from: str = Query(default=None),
    effective_to: str = Query(default=None),
    remarks: str = Query(default=None),
):
    try:
        return list_capture_titles(
            type_of_doc,
            miso_we_pe_no,
            we_pe_title,
            uploaded_we_pe_no,
            status,
            security_classification,
            arm_service,
            sponsor_directorate,
            is_new_we_pe,
            superseded_we_pe_no,
            effective_from,
            effective_to,
            remarks,
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Search failed: {str(e)}")


@router.get("/lookup/{domain_id}")
def get_lookup_options_endpoint(domain_id: str):
    """
    Generic lookup endpoint used to populate dynamic radio/select options
    (Type of Doc, Security Classification, Arm/Service, Sponsor Directorate)
    from cue_tms_lookup - values are never hardcoded on the frontend.
    """
    try:
        return list_lookup_options(domain_id)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to load lookup options: {str(e)}")


@router.get("/search-uploaded")
def search_uploaded(q: str = Query(default="")):
    try:
        return search_uploaded_we_pe(q)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Search failed: {str(e)}")


@router.get("/search-uploaded-any-status")
def search_uploaded_any_status(q: str = Query(default="")):
    """
    Used by the Search screen's "Uploaded WE/PE No" filter - unlike
    /search-uploaded, this isn't restricted to Approved records, so it
    doesn't conflict with the Status filter defaulting to Pending.
    """
    try:
        return search_uploaded_we_pe_any_status(q)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Search failed: {str(e)}")


@router.get("/search-superseded")
def search_superseded(q: str = Query(default="")):
    """
    Superseded WE/PE No uses the identical autocomplete source as
    Approved Uploaded WE/PE No (approved records only).
    """
    try:
        return search_uploaded_we_pe(q)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Search failed: {str(e)}")


@router.get("/search-miso")
def search_miso(q: str = Query(default="")):
    try:
        return search_miso_we_pe_service(q)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Search failed: {str(e)}")


@router.get("/search-miso-detailed")
def search_miso_detailed(q: str = Query(default=""), type_of_doc: str = Query(default=None)):
    try:
        return search_miso_we_pe_detailed(q, type_of_doc=type_of_doc)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Search failed: {str(e)}")



@router.get("/search-title")
def search_title(q: str = Query(default="")):
    """
    Autocomplete/search endpoint for the WE/PE Title field. Purely a
    suggestion source: an empty match list is a normal, valid response
    (not a validation failure) since a WE/PE Title does not need to
    already exist in the database to be entered and saved.
    """
    try:
        return search_we_pe_title_service(q)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Search failed: {str(e)}")


@router.get("/search-title-detailed")
def search_title_detailed(q: str = Query(default="")):
    """
    Like /search-title, but also returns each match's id and MISO WE/PE No
    - used where selecting a WE/PE Title should also auto-fill its MISO
    WE/PE No (e.g. Transport UE Vetting), not just suggest title text.
    """
    try:
        return search_we_pe_title_detailed_service(q)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Search failed: {str(e)}")


@router.get("/{record_id}")
def get_capture_title_endpoint(record_id: int):
    try:
        record = get_capture_title_record(record_id)
        if record is None:
            raise HTTPException(status_code=404, detail=f"Record {record_id} not found")
        return record
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to fetch record: {str(e)}")


@router.put("/{record_id}")
def update_capture_title_endpoint(record_id: int, payload: CaptureTitleUpdate):
    try:
        update_capture_title_record(record_id, payload)
        return {"id": record_id, "message": "Record updated successfully"}
    except ValueError as e:
        status_code = 404 if "not found" in str(e).lower() else 400
        raise HTTPException(status_code=status_code, detail=str(e))
    except Exception as e:
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"Failed to update record: {str(e)}")


@router.patch("/{record_id}/approve")
def approve_endpoint(record_id: int, payload: ApprovePayload = Body(default=ApprovePayload())):
    """
    Approves a Pending record. For a superseding MISO (one with a Superseded
    WE/PE No.), payload.copy_data + payload.modules control whether/what
    authorization data is copied from the superseded record - see
    approve_capture_title for the full rule. A plain PATCH with no body
    (or an empty body) behaves as copy_data=False, i.e. "copy nothing".
    """
    try:
        approve_capture_title(record_id, copy_data=payload.copy_data, modules=payload.modules or [])
        return {"message": "Record approved"}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        traceback.print_exc()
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
        reject_capture_title(record_id, reject_type, reject_reason)
        return {"message": "Record rejected"}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Reject failed: {str(e)}")


@router.delete("/{record_id}")
def delete_endpoint(record_id: int):
    try:
        delete_capture_title_record(record_id)
        return {"message": "Record deleted"}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Delete failed: {str(e)}")