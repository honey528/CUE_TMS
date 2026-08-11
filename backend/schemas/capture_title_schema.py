from pydantic import BaseModel
from typing import List, Optional


class CaptureTitleCreate(BaseModel):
    type_of_doc: str
    approved_uploaded_we_pe_no: Optional[str] = None
    miso_we_pe_no: str
    is_new_we_pe: str
    superseded_we_pe_no: Optional[str] = None
    we_pe_title: str
    effective_from: Optional[str] = None
    effective_to: Optional[str] = None
    security_classification: str
    arm_service: str
    sponsor_directorate: str
    remarks: Optional[str] = None


class CaptureTitleUpdate(BaseModel):
    type_of_doc: str
    approved_uploaded_we_pe_no: Optional[str] = None
    miso_we_pe_no: str
    is_new_we_pe: str
    superseded_we_pe_no: Optional[str] = None
    we_pe_title: str
    effective_from: Optional[str] = None
    effective_to: Optional[str] = None
    security_classification: str
    arm_service: str
    sponsor_directorate: str
    remarks: Optional[str] = None


class CaptureTitleCreateResponse(BaseModel):
    id: int
    message: str


class UploadedWePeSuggestion(BaseModel):
    id: int
    uploaded_we_pe_no: str
    we_pe_title: Optional[str] = None
    effective_from: Optional[str] = None
    effective_to: Optional[str] = None
    security_classification: Optional[str] = None


class MisoWePeSuggestion(BaseModel):
    miso_we_pe_no: str


class RejectPayload(BaseModel):
    reject_type: str
    reject_reason: Optional[str] = None


class ApprovePayload(BaseModel):
    # copy_data / modules only matter for a superseding MISO (one with a
    # Superseded WE/PE No.) - a normal MISO approval ignores them entirely.
    # modules is a subset of the known authorization-module keys
    # (standard_auth, inc_dec, modification, in_lieu); an empty/omitted list
    # with copy_data=True copies nothing, matching "Copy Data = Yes" with no
    # modules selected.
    copy_data: bool = False
    modules: Optional[List[str]] = None