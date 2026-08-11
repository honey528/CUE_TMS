from pydantic import BaseModel
from typing import Optional


class VettingCreate(BaseModel):
    miso_we_pe_no: str
    document_type: str  # Type of Document: WE/PE/FE/GSL
    vetting_type: str   # "STANDARD" or "INLIEU"


class VettingCreateResponse(BaseModel):
    id: int
    message: str