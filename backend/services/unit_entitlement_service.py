"""
unit_entitlement_service.py

Service layer for View Unit Entitlement.
Calculates dynamic entitlement for a given SUS No + Type of Document + MISO WE/PE No composite key.
Enforces:
1. Composite document validation (Type of Document + MISO WE/PE No must exist in Capture table).
2. Link & approval status check (Only active Approved links and Approved records are included).
3. MCT-level entitlement calculation formula:
   SUMMARY = Base + Increases - Decreases + Mod_Increases - Mod_Decreases + InLieu_IncDec - Reduced_Amount
"""

import logging
from database.connection import get_connection
from repositories.unit_entitlement_repository import (
    validate_captured_document,
    get_active_approved_links,
    get_linked_standard_auth_records,
    get_linked_modification_records,
    get_linked_footnote_records,
    get_linked_inlieu_records,
)

logger = logging.getLogger(__name__)


def calculate_summary_rows(standard_auth_rows, mod_rows, footnote_rows, inlieu_rows):
    """
    Calculates MCT-level summary entitlement rows from linked Approved records.
    """
    mct_map = {}

    # 1. Base / Standard Authorization
    for sa in standard_auth_rows:
        key = sa.get("veh_nomenclature") or sa.get("mct_no") or "NA"
        if key not in mct_map:
            mct_map[key] = {
                "mct_no": sa.get("mct_no") or "NA",
                "nomenclature": sa.get("veh_nomenclature") or "NA",
                "base_authorisation": 0,
                "modification_inc_dec": 0,
                "general_notes_inc_dec": 0,
                "in_lieu_inc_dec": 0,
                "reduced_amount": 0,
            }
        mct_map[key]["base_authorisation"] += int(sa.get("authorisation") or 0)

    # 2. Modifications
    for m in mod_rows:
        key = m.get("veh_nomenclature") or m.get("mct_no") or "NA"
        if key not in mct_map:
            mct_map[key] = {
                "mct_no": m.get("mct_no") or "NA",
                "nomenclature": m.get("veh_nomenclature") or "NA",
                "base_authorisation": 0,
                "modification_inc_dec": 0,
                "general_notes_inc_dec": 0,
                "in_lieu_inc_dec": 0,
                "reduced_amount": 0,
            }
        amt = int(m.get("mod_auth_amount") or 0)
        op = (m.get("mod_auth_operation_type") or "").upper()
        val = amt if op == "INC" else -amt if op == "DEC" else amt
        mct_map[key]["modification_inc_dec"] += val

    # 3. Footnotes (Inc / Dec)
    for f in footnote_rows:
        key = f.get("veh_nomenclature") or f.get("mct_no") or "NA"
        if key not in mct_map:
            mct_map[key] = {
                "mct_no": f.get("mct_no") or "NA",
                "nomenclature": f.get("veh_nomenclature") or "NA",
                "base_authorisation": 0,
                "modification_inc_dec": 0,
                "general_notes_inc_dec": 0,
                "in_lieu_inc_dec": 0,
                "reduced_amount": 0,
            }
        amt = int(f.get("notes_auth_value") or 0)
        op = (f.get("notes_auth_type") or "").upper()
        val = amt if op == "INC" else -amt if op == "DEC" else amt
        mct_map[key]["general_notes_inc_dec"] += val

    # 4. In-Lieu Notes
    for il in inlieu_rows:
        std_key = il.get("std_veh_nomenclature") or il.get("std_mct_no") or "NA"
        inlieu_key = il.get("inlieu_veh_nomenclature") or il.get("inlieu_mct_no") or "NA"
        val = int(il.get("inlieu_auth_value") or 0)

        if std_key in mct_map:
            mct_map[std_key]["reduced_amount"] += val

        if inlieu_key not in mct_map:
            mct_map[inlieu_key] = {
                "mct_no": il.get("inlieu_mct_no") or "NA",
                "nomenclature": il.get("inlieu_veh_nomenclature") or "NA",
                "base_authorisation": 0,
                "modification_inc_dec": 0,
                "general_notes_inc_dec": 0,
                "in_lieu_inc_dec": 0,
                "reduced_amount": 0,
            }
        mct_map[inlieu_key]["in_lieu_inc_dec"] += val

    summary_list = []
    for idx, (key, item) in enumerate(mct_map.items(), 1):
        total = (
            item["base_authorisation"]
            + item["modification_inc_dec"]
            + item["general_notes_inc_dec"]
            + item["in_lieu_inc_dec"]
            - item["reduced_amount"]
        )
        summary_list.append({
            "serNo": idx,
            "mctNo": item["mct_no"],
            "nomenclature": item["nomenclature"],
            "baseAuthorisation": item["base_authorisation"],
            "modificationIncDec": item["modification_inc_dec"],
            "generalNotesIncDec": item["general_notes_inc_dec"],
            "inLieuIncDec": item["in_lieu_inc_dec"],
            "reducedAmount": item["reduced_amount"],
            "total": total,
        })

    return summary_list


def calculate_unit_entitlement(sus_no: str, type_of_doc: str, miso_we_pe_no: str) -> dict:
    """
    Main service method to validate context, fetch linked Approved records, and compute entitlement.
    """
    connection = get_connection()
    try:
        cursor = connection.cursor()

        # Step 1: Validate Composite Document Key (Type of Document + MISO WE/PE No)
        capture_doc = validate_captured_document(cursor, type_of_doc, miso_we_pe_no)
        if capture_doc is None:
            raise ValueError(
                f"No captured document exists for Type of Document '{type_of_doc}' and MISO WE/PE No '{miso_we_pe_no}'."
            )

        miso_we_pe_id = capture_doc["id"]

        # Step 2: Check Active Approved Links for SUS No + Type of Document + MISO WE/PE No
        links = get_active_approved_links(cursor, sus_no, type_of_doc, miso_we_pe_no)
        if not links:
            raise ValueError(
                f"No active Approved link exists for SUS No '{sus_no}' under Type of Document '{type_of_doc}' and MISO WE/PE No '{miso_we_pe_no}'."
            )

        link_ids = [l["id"] for l in links]

        # Step 3: Fetch Linked Approved Records
        standard_auth_rows = get_linked_standard_auth_records(cursor, miso_we_pe_id)
        mod_rows = get_linked_modification_records(cursor, link_ids, miso_we_pe_id)
        footnote_rows = get_linked_footnote_records(cursor, link_ids, miso_we_pe_id)
        inlieu_rows = get_linked_inlieu_records(cursor, link_ids, miso_we_pe_id)

        cursor.close()

        # Step 4: Calculate Summary Entitlement
        summary_rows = calculate_summary_rows(standard_auth_rows, mod_rows, footnote_rows, inlieu_rows)

        return {
            "sus_no": sus_no,
            "type_of_doc": type_of_doc,
            "miso_we_pe_no": miso_we_pe_no,
            "we_pe_title": capture_doc["we_pe_title"],
            "summary": summary_rows,
            "standard_auth": standard_auth_rows,
            "modifications": mod_rows,
            "footnotes": footnote_rows,
            "inlieu": inlieu_rows,
        }

    finally:
        connection.close()
