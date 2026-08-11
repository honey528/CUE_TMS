from pydantic import BaseModel
from typing import Optional


class StandardAuthCreate(BaseModel):
    type_of_doc: str
    miso_we_pe_no: str
    mct_no: str
    veh_nomenclature: Optional[str] = None
    authorisation: Optional[int] = 0
    remarks: Optional[str] = None


class StandardAuthUpdate(StandardAuthCreate):
    pass


class StandardAuthCreateResponse(BaseModel):
    id: int
    message: str


class RejectPayload(BaseModel):
    reject_type: str
    reject_reason: Optional[str] = None