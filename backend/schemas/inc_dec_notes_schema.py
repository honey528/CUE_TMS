from pydantic import BaseModel
from typing import Optional


class IncDecNotesCreate(BaseModel):
    type_of_doc: str
    miso_we_pe_no: str
    notes_scenario: str
    notes_scenario_value: Optional[str] = None
    mct_no: str
    veh_nomenclature: Optional[str] = None
    notes_auth_type: str
    notes_auth_value: Optional[int] = 0
    condition: Optional[str] = None
    remarks: Optional[str] = None


class IncDecNotesUpdate(IncDecNotesCreate):
    pass


class IncDecNotesCreateResponse(BaseModel):
    id: int
    message: str


class RejectPayload(BaseModel):
    reject_type: str
    reject_reason: Optional[str] = None


class BaseAuthorisationResponse(BaseModel):
    authorisation: Optional[int] = None