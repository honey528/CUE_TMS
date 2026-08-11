from database.connection import get_connection
from repositories.vetting_repository import search_for_vetting, insert_vetting
from schemas.vetting_schema import VettingCreate


def list_for_vetting(
    type_of_doc=None,
    miso_we_pe_no=None,
    we_pe_title=None,
    arm_service=None,
    sponsor_directorate=None,
    search_operator="AND",
):
    connection = get_connection()
    try:
        cursor = connection.cursor()
        results = search_for_vetting(
            cursor, type_of_doc, miso_we_pe_no, we_pe_title, arm_service, sponsor_directorate, search_operator
        )
        cursor.close()
        return results
    finally:
        connection.close()


def create_vetting(payload: VettingCreate) -> int:
    connection = get_connection()
    try:
        cursor = connection.cursor()
        new_id = insert_vetting(
            cursor,
            miso_wepe_no=payload.miso_we_pe_no,
            document_type=payload.document_type,
            vetting_type=payload.vetting_type,
            vetted_by="admin",
        )
        connection.commit()
        return new_id
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()