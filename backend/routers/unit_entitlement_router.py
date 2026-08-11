"""
unit_entitlement_router.py

Router for View Unit Entitlement calculations.
Endpoint: GET /unit-entitlement/calculate
"""

import logging
from fastapi import APIRouter, HTTPException, Query
from services.unit_entitlement_service import calculate_unit_entitlement

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/unit-entitlement", tags=["Unit Entitlement"])


@router.get("/calculate")
def get_unit_entitlement(
    sus_no: str = Query(..., description="SUS No of the Unit"),
    type_of_doc: str = Query(..., description="Type of Document (WE/PE/FE/GSL)"),
    miso_we_pe_no: str = Query(..., description="MISO WE/PE No"),
):
    """
    Calculates MCT-level unit entitlement for the composite context (sus_no, type_of_doc, miso_we_pe_no).
    Enforces document existence and active link approval status before calculating summaries.
    """
    try:
        if not sus_no or not sus_no.strip():
            raise HTTPException(status_code=400, detail="SUS No is required.")
        if not type_of_doc or not type_of_doc.strip():
            raise HTTPException(status_code=400, detail="Type of Document is required.")
        if not miso_we_pe_no or not miso_we_pe_no.strip():
            raise HTTPException(status_code=400, detail="MISO WE/PE No is required.")

        data = calculate_unit_entitlement(
            sus_no.strip(), type_of_doc.strip(), miso_we_pe_no.strip()
        )
        return data

    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except HTTPException:
        raise
    except Exception as exc:
        logger.exception("Error calculating unit entitlement for %s + %s + %s", sus_no, type_of_doc, miso_we_pe_no)
        raise HTTPException(
            status_code=500, detail="Internal error calculating unit entitlement."
        ) from exc
