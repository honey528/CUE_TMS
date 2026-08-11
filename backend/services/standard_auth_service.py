from database.connection import get_connection
from repositories.capture_title_repository import get_lookup_id
from repositories.standard_auth_repository import (
    get_capture_title_id_by_miso,
    get_mct_options,
    get_mct_by_no,
    insert_standard_auth,
    get_standard_auth_by_id,
    update_standard_auth,
    search_standard_auth,
    update_status,
    delete_standard_auth,
)
from schemas.standard_auth_schema import StandardAuthCreate, StandardAuthUpdate

VEHICLE_OPTIONS = [
    {"id": "1", "mct_no": "MCT-1001", "veh_nomenclature": "Vehicle 1"},
    {"id": "2", "mct_no": "MCT-1002", "veh_nomenclature": "Vehicle 2"},
    {"id": "3", "mct_no": "MCT-1003", "veh_nomenclature": "Vehicle 3"},
]
FALLBACK_VEHICLE_OPTIONS = VEHICLE_OPTIONS
VEHICLE_BY_MCT_NO = {v["mct_no"].strip().upper(): v for v in VEHICLE_OPTIONS}



def list_vehicle_options():
    connection = get_connection()
    try:
        cursor = connection.cursor()
        options = get_mct_options(cursor)
        cursor.close()
        return options if options else FALLBACK_VEHICLE_OPTIONS
    except Exception as e:
        print(f"Error fetching MCT options: {e}")
        return FALLBACK_VEHICLE_OPTIONS
    finally:
        connection.close()


def _resolve_vehicle(cursor, mct_no: str, veh_nomenclature: str):
    if not mct_no:
        raise ValueError("MCT No is required")

    mct_record = get_mct_by_no(cursor, mct_no)
    if mct_record:
        return mct_record["id"], mct_record["veh_nomenclature"]

    fallback_map = {v["mct_no"].strip().upper(): v for v in FALLBACK_VEHICLE_OPTIONS}
    found = fallback_map.get(mct_no.strip().upper())
    if found:
        return found["id"], found["veh_nomenclature"]

    return None, veh_nomenclature or mct_no


def create_standard_auth(payload: StandardAuthCreate) -> int:
    connection = get_connection()
    try:
        cursor = connection.cursor()

        miso_we_pe_id = get_capture_title_id_by_miso(cursor, payload.type_of_doc, payload.miso_we_pe_no)
        if miso_we_pe_id is None:
            raise ValueError(
                f"No captured document exists for Type of Document '{payload.type_of_doc}' "
                f"and MISO WE/PE No '{payload.miso_we_pe_no}'. Please select a valid captured document."
            )

        if payload.authorisation is None or payload.authorisation <= 0:
            raise ValueError("Base Authorization cannot be 0. Please enter a value greater than 0.")

        mct_id, veh_nomenclature = _resolve_vehicle(cursor, payload.mct_no, payload.veh_nomenclature)

        pending_status_id = get_lookup_id(cursor, "STATUS", "Pending")

        new_id = insert_standard_auth(
            cursor,
            {
                "type_of_doc": payload.type_of_doc,
                "miso_we_pe_id": miso_we_pe_id,
                "mct_id": mct_id,
                "veh_nomenclature": veh_nomenclature,
                "authorisation": payload.authorisation or 0,
                "remarks": payload.remarks,
                "status": pending_status_id,
                "created_by": "admin",
            },
        )

        connection.commit()
        return new_id
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()


def get_standard_auth_record(record_id: int):
    connection = get_connection()
    try:
        cursor = connection.cursor()
        record = get_standard_auth_by_id(cursor, record_id)
        cursor.close()
        return record
    finally:
        connection.close()


def update_standard_auth_record(record_id: int, payload: StandardAuthUpdate):
    connection = get_connection()
    try:
        cursor = connection.cursor()

        miso_we_pe_id = get_capture_title_id_by_miso(cursor, payload.type_of_doc, payload.miso_we_pe_no)
        if miso_we_pe_id is None:
            raise ValueError(
                f"No captured document exists for Type of Document '{payload.type_of_doc}' "
                f"and MISO WE/PE No '{payload.miso_we_pe_no}'. Please select a valid captured document."
            )


        if payload.authorisation is None or payload.authorisation <= 0:
            raise ValueError("Base Authorization cannot be 0. Please enter a value greater than 0.")

        mct_id, veh_nomenclature = _resolve_vehicle(cursor, payload.mct_no, payload.veh_nomenclature)

        pending_status_id = get_lookup_id(cursor, "STATUS", "Pending")

        rows_affected = update_standard_auth(
            cursor,
            record_id,
            {
                "type_of_doc": payload.type_of_doc,
                "miso_we_pe_id": miso_we_pe_id,
                "mct_id": mct_id,
                "veh_nomenclature": veh_nomenclature,
                "authorisation": payload.authorisation or 0,
                "remarks": payload.remarks,
                "status": pending_status_id,
            },
        )
        if rows_affected == 0:
            raise ValueError(f"No Standard Auth record found with id {record_id}")

        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()


def list_standard_auth(type_of_doc=None, miso_we_pe_no=None, we_pe_title=None, veh_nomenclature=None, status_label=None, miso_we_pe_id=None):
    connection = get_connection()
    try:
        cursor = connection.cursor()
        results = search_standard_auth(cursor, type_of_doc, miso_we_pe_no, we_pe_title, veh_nomenclature, status_label, miso_we_pe_id=miso_we_pe_id)
        cursor.close()
        return results
    finally:
        connection.close()


def approve_standard_auth(record_id: int):
    connection = get_connection()
    try:
        cursor = connection.cursor()
        approved_id = get_lookup_id(cursor, "STATUS", "Approved")
        if approved_id is None:
            raise ValueError("STATUS lookup value 'Approved' not found in cue_tms_lookup")
        rows_affected = update_status(cursor, record_id, approved_id)
        if rows_affected == 0:
            raise ValueError(f"No Standard Auth record found with id {record_id}")
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()


def reject_standard_auth(record_id: int, reject_type: str = None, reject_reason: str = None):
    connection = get_connection()
    try:
        cursor = connection.cursor()
        rejected_id = get_lookup_id(cursor, "STATUS", "Rejected")
        if rejected_id is None:
            raise ValueError("STATUS lookup value 'Rejected' not found in cue_tms_lookup")
        rows_affected = update_status(cursor, record_id, rejected_id, reject_type, reject_reason)
        if rows_affected == 0:
            raise ValueError(f"No Standard Auth record found with id {record_id}")
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()


def delete_standard_auth_record(record_id: int):
    connection = get_connection()
    try:
        cursor = connection.cursor()
        delete_standard_auth(cursor, record_id)
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()