from pydantic import BaseModel
from typing import Optional


class CopyWePeCreate(BaseModel):
    type_of_doc: str
    existing_we_pe_no: str
    new_we_pe_no: str


class CopyWePeCreateResponse(BaseModel):
    id: int
    message: str