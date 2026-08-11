from database.connection import get_connection
from repositories.capture_title_repository import get_lookup_id, copy_superseded_authorization_data
from repositories.copy_wepe_repository import (
    search_existing_records,
    get_source_record,
    insert_copy,
    search_copies,
)
from schemas.copy_wepe_schema import CopyWePeCreate


def search_existing(query: str):
    connection = get_connection()
    try:
        cursor = connection.cursor()
        results = search_existing_records(cursor, query)
        cursor.close()
        return results
    finally:
        connection.close()


def create_copy(payload: CopyWePeCreate) -> int:
    connection = get_connection()
    try:
        cursor = connection.cursor()

        source = get_source_record(cursor, payload.existing_we_pe_no)
        if source is None:
            raise ValueError(
                f"No Approved WE/PE Title record found for Existing WE/PE No '{payload.existing_we_pe_no}'"
            )

        pending_status_id = get_lookup_id(cursor, "STATUS", "Pending")

        new_id = insert_copy(
            cursor,
            {
                "type_of_doc": payload.type_of_doc,
                "miso_we_pe": payload.new_we_pe_no,
                "superseded_doc_no": payload.existing_we_pe_no,
                "we_pe_title": source["we_pe_title"],
                "effect_from": source["effect_from"],
                "effect_to": source["effect_to"],
                "security_classification": source["security_classification"],
                "arm_service_id": source["arm_service_id"],
                "sponsor_dte_id": source["sponsor_dte_id"],
                "letter_date": source["letter_date"],
                "status": pending_status_id,
                "created_by": "admin",
            },
        )

        # Copy WE/PE Title copies all authorization data immediately upon creation
        copy_superseded_authorization_data(cursor, payload.existing_we_pe_no, new_id)

        connection.commit()
        return new_id
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()


def list_copies(type_of_doc=None, miso_we_pe_no=None, we_pe_title=None, status_label=None):
    connection = get_connection()
    try:
        cursor = connection.cursor()
        results = search_copies(cursor, type_of_doc, miso_we_pe_no, we_pe_title, status_label)
        cursor.close()
        return results
    finally:
        connection.close()