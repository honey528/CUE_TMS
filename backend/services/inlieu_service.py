from database.connection import get_connection
from repositories.capture_title_repository import get_lookup_id
from repositories.inlieu_repository import (
    get_capture_title_id_by_miso,
    get_base_authorisation,
    search_standard_vehicles,
    search_inlieu_vehicles,
    check_inlieu_duplicate,
    insert_inlieu,
    get_inlieu_by_id,
    update_inlieu,
    search_inlieu,
    update_status,
    delete_inlieu,
)
from schemas.inlieu_schema import InLieuCreate, InLieuUpdate


def get_base_authorisation_for_vehicle(miso_we_pe_no: str, veh_nomenclature: str = None, mct_id: str = None):
    connection = get_connection()
    try:
        cursor = connection.cursor()
        authorisation = get_base_authorisation(cursor, miso_we_pe_no, mct_id=mct_id, veh_nomenclature=veh_nomenclature)
        cursor.close()
        return authorisation
    finally:
        connection.close()


def get_standard_vehicles(miso_we_pe_no: str, term: str = None):
    connection = get_connection()
    try:
        cursor = connection.cursor()
        results = search_standard_vehicles(cursor, miso_we_pe_no, term)
        cursor.close()
        return results
    finally:
        connection.close()


def get_inlieu_vehicles(term: str = None):
    connection = get_connection()
    try:
        cursor = connection.cursor()
        results = search_inlieu_vehicles(cursor, term)
        cursor.close()
        return results
    finally:
        connection.close()


def create_inlieu(payload: InLieuCreate) -> int:
    connection = get_connection()
    try:
        cursor = connection.cursor()

        miso_we_pe_id = get_capture_title_id_by_miso(cursor, payload.type_of_doc, payload.miso_we_pe_no)
        if miso_we_pe_id is None:
            raise ValueError(
                f"No captured document exists for Type of Document '{payload.type_of_doc}' "
                f"and MISO WE/PE No '{payload.miso_we_pe_no}'. Please select a valid captured document."
            )

        pending_status_id = get_lookup_id(cursor, "STATUS", "Pending")
        if pending_status_id is None:
            raise ValueError("STATUS lookup value 'Pending' not found in cue_tms_lookup")

        std_mct_id = payload.std_mct_id or payload.std_mct_no or payload.std_veh_nomenclature
        inlieu_mct_id = payload.inlieu_mct_id or payload.inlieu_mct_no or payload.inlieu_veh_nomenclature

        if check_inlieu_duplicate(
            cursor,
            payload.miso_we_pe_no,
            std_mct_id=std_mct_id,
            inlieu_mct_id=inlieu_mct_id,
            inlieu_auth_value=payload.inlieu_auth_value or 0,
        ):
            raise ValueError(f"An In-Lieu record with Standard MCT '{payload.std_mct_no or std_mct_id}', In-Lieu MCT '{payload.inlieu_mct_no or inlieu_mct_id}', and Authorization '{payload.inlieu_auth_value}' already exists under MISO WE/PE '{payload.miso_we_pe_no}'")

        new_id = insert_inlieu(
            cursor,
            {
                "type_of_doc": payload.type_of_doc,
                "miso_we_pe_id": miso_we_pe_id,
                "std_mct_id": std_mct_id,
                "inlieu_mct_id": inlieu_mct_id,
                "inlieu_auth_value": payload.inlieu_auth_value or 0,
                "condition": payload.condition,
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


def get_inlieu_record(record_id: int):
    connection = get_connection()
    try:
        cursor = connection.cursor()
        record = get_inlieu_by_id(cursor, record_id)
        cursor.close()
        return record
    finally:
        connection.close()


def update_inlieu_record(record_id: int, payload: InLieuUpdate):
    connection = get_connection()
    try:
        cursor = connection.cursor()

        miso_we_pe_id = get_capture_title_id_by_miso(cursor, payload.type_of_doc, payload.miso_we_pe_no)
        if miso_we_pe_id is None:
            raise ValueError(
                f"No captured document exists for Type of Document '{payload.type_of_doc}' "
                f"and MISO WE/PE No '{payload.miso_we_pe_no}'. Please select a valid captured document."
            )


        pending_status_id = get_lookup_id(cursor, "STATUS", "Pending")
        if pending_status_id is None:
            raise ValueError("STATUS lookup value 'Pending' not found in cue_tms_lookup")

        std_mct_id = payload.std_mct_id or payload.std_mct_no or payload.std_veh_nomenclature
        inlieu_mct_id = payload.inlieu_mct_id or payload.inlieu_mct_no or payload.inlieu_veh_nomenclature

        if check_inlieu_duplicate(
            cursor,
            payload.miso_we_pe_no,
            std_mct_id=std_mct_id,
            inlieu_mct_id=inlieu_mct_id,
            inlieu_auth_value=payload.inlieu_auth_value or 0,
            exclude_id=record_id,
        ):
            raise ValueError(f"An In-Lieu record with Standard MCT '{payload.std_mct_no or std_mct_id}', In-Lieu MCT '{payload.inlieu_mct_no or inlieu_mct_id}', and Authorization '{payload.inlieu_auth_value}' already exists under MISO WE/PE '{payload.miso_we_pe_no}'")

        rows_affected = update_inlieu(
            cursor,
            record_id,
            {
                "type_of_doc": payload.type_of_doc,
                "miso_we_pe_id": miso_we_pe_id,
                "std_mct_id": std_mct_id,
                "inlieu_mct_id": inlieu_mct_id,
                "inlieu_auth_value": payload.inlieu_auth_value or 0,
                "condition": payload.condition,
                "remarks": payload.remarks,
                "status": pending_status_id,
            },
        )
        if rows_affected == 0:
            raise ValueError(f"No In-Lieu Authorization record found with id {record_id}")

        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()


def list_inlieu(type_of_doc=None, miso_we_pe_no=None, we_pe_title=None, std_veh_nomenclature=None, inlieu_mct_no=None, inlieu_veh_nomenclature=None, status_label=None, miso_we_pe_id=None):
    connection = get_connection()
    try:
        cursor = connection.cursor()
        results = search_inlieu(
            cursor, type_of_doc, miso_we_pe_no, we_pe_title, std_veh_nomenclature,
            inlieu_mct_no, inlieu_veh_nomenclature, status_label, miso_we_pe_id=miso_we_pe_id,
        )
        cursor.close()
        return results
    finally:
        connection.close()


def approve_inlieu(record_id: int):
    connection = get_connection()
    try:
        cursor = connection.cursor()
        approved_id = get_lookup_id(cursor, "STATUS", "Approved")
        if approved_id is None:
            raise ValueError("STATUS lookup value 'Approved' not found in cue_tms_lookup")
        rows_affected = update_status(cursor, record_id, approved_id)
        if rows_affected == 0:
            raise ValueError(f"No In-Lieu Authorization record found with id {record_id}")
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()


def reject_inlieu(record_id: int, reject_type: str = None, reject_reason: str = None):
    connection = get_connection()
    try:
        cursor = connection.cursor()
        rejected_id = get_lookup_id(cursor, "STATUS", "Rejected")
        if rejected_id is None:
            raise ValueError("STATUS lookup value 'Rejected' not found in cue_tms_lookup")
        rows_affected = update_status(cursor, record_id, rejected_id, reject_type, reject_reason)
        if rows_affected == 0:
            raise ValueError(f"No In-Lieu Authorization record found with id {record_id}")
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()


def delete_inlieu_record(record_id: int):
    connection = get_connection()
    try:
        cursor = connection.cursor()
        delete_inlieu(cursor, record_id)
        connection.commit()
    finally:
        connection.close()
