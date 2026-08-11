import logging

from database.connection import get_connection
from repositories.capture_title_repository import get_lookup_id
from repositories.link_delink_repository import (
    insert_link,
    get_link_by_id,
    search_links,
    update_link,
    update_status,
    delink,
    delete_link,
    deactivate_active_links_for_sus,
    # detail functions
    check_footnote_exists,
    check_modification_exists,
    check_inlieu_exists,
    get_footnote_status,
    get_modification_status,
    get_inlieu_status,
    check_detail_duplicate,
    insert_detail,
    get_details_by_link_delink_id,
    get_detail_row,
    delete_detail_row,
)
from schemas.link_delink_schema import LinkDelinkCreate, LinkDelinkDetailCreate

logger = logging.getLogger(__name__)


def create_link(payload: LinkDelinkCreate) -> int:
    connection = get_connection()
    try:
        cursor = connection.cursor()

        pending_status_id = get_lookup_id(cursor, "STATUS", "Pending")
        if pending_status_id is None:
            raise ValueError("STATUS lookup value 'Pending' not found in cue_tms_lookup")

        # Deactivate any previous active link for this SUS No so a new link can be created without UX_LINK_ACTIVE_UNIT collision
        deactivate_active_links_for_sus(cursor, payload.sus_no, "admin")


        try:
            new_id = insert_link(
                cursor,
                {
                    "sus_no": payload.sus_no,
                    "type_of_doc": payload.type_of_doc,
                    "miso_wepe_no": payload.miso_we_pe_no,
                    "remarks": payload.remarks,
                    "status": pending_status_id,
                    "created_by": "admin",
                },
            )
        except Exception as exc:
            ora = _ora_error_code(exc)
            if ora == "ORA-00001":
                raise ValueError(
                    f"A Link/Delink record for SUS No '{payload.sus_no}' already exists "
                    "and is currently active. Please de-link the existing record first, "
                    "or search for it using the Search tab."
                ) from exc
            logger.exception("Error inserting link-delink parent for SUS No '%s'", payload.sus_no)
            raise ValueError("Unable to create Link/Delink record. Please try again.") from exc

        connection.commit()
        return new_id
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()


def get_link_record(record_id: int):
    connection = get_connection()
    try:
        cursor = connection.cursor()
        record = get_link_by_id(cursor, record_id)
        cursor.close()
        return record
    finally:
        connection.close()


def update_link_record(record_id: int, payload: LinkDelinkCreate):
    connection = get_connection()
    try:
        cursor = connection.cursor()
        rows_affected = update_link(
            cursor,
            record_id,
            {
                "sus_no": payload.sus_no,
                "type_of_doc": payload.type_of_doc,
                "miso_wepe_no": payload.miso_we_pe_no,
                "remarks": payload.remarks,
            },
        )
        if rows_affected == 0:
            raise ValueError(f"No Link record found with id {record_id}")
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()


def list_links(sus_no=None, type_of_doc=None, miso_we_pe_no=None, status_label=None):
    connection = get_connection()
    try:
        cursor = connection.cursor()
        results = search_links(cursor, sus_no, type_of_doc, miso_we_pe_no, status_label)
        cursor.close()
        return results
    finally:
        connection.close()


def approve_link(record_id: int):
    connection = get_connection()
    try:
        cursor = connection.cursor()
        approved_id = get_lookup_id(cursor, "STATUS", "Approved")
        if approved_id is None:
            raise ValueError("STATUS lookup value 'Approved' not found in cue_tms_lookup")
        rows_affected = update_status(cursor, record_id, approved_id)
        if rows_affected == 0:
            raise ValueError(f"No Link record found with id {record_id}")
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()


def reject_link(record_id: int):
    connection = get_connection()
    try:
        cursor = connection.cursor()
        rejected_id = get_lookup_id(cursor, "STATUS", "Rejected")
        if rejected_id is None:
            raise ValueError("STATUS lookup value 'Rejected' not found in cue_tms_lookup")
        rows_affected = update_status(cursor, record_id, rejected_id)
        if rows_affected == 0:
            raise ValueError(f"No Link record found with id {record_id}")
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()


def delink_record(record_id: int):
    """
    De-links an existing link record by setting status to Pending and stamping delink_at/delink_by.
    """
    connection = get_connection()
    try:
        cursor = connection.cursor()

        record = get_link_by_id(cursor, record_id)
        if record is None:
            raise ValueError(f"No Link record found with id {record_id}")

        pending_status_id = get_lookup_id(cursor, "STATUS", "Pending")
        if pending_status_id is None:
            raise ValueError("STATUS lookup value 'Pending' not found in cue_tms_lookup")

        rows_affected = delink(cursor, record_id, pending_status_id, "admin")
        if rows_affected == 0:
            raise ValueError(f"No Link record found with id {record_id}")
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()



def delete_link_record(record_id: int):
    connection = get_connection()
    try:
        cursor = connection.cursor()
        delete_link(cursor, record_id)
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()


# ===========================================================================
# Detail-level service functions  (cue_tms_link_delink_detail)
# ===========================================================================

def _ora_error_code(exc: Exception) -> str | None:
    """
    Extracts an Oracle error code string such as 'ORA-00001' from an
    oracledb DatabaseError.  Returns None for non-Oracle exceptions.
    """
    msg = str(exc)
    for token in msg.split():
        if token.upper().startswith("ORA-"):
            return token.upper().rstrip(":")
    return None


def add_link_delink_details(link_delink_id: int, payload: LinkDelinkDetailCreate) -> dict:
    """
    Atomically associates Footnote / Modification / In-Lieu records with
    an existing Link/Delink parent.

    Validation order (fail-fast, no DB touched until all checks pass):
      1. Parent exists
      2. At least one ID supplied
      3. No intra-request duplicates
      4. Each referenced ID exists in its source table
      5. Each referenced record is Approved
      6. No record is already linked under this parent (app-level pre-check)
      7. Atomic INSERT of all detail rows – rollback on any failure
    """
    connection = get_connection()
    try:
        cursor = connection.cursor()

        # ------------------------------------------------------------------ 1
        parent = get_link_by_id(cursor, link_delink_id)
        if parent is None:
            raise ValueError(f"Link/Delink record {link_delink_id} not found.")

        # ------------------------------------------------------------------ 2
        if not payload.footnote_ids and not payload.modification_ids and not payload.inlieu_ids:
            raise ValueError(
                "At least one Footnote, Modification, or In-Lieu record must be selected."
            )

        # ------------------------------------------------------------------ 3  intra-request duplicates
        for fid in payload.footnote_ids:
            if payload.footnote_ids.count(fid) > 1:
                raise ValueError(f"Duplicate footnote selected in this request: {fid}")
        for mid in payload.modification_ids:
            if payload.modification_ids.count(mid) > 1:
                raise ValueError(f"Duplicate modification selected in this request: {mid}")
        for iid in payload.inlieu_ids:
            if payload.inlieu_ids.count(iid) > 1:
                raise ValueError(f"Duplicate in-lieu selected in this request: {iid}")

        # ------------------------------------------------------------------ 4 & 5  existence + approval
        for fid in payload.footnote_ids:
            if not check_footnote_exists(cursor, fid):
                raise ValueError(f"Footnote {fid} not found.")
            status = get_footnote_status(cursor, fid)
            if (status or "").strip().lower() != "approved":
                raise ValueError(
                    f"Footnote {fid} is not approved for linking "
                    f"(current status: {status or 'NA'})."
                )

        for mid in payload.modification_ids:
            if not check_modification_exists(cursor, mid):
                raise ValueError(f"Modification {mid} not found.")
            status = get_modification_status(cursor, mid)
            if (status or "").strip().lower() != "approved":
                raise ValueError(
                    f"Modification {mid} is not approved for linking "
                    f"(current status: {status or 'NA'})."
                )

        for iid in payload.inlieu_ids:
            if not check_inlieu_exists(cursor, iid):
                raise ValueError(f"In-Lieu record {iid} not found.")
            status = get_inlieu_status(cursor, iid)
            if (status or "").strip().lower() != "approved":
                raise ValueError(
                    f"In-Lieu record {iid} is not approved for linking "
                    f"(current status: {status or 'NA'})."
                )

        # ------------------------------------------------------------------ 6  DB duplicate pre-check
        for fid in payload.footnote_ids:
            if check_detail_duplicate(cursor, link_delink_id, footnote_id=fid):
                raise ValueError(
                    f"Footnote {fid} is already linked with this Link/Delink."
                )
        for mid in payload.modification_ids:
            if check_detail_duplicate(cursor, link_delink_id, modification_id=mid):
                raise ValueError(
                    f"Modification {mid} is already linked with this Link/Delink."
                )
        for iid in payload.inlieu_ids:
            if check_detail_duplicate(cursor, link_delink_id, inlieu_id=iid):
                raise ValueError(
                    f"In-Lieu record {iid} is already linked with this Link/Delink."
                )

        # ------------------------------------------------------------------ 7  atomic inserts
        inserted_ids = []

        for fid in payload.footnote_ids:
            try:
                row_id = insert_detail(cursor, link_delink_id, "admin", footnote_id=fid)
                inserted_ids.append({"type": "footnote", "id": fid, "detail_id": row_id})
            except Exception as exc:
                ora = _ora_error_code(exc)
                if ora == "ORA-00001":
                    raise ValueError(
                        f"Footnote {fid} is already linked with this Link/Delink."
                    ) from exc
                if ora == "ORA-02291":
                    raise ValueError(f"Footnote {fid} not found.") from exc
                logger.exception("Error inserting footnote detail %s", fid)
                raise ValueError(
                    "Unable to create Link/Delink detail. Please try again."
                ) from exc

        for mid in payload.modification_ids:
            try:
                row_id = insert_detail(cursor, link_delink_id, "admin", modification_id=mid)
                inserted_ids.append({"type": "modification", "id": mid, "detail_id": row_id})
            except Exception as exc:
                ora = _ora_error_code(exc)
                if ora == "ORA-00001":
                    raise ValueError(
                        f"Modification {mid} is already linked with this Link/Delink."
                    ) from exc
                if ora == "ORA-02291":
                    raise ValueError(f"Modification {mid} not found.") from exc
                logger.exception("Error inserting modification detail %s", mid)
                raise ValueError(
                    "Unable to create Link/Delink detail. Please try again."
                ) from exc

        for iid in payload.inlieu_ids:
            try:
                row_id = insert_detail(cursor, link_delink_id, "admin", inlieu_id=iid)
                inserted_ids.append({"type": "inlieu", "id": iid, "detail_id": row_id})
            except Exception as exc:
                ora = _ora_error_code(exc)
                if ora == "ORA-00001":
                    raise ValueError(
                        f"In-Lieu record {iid} is already linked with this Link/Delink."
                    ) from exc
                if ora == "ORA-02291":
                    raise ValueError(f"In-Lieu record {iid} not found.") from exc
                logger.exception("Error inserting in-lieu detail %s", iid)
                raise ValueError(
                    "Unable to create Link/Delink detail. Please try again."
                ) from exc

        connection.commit()

        return {
            "link_delink_id": link_delink_id,
            "inserted": inserted_ids,
            "count": len(inserted_ids),
        }

    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()


def get_link_delink_details(link_delink_id: int) -> dict:
    """
    Returns all detail records for the given parent, grouped into
    footnotes / modifications / inlieu lists.
    """
    connection = get_connection()
    try:
        cursor = connection.cursor()

        # Confirm parent exists first so callers get a clear 404-able error
        parent = get_link_by_id(cursor, link_delink_id)
        if parent is None:
            raise ValueError(f"Link/Delink record {link_delink_id} not found.")

        result = get_details_by_link_delink_id(cursor, link_delink_id)
        cursor.close()
        return result
    finally:
        connection.close()


def remove_link_delink_detail(link_delink_id: int, detail_id: int) -> None:
    """
    Removes a single detail row after verifying it belongs to the
    specified parent.  Physical delete is correct here: the parent header
    already tracks delink history via delink_at/delink_by columns.
    """
    connection = get_connection()
    try:
        cursor = connection.cursor()

        row = get_detail_row(cursor, detail_id, link_delink_id)
        if row is None:
            raise ValueError(
                f"Detail record {detail_id} not found under "
                f"Link/Delink {link_delink_id}."
            )

        deleted = delete_detail_row(cursor, detail_id)
        if deleted == 0:
            raise ValueError(
                f"Detail record {detail_id} could not be removed."
            )

        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()
