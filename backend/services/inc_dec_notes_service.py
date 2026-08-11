from database.connection import get_connection
from repositories.capture_title_repository import get_lookup_id
from repositories.inc_dec_notes_repository import (
    get_capture_title_id_by_miso,
    check_inc_dec_duplicate,
    get_base_authorisation,
    get_standard_auth_info,
    insert_footnote,
    get_footnote_by_id,
    update_footnote,
    search_footnotes,
    update_status,
    delete_footnote,
)
from schemas.inc_dec_notes_schema import IncDecNotesCreate, IncDecNotesUpdate

# Reuses the SAME hardcoded vehicle/MCT master list as Standard
# Authorisation - one source of truth, so an MCT No accepted on one module
# is guaranteed to be accepted (and display the same veh_nomenclature) on
# this one too.
from repositories.standard_auth_repository import get_mct_by_no

AUTH_TYPE_MAP = {"Increase": "INC", "Decrease": "DEC"}

SCENARIO_LABELS = {
    "UNIT": "Unit",
    "CMD": "Formation",
    "FORMATION": "Formation",
    "LOC": "Location",
    "LOCATION": "Location",
    "OTH": "Others",
    "OTHER": "Others",
}

SCENARIO_FIELD_OPTIONS = {
    "UNIT": ["1 Infantry Battalion", "2 Armoured Regiment"],
    "CMD": ["Northern Command", "Southern Command"],
    "FORMATION": ["Northern Command", "Southern Command"],
    "LOC": ["Delhi", "Pune"],
    "LOCATION": ["Delhi", "Pune"],
}


def list_scenario_options():
    return {code: {"label": SCENARIO_LABELS.get(code, code), "options": values} for code, values in SCENARIO_FIELD_OPTIONS.items()}


def _build_gen_notes_cond(notes_scenario: str, notes_scenario_value: str) -> str:
    label = SCENARIO_LABELS.get(notes_scenario, notes_scenario)
    value = notes_scenario_value or ""
    return f"{label}: {value}".strip()


def _resolve_scenario_value(notes_scenario: str, notes_scenario_value: str) -> str:
    scenario_upper = (notes_scenario or "").strip().upper()
    if scenario_upper in ("OTH", "OTHER"):
        return "OTHER"

    valid_options = SCENARIO_FIELD_OPTIONS.get(scenario_upper)
    if valid_options is None:
        raise ValueError(f"Invalid General Notes Condition '{notes_scenario}'")

    value = (notes_scenario_value or "").strip()
    match = next((opt for opt in valid_options if opt.strip().upper() == value.upper()), None)
    if match is None:
        label = SCENARIO_LABELS.get(scenario_upper, notes_scenario)
        raise ValueError(f"'{notes_scenario_value}' is not a valid {label} option. Please select one from the list.")

    return match[:50]


def _resolve_vehicle(cursor, mct_no: str, veh_nomenclature: str):
    if not mct_no:
        raise ValueError("MCT No is required")

    mct_record = get_mct_by_no(cursor, mct_no)
    if mct_record:
        return str(mct_record["id"]), mct_record["mct_no"], mct_record["veh_nomenclature"]

    return mct_no, mct_no, veh_nomenclature or mct_no


def get_base_authorisation_for_vehicle(miso_we_pe_no: str, veh_nomenclature: str, mct_no: str = None):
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


def _validate_auth_amount(cursor, miso_we_pe_no: str, mct_id: str, veh_nomenclature: str, auth_type: str, auth_value: int):
    resolved_type = AUTH_TYPE_MAP.get(auth_type, auth_type)
    val = auth_value or 0
    if val <= 0:
        if resolved_type == "INC":
            raise ValueError("Cannot increase: Increase amount must be greater than 0")
        elif resolved_type == "DEC":
            raise ValueError("Cannot decrease: Decrease amount must be greater than 0")
        else:
            raise ValueError("Amount of Increase/Decrease must be greater than 0")

    base_auth = get_base_authorisation(cursor, miso_we_pe_no, mct_id=mct_id, veh_nomenclature=veh_nomenclature)
    if base_auth is None:
        base_auth = 0

    if resolved_type == "DEC":
        if base_auth == 0:
            raise ValueError("Cannot decrease: Base Authorization for this vehicle is 0")
        if val > base_auth:
            raise ValueError(f"Cannot decrease: Decrease amount ({val}) cannot exceed Base Authorization ({base_auth})")


def create_inc_dec_notes(payload: IncDecNotesCreate) -> int:
    connection = get_connection()
    try:
        cursor = connection.cursor()

        miso_we_pe_id = get_capture_title_id_by_miso(cursor, payload.type_of_doc, payload.miso_we_pe_no)
        if miso_we_pe_id is None:
            raise ValueError(
                f"No captured document exists for Type of Document '{payload.type_of_doc}' "
                f"and MISO WE/PE No '{payload.miso_we_pe_no}'. Please select a valid captured document."
            )

        scenario_value = _resolve_scenario_value(payload.notes_scenario, payload.notes_scenario_value)
        mct_id, resolved_mct_no, veh_nomenclature = _resolve_vehicle(cursor, payload.mct_no, payload.veh_nomenclature)
        if check_inc_dec_duplicate(
            cursor,
            payload.miso_we_pe_no,
            mct_id=mct_id,
            mct_no=payload.mct_no,
            veh_nomenclature=veh_nomenclature,
            notes_scenario=payload.notes_scenario,
            notes_scenario_value=scenario_value,
        ):
            raise ValueError(f"An INC/DEC record for MCT No '{payload.mct_no}' with scenario '{payload.notes_scenario}' ('{scenario_value}') already exists under MISO WE/PE '{payload.miso_we_pe_no}'")

        _validate_auth_amount(cursor, payload.miso_we_pe_no, mct_id, veh_nomenclature, payload.notes_auth_type, payload.notes_auth_value)

        pending_status_id = get_lookup_id(cursor, "STATUS", "Pending")

        new_id = insert_footnote(
            cursor,
            {
                "type_of_doc": payload.type_of_doc,
                "miso_we_pe_id": miso_we_pe_id,
                "notes_scenario": payload.notes_scenario,
                "notes_scenario_value": scenario_value,
                "mct_id": str(mct_id) if mct_id is not None else None,
                "notes_auth_type": AUTH_TYPE_MAP.get(payload.notes_auth_type, payload.notes_auth_type),
                "notes_auth_value": payload.notes_auth_value or 0,
                "gen_notes_cond": payload.condition or "",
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


def get_inc_dec_notes_record(record_id: int):
    connection = get_connection()
    try:
        cursor = connection.cursor()
        record = get_footnote_by_id(cursor, record_id)
        cursor.close()
        return record
    finally:
        connection.close()


def update_inc_dec_notes_record(record_id: int, payload: IncDecNotesUpdate):
    connection = get_connection()
    try:
        cursor = connection.cursor()

        miso_we_pe_id = get_capture_title_id_by_miso(cursor, payload.type_of_doc, payload.miso_we_pe_no)
        if miso_we_pe_id is None:
            raise ValueError(
                f"No captured document exists for Type of Document '{payload.type_of_doc}' "
                f"and MISO WE/PE No '{payload.miso_we_pe_no}'. Please select a valid captured document."
            )


        scenario_value = _resolve_scenario_value(payload.notes_scenario, payload.notes_scenario_value)
        mct_id, resolved_mct_no, veh_nomenclature = _resolve_vehicle(cursor, payload.mct_no, payload.veh_nomenclature)
        if check_inc_dec_duplicate(
            cursor,
            payload.miso_we_pe_no,
            mct_id=mct_id,
            mct_no=payload.mct_no,
            veh_nomenclature=veh_nomenclature,
            notes_scenario=payload.notes_scenario,
            notes_scenario_value=scenario_value,
            exclude_id=record_id,
        ):
            raise ValueError(f"An INC/DEC record for MCT No '{payload.mct_no}' with scenario '{payload.notes_scenario}' ('{scenario_value}') already exists under MISO WE/PE '{payload.miso_we_pe_no}'")

        _validate_auth_amount(cursor, payload.miso_we_pe_no, mct_id, veh_nomenclature, payload.notes_auth_type, payload.notes_auth_value)

        pending_status_id = get_lookup_id(cursor, "STATUS", "Pending")

        rows_affected = update_footnote(
            cursor,
            record_id,
            {
                "type_of_doc": payload.type_of_doc,
                "miso_we_pe_id": miso_we_pe_id,
                "notes_scenario": payload.notes_scenario,
                "notes_scenario_value": scenario_value,
                "mct_id": str(mct_id) if mct_id is not None else None,
                "notes_auth_type": AUTH_TYPE_MAP.get(payload.notes_auth_type, payload.notes_auth_type),
                "notes_auth_value": payload.notes_auth_value or 0,
                "gen_notes_cond": payload.condition or "",
                "remarks": payload.remarks,
                "status": pending_status_id,
            },
        )
        if rows_affected == 0:
            raise ValueError(f"No Inc/Dec Notes record found with id {record_id}")

        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()


def list_inc_dec_notes(type_of_doc=None, miso_we_pe_no=None, we_pe_title=None, veh_nomenclature=None, status_label=None, miso_we_pe_id=None):
    connection = get_connection()
    try:
        cursor = connection.cursor()
        results = search_footnotes(cursor, type_of_doc, miso_we_pe_no, we_pe_title, veh_nomenclature, status_label, miso_we_pe_id=miso_we_pe_id)
        cursor.close()
        return results
    finally:
        connection.close()


def approve_inc_dec_notes(record_id: int):
    connection = get_connection()
    try:
        cursor = connection.cursor()
        approved_id = get_lookup_id(cursor, "STATUS", "Approved")
        if approved_id is None:
            raise ValueError("STATUS lookup value 'Approved' not found in cue_tms_lookup")
        rows_affected = update_status(cursor, record_id, approved_id)
        if rows_affected == 0:
            raise ValueError(f"No Inc/Dec Notes record found with id {record_id}")
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()


def reject_inc_dec_notes(record_id: int, reject_type: str = None, reject_reason: str = None):
    connection = get_connection()
    try:
        cursor = connection.cursor()
        rejected_id = get_lookup_id(cursor, "STATUS", "Rejected")
        if rejected_id is None:
            raise ValueError("STATUS lookup value 'Rejected' not found in cue_tms_lookup")
        rows_affected = update_status(cursor, record_id, rejected_id, reject_type, reject_reason)
        if rows_affected == 0:
            raise ValueError(f"No Inc/Dec Notes record found with id {record_id}")
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()


def delete_inc_dec_notes_record(record_id: int):
    connection = get_connection()
    try:
        cursor = connection.cursor()
        delete_footnote(cursor, record_id)
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()