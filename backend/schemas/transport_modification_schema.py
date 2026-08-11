from pydantic import BaseModel
from typing import Optional
from schemas.inc_dec_notes_schema import BaseAuthorisationResponse  # noqa: F401


class TransportModificationCreate(BaseModel):
    type_of_doc: str
    miso_we_pe_no: str
    modification: str
    mod_scenario: str
    mod_scenario_value: str
    mct_no: Optional[str] = None
    veh_nomenclature: Optional[str] = None
    mod_auth_operation_type: str  # "Increase" or "Decrease" or "INC" or "DEC"
    mod_auth_amount: Optional[int] = 0
    remarks: Optional[str] = None


class TransportModificationUpdate(TransportModificationCreate):
    pass


class TransportModificationCreateResponse(BaseModel):
    id: int
    message: str


class RejectPayload(BaseModel):
    reject_type: str
    reject_reason: Optional[str] = None
