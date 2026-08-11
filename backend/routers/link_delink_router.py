from fastapi import APIRouter, HTTPException, Query
from schemas.link_delink_schema import (
    LinkDelinkCreate,
    LinkDelinkCreateResponse,
    LinkDelinkDetailCreate,
)
from services.link_delink_service import (
    create_link,
    get_link_record,
    update_link_record,
    list_links,
    approve_link,
    reject_link,
    delink_record,
    delete_link_record,
    # detail services
    add_link_delink_details,
    get_link_delink_details,
    remove_link_delink_detail,
)

router = APIRouter(prefix="/link-delink", tags=["Link / Delink SUS-WE/PE"])


# ---------------------------------------------------------------------------
# Parent-level routes (unchanged)
# ---------------------------------------------------------------------------

@router.post("", response_model=LinkDelinkCreateResponse)
def save_link(payload: LinkDelinkCreate):
    try:
        new_id = create_link(payload)
        return {"id": new_id, "message": "Data saved successfully"}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to save record: {str(e)}")


@router.get("")
def search_links_endpoint(
    sus_no: str = Query(default=None),
    type_of_doc: str = Query(default=None),
    miso_we_pe_no: str = Query(default=None),
    status: str = Query(default=None),
):
    try:
        return list_links(sus_no, type_of_doc, miso_we_pe_no, status)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Search failed: {str(e)}")


@router.put("/{record_id}", response_model=LinkDelinkCreateResponse)
def update_link_endpoint(record_id: int, payload: LinkDelinkCreate):
    try:
        update_link_record(record_id, payload)
        return {"id": record_id, "message": "Record updated successfully"}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Update failed: {str(e)}")


@router.get("/{record_id}")
def get_link_endpoint(record_id: int):
    try:
        record = get_link_record(record_id)
        if record is None:
            raise HTTPException(status_code=404, detail=f"Record {record_id} not found")
        return record
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to fetch record: {str(e)}")


@router.patch("/{record_id}/approve")
def approve_endpoint(record_id: int):
    try:
        approve_link(record_id)
        return {"message": "Record approved"}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Approve failed: {str(e)}")


@router.patch("/{record_id}/reject")
def reject_endpoint(record_id: int):
    try:
        reject_link(record_id)
        return {"message": "Record rejected"}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Reject failed: {str(e)}")


@router.patch("/{record_id}/delink")
def delink_endpoint(record_id: int):
    try:
        delink_record(record_id)
        return {"message": "Record de-linked - status reset to Pending"}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"De-Link failed: {str(e)}")


@router.delete("/{record_id}")
def delete_endpoint(record_id: int):
    try:
        delete_link_record(record_id)
        return {"message": "Record deleted"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Delete failed: {str(e)}")


# ---------------------------------------------------------------------------
# Detail sub-resource routes  (/link-delink/{id}/details)
# ---------------------------------------------------------------------------

@router.post("/{link_delink_id}/details")
def add_details_endpoint(link_delink_id: int, payload: LinkDelinkDetailCreate):
    """
    Associate one or more Footnote / Modification / In-Lieu records with an
    existing Link/Delink parent.  All inserts are atomic – partial failure
    rolls back every detail row for this request.

    Request body example:
    ```json
    {
      "footnote_ids": [58],
      "modification_ids": [3, 49, 55, 56, 57],
      "inlieu_ids": [1]
    }
    ```
    """
    try:
        result = add_link_delink_details(link_delink_id, payload)
        return {
            "success": True,
            "message": f"{result['count']} detail record(s) linked successfully.",
            "link_delink_id": result["link_delink_id"],
            "inserted": result["inserted"],
        }
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Failed to save Link/Delink details: {str(e)}",
        )


@router.get("/{link_delink_id}/details")
def get_details_endpoint(link_delink_id: int):
    """
    Return all detail records for the given Link/Delink parent, grouped by
    record type (footnotes / modifications / inlieu).
    """
    try:
        result = get_link_delink_details(link_delink_id)
        return result
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Failed to fetch Link/Delink details: {str(e)}",
        )


@router.delete("/{link_delink_id}/details/{detail_id}")
def remove_detail_endpoint(link_delink_id: int, detail_id: int):
    """
    Remove (delink) a single detail record by its own ID.
    The detail row must belong to the specified Link/Delink parent.
    """
    try:
        remove_link_delink_detail(link_delink_id, detail_id)
        return {"message": f"Detail record {detail_id} removed successfully."}
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Failed to remove detail record: {str(e)}",
        )
