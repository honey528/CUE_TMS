from fastapi import APIRouter, HTTPException, Query
from schemas.vetting_schema import VettingCreate, VettingCreateResponse
from services.vetting_service import list_for_vetting, create_vetting

router = APIRouter(prefix="/vetting", tags=["Transport UE Vetting"])


@router.get("")
def search_vetting_endpoint(
    type_of_doc: str = Query(default=None),
    miso_we_pe_no: str = Query(default=None),
    we_pe_title: str = Query(default=None),
    arm_service: str = Query(default=None),
    sponsor_directorate: str = Query(default=None),
    search_operator: str = Query(default="AND"),
):
    try:
        return list_for_vetting(
            type_of_doc, miso_we_pe_no, we_pe_title, arm_service, sponsor_directorate, search_operator
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Search failed: {str(e)}")


@router.post("", response_model=VettingCreateResponse)
def save_vetting(payload: VettingCreate):
    try:
        new_id = create_vetting(payload)
        return {"id": new_id, "message": "Record vetted successfully"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Vetting failed: {str(e)}")