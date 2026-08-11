from pydantic import BaseModel
from typing import Optional

from schemas.inc_dec_notes_schema import BaseAuthorisationResponse  # noqa: F401


class InLieuCreate(BaseModel):
    type_of_doc: str
    miso_we_pe_no: str
    std_mct_id: Optional[str] = None
    std_mct_no: Optional[str] = None
    std_veh_nomenclature: Optional[str] = None
    base_authorisation: Optional[int] = 0
    inlieu_mct_id: Optional[str] = None
    inlieu_mct_no: Optional[str] = None
    inlieu_veh_nomenclature: Optional[str] = None
    inlieu_auth_value: Optional[int] = 0
    condition: str
    remarks: Optional[str] = None


class InLieuUpdate(InLieuCreate):
    pass


class InLieuCreateResponse(BaseModel):
    id: int
    message: str


class RejectPayload(BaseModel):
    reject_type: str
    reject_reason: Optional[str] = None
