from fastapi import APIRouter, HTTPException, Query
from schemas.copy_wepe_schema import CopyWePeCreate, CopyWePeCreateResponse
from schemas.capture_title_schema import RejectPayload
from services.copy_wepe_service import search_existing, create_copy, list_copies
from services.capture_title_service import (
    approve_capture_title,
    reject_capture_title,
    delete_capture_title_record,
)

router = APIRouter(prefix="/copy-wepe", tags=["Copy WE/PE"])


@router.get("/search-existing")
def search_existing_endpoint(q: str = Query(default="")):
    try:
        return search_existing(q)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Search failed: {str(e)}")


@router.post("", response_model=CopyWePeCreateResponse)
def save_copy(payload: CopyWePeCreate):
    try:
        new_id = create_copy(payload)
        return {"id": new_id, "message": "Data saved successfully"}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to save record: {str(e)}")


@router.get("")
def search_copies_endpoint(
    type_of_doc: str = Query(default=None),
    miso_we_pe_no: str = Query(default=None),
    we_pe_title: str = Query(default=None),
    status: str = Query(default=None),
):
    try:
        return list_copies(type_of_doc, miso_we_pe_no, we_pe_title, status)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Search failed: {str(e)}")


@router.patch("/{record_id}/approve")
def approve_endpoint(record_id: int):
    try:
        approve_capture_title(record_id)
        return {"message": "Record approved"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Approve failed: {str(e)}")


@router.patch("/{record_id}/reject")
def reject_endpoint(record_id: int, payload: RejectPayload):
    try:
        reject_capture_title(record_id, payload.reject_remarks)
        return {"message": "Record rejected"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Reject failed: {str(e)}")


@router.delete("/{record_id}")
def delete_endpoint(record_id: int):
    try:
        delete_capture_title_record(record_id)
        return {"message": "Record deleted"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Delete failed: {str(e)}")