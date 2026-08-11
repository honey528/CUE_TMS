import oracledb
from database.connection import get_connection
from repositories.capture_title_repository import (
    get_lookup_id,
    get_lookup_options,
    resolve_capture_title_id_by_miso,
    copy_standard_auth_data,
    copy_footnotes_data,
    copy_modification_data,
    copy_inlieu_data,
    mark_miso_we_pe_superseded,
    insert_capture_title,
    update_capture_title,
    get_capture_title_by_id,
    search_uploaded_we_pe_no,
    search_uploaded_we_pe_no_any_status,
    search_miso_we_pe,
    search_miso_we_pe_with_title,
    search_we_pe_title,
    search_we_pe_title_with_miso,
    search_capture_titles,
    update_capture_title_status,
    delete_capture_title,
)
from schemas.capture_title_schema import CaptureTitleCreate, CaptureTitleUpdate

# Modules that can be selectively copied from a superseded MISO record when
# the superseding record is approved (see approve_capture_title). Keys here
# are the values the frontend sends in the "modules" list of the approve
# request; they map to the existing per-module copy functions in the
# repository. This is the full set of authorization modules the Capture
# Title "View for Transport" / approval-preview screens already know about.
COPY_MODULE_FUNCS = {
    "standard_auth": copy_standard_auth_data,
    "inc_dec": copy_footnotes_data,
    "modification": copy_modification_data,
    "in_lieu": copy_inlieu_data,
}

REQUIRED_FIELD_LABELS = {
    "type_of_doc": "Type of Document",
    "approved_uploaded_we_pe_no": "Approved Uploaded WE/PE No",
    "miso_we_pe_no": "MISO WE/PE No",
    "is_new_we_pe": "Whether New WE/PE",
    "we_pe_title": "WE/PE Title",
    "effective_from": "Effective From",
    "effective_to": "Effective To",
    "security_classification": "Security Classification",
    "arm_service": "Arm/Service",
    "sponsor_directorate": "Sponsor Directorate",
    "superseded_we_pe_no": "Superseded WE/PE No",
}


def _is_blank(value) -> bool:
    return value is None or not str(value).strip()


def _validate_required_capture_fields(payload):
    """
    Backend-side mirror of the frontend's required-field list (see
    getRequiredFields in captureTitle.jsx) so a direct API call can't bypass
    it. This intentionally does NOT perform any same-MISO duplicate check -
    that validation has been removed from the active Create/Update flow.
    """
    if payload.is_new_we_pe not in ("Yes", "No"):
        raise ValueError("Whether New WE/PE must be 'Yes' or 'No'.")

    required_keys = [
        "type_of_doc",
        "approved_uploaded_we_pe_no",
        "miso_we_pe_no",
        "is_new_we_pe",
        "we_pe_title",
        "effective_from",
        "effective_to",
        "security_classification",
        "arm_service",
        "sponsor_directorate",
    ]
    missing = [REQUIRED_FIELD_LABELS[key] for key in required_keys if _is_blank(getattr(payload, key, None))]

    # Superseded WE/PE No is required only when Whether New WE/PE = "No";
    # when "Yes" it must not be required (and the frontend hides it).
    if payload.is_new_we_pe == "No" and _is_blank(payload.superseded_we_pe_no):
        missing.append(REQUIRED_FIELD_LABELS["superseded_we_pe_no"])

    if missing:
        raise ValueError(f"Missing required field(s): {', '.join(missing)}")


def _has_business_change(existing: dict, payload: CaptureTitleUpdate):
    """
    Compares an existing record (as returned by get_capture_title_by_id) to
    an incoming update payload, ignoring Remarks, so update_capture_title_record
    can enforce "at least one non-Remarks field must change" server-side -
    mirroring utils/editValidation.js's validateUpdateData on the frontend,
    but as the authoritative backend check.
    Returns (non_remarks_changed: bool, remarks_changed: bool).
    """

    def norm(value):
        return str(value or "").strip().upper()

    existing_arm_service = ARM_SERVICE_LABEL_MAP.get(existing.get("arm_service_id"), "")
    existing_sponsor_dte = SPONSOR_DTE_LABEL_MAP.get(existing.get("sponsor_dte_id"), "")

    comparisons = [
        (existing.get("type_of_doc"), payload.type_of_doc),
        (existing.get("uploaded_we_pe_no"), payload.approved_uploaded_we_pe_no),
        (existing.get("miso_we_pe_no"), payload.miso_we_pe_no),
        (existing.get("is_new_we_pe"), payload.is_new_we_pe),
        (existing.get("superseded_we_pe_no"), payload.superseded_we_pe_no),
        (existing.get("we_pe_title"), payload.we_pe_title),
        (existing.get("effective_from"), payload.effective_from),
        (existing.get("effective_to"), payload.effective_to),
        (existing.get("security_classification"), payload.security_classification),
        (existing_arm_service, payload.arm_service),
        (existing_sponsor_dte, payload.sponsor_directorate),
    ]
    non_remarks_changed = any(norm(a) != norm(b) for a, b in comparisons)
    remarks_changed = norm(existing.get("remarks")) != norm(payload.remarks)
    return non_remarks_changed, remarks_changed


ARM_SERVICE_OPTIONS = [
    {"id": 1, "unique_code": "Army"},
    {"id": 2, "unique_code": "Navy"},
    {"id": 3, "unique_code": "Air Force"},
]
# Keyed by UPPERCASE unique_code - see _resolve_common_ids for why (the
# frontend's dropdown submits the uppercased display value, e.g. "AIR
# FORCE", not this map's original "Air Force").
ARM_SERVICE_ID_MAP = {opt["unique_code"].upper(): opt["id"] for opt in ARM_SERVICE_OPTIONS}
ARM_SERVICE_LABEL_MAP = {opt["id"]: opt["unique_code"] for opt in ARM_SERVICE_OPTIONS}

SPONSOR_DIRECTORATE_OPTIONS = [
    {"id": 1, "unique_code": "Directorate A"},
    {"id": 2, "unique_code": "Directorate B"},
    {"id": 3, "unique_code": "Directorate C"},
]
SPONSOR_DTE_ID_MAP = {opt["unique_code"].upper(): opt["id"] for opt in SPONSOR_DIRECTORATE_OPTIONS}
SPONSOR_DTE_LABEL_MAP = {opt["id"]: opt["unique_code"] for opt in SPONSOR_DIRECTORATE_OPTIONS}


def _resolve_common_ids(security_classification, arm_service, sponsor_directorate, cursor):
    # get_lookup_id already matches case-insensitively (see repository.py).
    # ARM_SERVICE_ID_MAP/SPONSOR_DTE_ID_MAP are keyed by uppercase codes for
    # the same reason: captureTitleService.js's getLookupOptions uppercases
    # every lookup option's unique_code for display, and that uppercased
    # value is exactly what gets submitted back on Save/Update - so the
    # incoming value here is normalized to uppercase before lookup.
    security_classification_id = get_lookup_id(cursor, "SECURITY_CLASSIFICATION", security_classification)
    if security_classification_id is None:
        raise ValueError(f"Invalid Security Classification '{security_classification}'")

    arm_service_id = ARM_SERVICE_ID_MAP.get(str(arm_service or "").strip().upper())
    if arm_service_id is None:
        raise ValueError(f"Invalid Arm/Service '{arm_service}'")

    sponsor_dte_id = SPONSOR_DTE_ID_MAP.get(str(sponsor_directorate or "").strip().upper())
    if sponsor_dte_id is None:
        raise ValueError(f"Invalid Sponsor Directorate '{sponsor_directorate}'")

    return security_classification_id, arm_service_id, sponsor_dte_id


def list_lookup_options(domain_id: str):
    if domain_id == "ARM_SERVICE":
        return ARM_SERVICE_OPTIONS
    if domain_id == "SPONSOR_DIRECTORATE":
        return SPONSOR_DIRECTORATE_OPTIONS

    connection = get_connection()
    try:
        cursor = connection.cursor()
        results = get_lookup_options(cursor, domain_id)
        cursor.close()
        return results
    finally:
        connection.close()


def create_capture_title(payload: CaptureTitleCreate) -> int:
    # Backend is the final authority on required Capture fields - the
    # frontend's step-by-step field unlocking is a UI convenience only and
    # must not be relied upon to keep bad data out.
    _validate_required_capture_fields(payload)

    # Same-MISO duplicate validation has been intentionally removed from the
    # active Create flow: the same MISO WE/PE/FE/GSL No. (Pending or
    # Approved) may now be captured more than once with no comparison
    # against existing records.
    connection = get_connection()
    try:
        cursor = connection.cursor()

        is_new_we_pe_value = 1 if payload.is_new_we_pe == "Yes" else 0

        security_classification_id, arm_service_id, sponsor_dte_id = _resolve_common_ids(
            payload.security_classification, payload.arm_service, payload.sponsor_directorate, cursor
        )

        pending_status_id = get_lookup_id(cursor, "STATUS", "Pending")

        new_id = insert_capture_title(
            cursor,
            {
                "type_of_doc": payload.type_of_doc,
                "uploaded_we_pe_no": payload.approved_uploaded_we_pe_no,
                "miso_we_pe": payload.miso_we_pe_no,
                "is_new_we_pe": is_new_we_pe_value,
                "superseded_doc_no": payload.superseded_we_pe_no,
                "we_pe_title": payload.we_pe_title,
                "effect_from": payload.effective_from,
                "effect_to": payload.effective_to,
                "security_classification": security_classification_id,
                "arm_service_id": arm_service_id,
                "sponsor_dte_id": sponsor_dte_id,
                "status": pending_status_id,
                "created_by": "admin",
                "remarks": payload.remarks,
            },
        )

        # Supersede Rule: Do NOT copy authorization data at creation time.
        # Data is copied only when the superseding document is approved.

        connection.commit()
        return new_id

    except ValueError:
        connection.rollback()
        raise
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()


def update_capture_title_record(record_id: int, payload: CaptureTitleUpdate):
    # Backend is the final authority here too - required fields, the
    # Approved-is-read-only rule, and the "at least one non-Remarks field
    # must change" rule are all re-checked server-side so a direct API call
    # can't bypass what the UI already prevents.
    _validate_required_capture_fields(payload)

    connection = get_connection()
    try:
        cursor = connection.cursor()

        existing = get_capture_title_by_id(cursor, record_id)
        if existing is None:
            raise ValueError(f"Record {record_id} not found")

        current_status = (existing.get("status") or "").strip().lower()
        if current_status == "approved":
            raise ValueError("Approved records are read-only and cannot be updated.")

        # Same-MISO duplicate validation has been intentionally removed from
        # the active Update flow as well - no comparison against other
        # records' MISO WE/PE No. is performed here.

        non_remarks_changed, remarks_changed = _has_business_change(existing, payload)
        if not non_remarks_changed and not remarks_changed:
            raise ValueError(
                "No changes detected. Update is allowed only when at least one field (other than Remarks) is changed."
            )
        if not non_remarks_changed and remarks_changed:
            raise ValueError(
                "Only the Remarks field was modified. At least one field other than Remarks must be changed to update the record."
            )

        is_new_we_pe_value = 1 if payload.is_new_we_pe == "Yes" else 0

        security_classification_id, arm_service_id, sponsor_dte_id = _resolve_common_ids(
            payload.security_classification, payload.arm_service, payload.sponsor_directorate, cursor
        )

        pending_status_id = get_lookup_id(cursor, "STATUS", "Pending")

        update_capture_title(
            cursor,
            record_id,
            {
                "type_of_doc": payload.type_of_doc,
                "uploaded_we_pe_no": payload.approved_uploaded_we_pe_no,
                "miso_we_pe": payload.miso_we_pe_no,
                "is_new_we_pe": is_new_we_pe_value,
                "superseded_doc_no": payload.superseded_we_pe_no,
                "we_pe_title": payload.we_pe_title,
                "effect_from": payload.effective_from,
                "effect_to": payload.effective_to,
                "security_classification": security_classification_id,
                "arm_service_id": arm_service_id,
                "sponsor_dte_id": sponsor_dte_id,
                "remarks": payload.remarks,
                "status": pending_status_id,
                "updated_by": "admin",
            },
        )

        connection.commit()
    except ValueError:
        connection.rollback()
        raise
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()


def get_capture_title_record(record_id: int):
    connection = get_connection()
    try:
        cursor = connection.cursor()
        result = get_capture_title_by_id(cursor, record_id)
        cursor.close()
        if result is not None:
            # Stored IDs -> readable labels for the frontend form/table.
            result["arm_service"] = ARM_SERVICE_LABEL_MAP.get(result.pop("arm_service_id", None), "")
            result["sponsor_directorate"] = SPONSOR_DTE_LABEL_MAP.get(result.pop("sponsor_dte_id", None), "")
        return result
    finally:
        connection.close()


def search_uploaded_we_pe(query: str):
    connection = get_connection()
    try:
        cursor = connection.cursor()
        results = search_uploaded_we_pe_no(cursor, query)
        cursor.close()
        for row in results:
            row["arm_service"] = ARM_SERVICE_LABEL_MAP.get(row.pop("arm_service_id", None), "")
            row["sponsor_directorate"] = SPONSOR_DTE_LABEL_MAP.get(row.pop("sponsor_dte_id", None), "")
        return results
    finally:
        connection.close()


def search_uploaded_we_pe_any_status(query: str):
    connection = get_connection()
    try:
        cursor = connection.cursor()
        results = search_uploaded_we_pe_no_any_status(cursor, query)
        cursor.close()
        for row in results:
            row["arm_service"] = ARM_SERVICE_LABEL_MAP.get(row.pop("arm_service_id", None), "")
            row["sponsor_directorate"] = SPONSOR_DTE_LABEL_MAP.get(row.pop("sponsor_dte_id", None), "")
        return results
    finally:
        connection.close()


def search_miso_we_pe_service(query: str):
    connection = get_connection()
    try:
        cursor = connection.cursor()
        results = search_miso_we_pe(cursor, query)
        cursor.close()
        return results
    finally:
        connection.close()


def search_miso_we_pe_detailed(query: str, type_of_doc: str = None):
    connection = get_connection()
    try:
        cursor = connection.cursor()
        results = search_miso_we_pe_with_title(cursor, query, type_of_doc=type_of_doc)
        cursor.close()
        return results
    finally:
        connection.close()



def search_we_pe_title_service(query: str):
    connection = get_connection()
    try:
        cursor = connection.cursor()
        results = search_we_pe_title(cursor, query)
        cursor.close()
        return results
    finally:
        connection.close()


def search_we_pe_title_detailed_service(query: str):
    connection = get_connection()
    try:
        cursor = connection.cursor()
        results = search_we_pe_title_with_miso(cursor, query)
        cursor.close()
        return results
    finally:
        connection.close()


def list_capture_titles(
    type_of_doc=None,
    miso_we_pe_no=None,
    we_pe_title=None,
    uploaded_we_pe_no=None,
    status_label=None,
    security_classification=None,
    arm_service=None,
    sponsor_directorate=None,
    is_new_we_pe=None,
    superseded_we_pe_no=None,
    effective_from=None,
    effective_to=None,
    remarks=None,
):
    connection = get_connection()
    try:
        cursor = connection.cursor()

        # Filter labels ("Army") -> stored IDs (1), since the DB only has
        # arm_service_id/sponsor_dte_id, not the label text. Same
        # uppercase-normalization as _resolve_common_ids, since this filter
        # value also comes from the same uppercased dropdown.
        arm_service_id = ARM_SERVICE_ID_MAP.get(str(arm_service).strip().upper()) if arm_service else None
        sponsor_dte_id = SPONSOR_DTE_ID_MAP.get(str(sponsor_directorate).strip().upper()) if sponsor_directorate else None

        results = search_capture_titles(
            cursor,
            type_of_doc,
            miso_we_pe_no,
            we_pe_title,
            uploaded_we_pe_no,
            status_label,
            security_classification,
            arm_service_id,
            sponsor_dte_id,
            is_new_we_pe,
            superseded_we_pe_no,
            effective_from,
            effective_to,
            remarks,
        )
        cursor.close()

        for row in results:
            row["arm_service"] = ARM_SERVICE_LABEL_MAP.get(row.pop("arm_service_id", None), "NA")
            row["sponsor_directorate"] = SPONSOR_DTE_LABEL_MAP.get(row.pop("sponsor_dte_id", None), "NA")

        return results
    finally:
        connection.close()


def approve_capture_title(record_id: int, copy_data: bool = False, modules: list = None):
    """
    Approves a Pending Capture Title record.

    - Normal MISO (no superseded_we_pe_no): Pending -> Approved. Nothing else.
    - Superseded MISO (superseded_we_pe_no set): Pending -> Approved, and:
        - if copy_data is True, copies ONLY the modules named in `modules`
          (a subset of COPY_MODULE_FUNCS' keys) from the superseded record's
          authorization data into this new record - never "all modules"
          automatically.
        - the old superseded record is marked Superseded regardless of the
          copy_data decision, but only after this record's own approval has
          been applied, and only within this same transaction (a failure at
          any point rolls back the approval, the copy, and the supersede
          marking together, so no partial state is left behind).
    """
    modules = modules or []
    invalid_modules = [m for m in modules if m not in COPY_MODULE_FUNCS]
    if invalid_modules:
        raise ValueError(f"Invalid module(s) for data copy: {', '.join(invalid_modules)}")

    connection = get_connection()
    try:
        cursor = connection.cursor()

        existing = get_capture_title_by_id(cursor, record_id)
        if existing is None:
            raise ValueError(f"Record {record_id} not found")

        current_status = (existing.get("status") or "").strip().lower()
        if current_status != "pending":
            raise ValueError("Only Pending records can be approved.")

        approved_id = get_lookup_id(cursor, "STATUS", "Approved")
        superseded_id = get_lookup_id(cursor, "STATUS", "Superseded")

        update_capture_title_status(cursor, record_id, approved_id)

        superseded_doc_no = existing.get("superseded_we_pe_no")
        is_supersede = bool(superseded_doc_no and str(superseded_doc_no).strip())

        if is_supersede:
            old_doc_no = str(superseded_doc_no).strip()

            if copy_data and modules:
                old_we_pe_id = resolve_capture_title_id_by_miso(cursor, old_doc_no)
                if old_we_pe_id is not None:
                    for module_key in modules:
                        copy_fn = COPY_MODULE_FUNCS[module_key]
                        copy_fn(cursor, old_we_pe_id, record_id)

            # The old MISO becomes Superseded/inactive once the new MISO is
            # approved, independent of whether any data was copied.
            mark_miso_we_pe_superseded(cursor, old_doc_no, superseded_id)

        connection.commit()
    except ValueError:
        connection.rollback()
        raise
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()


def reject_capture_title(record_id: int, reject_type: str = None, reject_reason: str = None):
    connection = get_connection()
    try:
        cursor = connection.cursor()

        existing = get_capture_title_by_id(cursor, record_id)
        if existing is None:
            raise ValueError(f"Record {record_id} not found")

        current_status = (existing.get("status") or "").strip().lower()
        if current_status != "pending":
            raise ValueError("Only Pending records can be rejected.")

        rejected_id = get_lookup_id(cursor, "STATUS", "Rejected")
        update_capture_title_status(cursor, record_id, rejected_id, reject_type, reject_reason)
        connection.commit()
    except ValueError:
        connection.rollback()
        raise
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()


def delete_capture_title_record(record_id: int):
    connection = get_connection()
    try:
        cursor = connection.cursor()

        existing = get_capture_title_by_id(cursor, record_id)
        if existing is None:
            raise ValueError(f"Record {record_id} not found")

        current_status = (existing.get("status") or "").strip().lower()
        if current_status == "approved":
            raise ValueError("Approved records cannot be deleted.")

        delete_capture_title(cursor, record_id)
        connection.commit()
    except ValueError:
        connection.rollback()
        raise
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()