from database.connection import get_connection
from repositories.capture_title_repository import get_lookup_id
from repositories.standard_auth_repository import get_mct_by_no
from repositories.transport_modification_repository import (
    get_capture_title_id_by_miso,
    get_base_authorisation,
    check_modification_duplicate,
    insert_modification,
    get_modification_by_id,
    update_modification,
    search_modifications,
    update_status,
    delete_modification,
)
from schemas.transport_modification_schema import TransportModificationCreate, TransportModificationUpdate

AUTH_TYPE_MAP = {"Increase": "INC", "Decrease": "DEC", "INC": "INC", "DEC": "DEC"}

SCENARIO_MAP = {
    "LOC": "LOCATION",
    "LOCATION": "LOCATION",
    "CMD": "FORMATION",
    "FORMATION": "FORMATION",
    "UNIT": "UNIT",
    "OTH": "OTHER",
    "OTHER": "OTHER",
}


def _resolve_scenario_value(mod_scenario: str, mod_scenario_value: str) -> str:
    scenario_upper = (mod_scenario or "").strip().upper()
    if scenario_upper in ("OTH", "OTHER"):
        return "OTHER"
    return (mod_scenario_value or "").strip() or "OTHER"


def _resolve_vehicle(cursor, mct_no: str, veh_nomenclature: str):
    if not mct_no and not veh_nomenclature:
        return None, None, None

    if mct_no:
        mct_record = get_mct_by_no(cursor, mct_no)
        if mct_record:
            return mct_record["mct_no"], mct_record["mct_no"], mct_record["veh_nomenclature"]

    return mct_no, mct_no, veh_nomenclature or mct_no


def get_base_authorisation_for_vehicle(miso_we_pe_no: str, veh_nomenclature: str = None, mct_no: str = None):
    connection = get_connection()
    try:
        cursor = connection.cursor()
        mct_id = None
        if mct_no:
            mct_rec = get_mct_by_no(cursor, mct_no)
            if mct_rec:
                mct_id = mct_rec["id"]
        authorisation = get_base_authorisation(cursor, miso_we_pe_no, mct_id=mct_id, veh_nomenclature=veh_nomenclature)
        cursor.close()
        return authorisation if authorisation is not None else 0
    finally:
        connection.close()


def _validate_auth_amount(cursor, miso_we_pe_no: str, mct_id: str, veh_nomenclature: str, auth_type: str, auth_amount: int):
    resolved_type = AUTH_TYPE_MAP.get(auth_type, auth_type)
    val = auth_amount or 0
    if val <= 0:
        if resolved_type == "INC":
            raise ValueError("Cannot increase: Increase amount must be greater than 0")
        elif resolved_type == "DEC":
            raise ValueError("Cannot decrease: Decrease amount must be greater than 0")
        else:
            raise ValueError("Amount of Increase/Decrease must be greater than 0")

    if resolved_type == "DEC":
        base_auth = get_base_authorisation(cursor, miso_we_pe_no, mct_id=mct_id, veh_nomenclature=veh_nomenclature)
        base_auth_val = base_auth if base_auth is not None else 0
        if base_auth_val == 0:
            raise ValueError("Cannot decrease: Base Authorization for this vehicle is 0")
        if val > base_auth_val:
            raise ValueError(f"Cannot decrease: Decrease amount ({val}) cannot exceed Base Authorization ({base_auth_val})")


def create_transport_modification(payload: TransportModificationCreate) -> int:
    connection = get_connection()
    try:
        cursor = connection.cursor()

        miso_we_pe_id = get_capture_title_id_by_miso(cursor, payload.type_of_doc, payload.miso_we_pe_no)
        if miso_we_pe_id is None:
            raise ValueError(
                f"No captured document exists for Type of Document '{payload.type_of_doc}' "
                f"and MISO WE/PE No '{payload.miso_we_pe_no}'. Please select a valid captured document."
            )

        mct_id, resolved_mct_no, veh_nomenclature = _resolve_vehicle(cursor, payload.mct_no, payload.veh_nomenclature)
        _validate_auth_amount(cursor, payload.miso_we_pe_no, mct_id, veh_nomenclature, payload.mod_auth_operation_type, payload.mod_auth_amount)

        pending_status_id = get_lookup_id(cursor, "STATUS", "Pending")
        if pending_status_id is None:
            raise ValueError("STATUS lookup value 'Pending' not found in cue_tms_lookup")

        scenario_code = SCENARIO_MAP.get((payload.mod_scenario or "").strip().upper(), (payload.mod_scenario or "").strip().upper())
        scenario_value = _resolve_scenario_value(scenario_code, payload.mod_scenario_value)

        if check_modification_duplicate(
            cursor,
            payload.miso_we_pe_no,
            mct_id=mct_id,
            mct_no=payload.mct_no,
            veh_nomenclature=veh_nomenclature,
            modification=payload.modification,
            mod_scenario=scenario_code,
            mod_scenario_value=scenario_value,
        ):
            raise ValueError(f"A Modification record for MCT No '{payload.mct_no}' with Modification '{payload.modification}', scenario '{scenario_code}' ('{scenario_value}') already exists under MISO WE/PE '{payload.miso_we_pe_no}'")

        new_id = insert_modification(
            cursor,
            {
                "type_of_doc": payload.type_of_doc,
                "miso_we_pe_id": miso_we_pe_id,
                "modification": payload.modification,
                "mod_scenario": scenario_code,
                "mod_scenario_value": scenario_value[:100],
                "mct_id": mct_id,
                "mod_auth_operation_type": AUTH_TYPE_MAP.get(payload.mod_auth_operation_type, payload.mod_auth_operation_type),
                "mod_auth_amount": payload.mod_auth_amount or 0,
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


def get_transport_modification_record(record_id: int):
    connection = get_connection()
    try:
        cursor = connection.cursor()
        record = get_modification_by_id(cursor, record_id)
        cursor.close()
        return record
    finally:
        connection.close()


def update_transport_modification_record(record_id: int, payload: TransportModificationUpdate):
    connection = get_connection()
    try:
        cursor = connection.cursor()

        miso_we_pe_id = get_capture_title_id_by_miso(cursor, payload.type_of_doc, payload.miso_we_pe_no)
        if miso_we_pe_id is None:
            raise ValueError(
                f"No captured document exists for Type of Document '{payload.type_of_doc}' "
                f"and MISO WE/PE No '{payload.miso_we_pe_no}'. Please select a valid captured document."
            )


        mct_id, resolved_mct_no, veh_nomenclature = _resolve_vehicle(cursor, payload.mct_no, payload.veh_nomenclature)
        _validate_auth_amount(cursor, payload.miso_we_pe_no, mct_id, veh_nomenclature, payload.mod_auth_operation_type, payload.mod_auth_amount)

        pending_status_id = get_lookup_id(cursor, "STATUS", "Pending")
        if pending_status_id is None:
            raise ValueError("STATUS lookup value 'Pending' not found in cue_tms_lookup")

        scenario_code = SCENARIO_MAP.get((payload.mod_scenario or "").strip().upper(), (payload.mod_scenario or "").strip().upper())
        scenario_value = _resolve_scenario_value(scenario_code, payload.mod_scenario_value)

        if check_modification_duplicate(
            cursor,
            payload.miso_we_pe_no,
            mct_id=mct_id,
            mct_no=payload.mct_no,
            veh_nomenclature=veh_nomenclature,
            modification=payload.modification,
            mod_scenario=scenario_code,
            mod_scenario_value=scenario_value,
            exclude_id=record_id,
        ):
            raise ValueError(f"A Modification record for MCT No '{payload.mct_no}' with Modification '{payload.modification}', scenario '{scenario_code}' ('{scenario_value}') already exists under MISO WE/PE '{payload.miso_we_pe_no}'")

        rows_affected = update_modification(
            cursor,
            record_id,
            {
                "type_of_doc": payload.type_of_doc,
                "miso_we_pe_id": miso_we_pe_id,
                "modification": payload.modification,
                "mod_scenario": scenario_code,
                "mod_scenario_value": scenario_value[:100],
                "mct_id": mct_id,
                "mod_auth_operation_type": AUTH_TYPE_MAP.get(payload.mod_auth_operation_type, payload.mod_auth_operation_type),
                "mod_auth_amount": payload.mod_auth_amount or 0,
                "remarks": payload.remarks,
                "status": pending_status_id,
                "last_updated_by": "admin",
            },
        )
        if rows_affected == 0:
            raise ValueError(f"No Transport Modification record found with id {record_id}")

        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()


def list_transport_modifications(type_of_doc=None, miso_we_pe_no=None, we_pe_title=None, veh_nomenclature=None, modification=None, status_label=None, miso_we_pe_id=None, mct_no=None):
    connection = get_connection()
    try:
        cursor = connection.cursor()
        results = search_modifications(cursor, type_of_doc, miso_we_pe_no, we_pe_title, veh_nomenclature, modification, status_label, miso_we_pe_id=miso_we_pe_id, mct_no=mct_no)
        cursor.close()
        return results
    finally:
        connection.close()


def approve_transport_modification(record_id: int, vetted_by: str = "admin"):
    connection = get_connection()
    try:
        cursor = connection.cursor()
        approved_id = get_lookup_id(cursor, "STATUS", "Approved")
        if approved_id is None:
            raise ValueError("STATUS lookup value 'Approved' not found in cue_tms_lookup")
        rows_affected = update_status(cursor, record_id, approved_id, vetted_by=vetted_by)
        if rows_affected == 0:
            raise ValueError(f"No Transport Modification record found with id {record_id}")
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()


def reject_transport_modification(record_id: int, reject_type: str = None, reject_reason: str = None, vetted_by: str = "admin"):
    connection = get_connection()
    try:
        cursor = connection.cursor()
        rejected_id = get_lookup_id(cursor, "STATUS", "Rejected")
        if rejected_id is None:
            raise ValueError("STATUS lookup value 'Rejected' not found in cue_tms_lookup")
        rows_affected = update_status(cursor, record_id, rejected_id, reject_type, reject_reason, vetted_by=vetted_by)
        if rows_affected == 0:
            raise ValueError(f"No Transport Modification record found with id {record_id}")
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()


def delete_transport_modification_record(record_id: int):
    connection = get_connection()
    try:
        cursor = connection.cursor()
        delete_modification(cursor, record_id)
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()
