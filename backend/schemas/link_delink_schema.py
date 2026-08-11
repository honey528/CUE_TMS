from pydantic import BaseModel
from typing import List, Optional


class LinkDelinkCreate(BaseModel):
    sus_no: str
    # unit_name is never persisted - cue_tms_link_delink only has a sus_no
    # column (VARCHAR2(8), no FK to a master Unit table since none exists
    # yet). Accepted here purely for API-shape consistency with the
    # frontend, same convention as veh_nomenclature on Inc/Dec Notes /
    # Transport Modification.
    unit_name: Optional[str] = None
    type_of_doc: str
    miso_we_pe_no: str
    remarks: Optional[str] = None


class LinkDelinkCreateResponse(BaseModel):
    id: int
    message: str


# ---------------------------------------------------------------------------
# Detail-level models (cue_tms_link_delink_detail)
# ---------------------------------------------------------------------------

class LinkDelinkDetailCreate(BaseModel):
    """
    Payload for POST /link-delink/{link_delink_id}/details.

    Supply one or more IDs across the three types.  At least one list must be
    non-empty – the service rejects a completely empty request before touching
    the database.
    """
    footnote_ids: List[int] = []
    modification_ids: List[int] = []
    inlieu_ids: List[int] = []


class LinkDelinkDetailItem(BaseModel):
    """One row returned inside GET /link-delink/{id}/details."""
    detail_id: int
    footnote_id: Optional[int] = None
    modification_id: Optional[int] = None
    inlieu_id: Optional[int] = None
    # Human-readable summary pulled from the source table via JOIN
    label: Optional[str] = None
    status: Optional[str] = None
    created_by: Optional[str] = None
    created_at: Optional[str] = None


class LinkDelinkDetailsGroupedResponse(BaseModel):
    """Response shape for GET /link-delink/{id}/details."""
    link_delink_id: int
    footnotes: List[LinkDelinkDetailItem] = []
    modifications: List[LinkDelinkDetailItem] = []
    inlieu: List[LinkDelinkDetailItem] = []
