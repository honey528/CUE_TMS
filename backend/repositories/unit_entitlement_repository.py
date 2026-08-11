"""
unit_entitlement_repository.py

Repository for fetching entitlement records for a unit, document type, and MISO WE/PE context.
Only fetches records that are active, linked, and in Approved status.
"""

from database.connection import get_connection


def validate_captured_document(cursor, type_of_doc: str, miso_we_pe_no: str) -> dict | None:
    """
    Validates that a captured document exists for the composite key (type_of_doc, miso_we_pe_no).
    """
    cursor.execute(
        """
        SELECT id, type_of_doc, miso_we_pe, we_pe_title, status
        FROM cue_tms_capture_title_wepe
        WHERE UPPER(type_of_doc) = UPPER(:td)
          AND UPPER(TRIM(miso_we_pe)) = UPPER(TRIM(:miso))
        FETCH FIRST 1 ROWS ONLY
        """,
        td=type_of_doc,
        miso=miso_we_pe_no,
    )
    row = cursor.fetchone()
    if row:
        return {
            "id": row[0],
            "type_of_doc": row[1],
            "miso_we_pe": row[2],
            "we_pe_title": row[3],
            "status": row[4],
        }
    return None


def get_active_approved_links(cursor, sus_no: str, type_of_doc: str, miso_we_pe_no: str) -> list[dict]:
    """
    Returns active link records for the specified unit and composite document key (delink_at IS NULL and status != 'Rejected').
    """
    cursor.execute(
        """
        SELECT l.id, l.sus_no, l.type_of_doc, l.miso_wepe_no, st.unique_code AS status
        FROM cue_tms_link_delink l
        LEFT JOIN cue_tms_lookup st ON l.status = st.id AND st.domainid = 'STATUS'
        WHERE UPPER(TRIM(l.sus_no)) = UPPER(TRIM(:sus_no))
          AND UPPER(TRIM(l.miso_wepe_no)) = UPPER(TRIM(:miso_we_pe_no))
          AND l.delink_at IS NULL
          AND (st.unique_code IS NULL OR UPPER(st.unique_code) != 'REJECTED')
        """,
        sus_no=sus_no,
        miso_we_pe_no=miso_we_pe_no,
    )
    columns = [col[0].lower() for col in cursor.description]
    return [dict(zip(columns, r)) for r in cursor.fetchall()]


def get_linked_standard_auth_records(cursor, miso_we_pe_id: int) -> list[dict]:
    """
    Returns standard authorisation records for the captured document ID.
    """
    cursor.execute(
        """
        SELECT sat.id,
               sat.type_of_doc,
               sat.miso_we_pe_id,
               sat.mct_id,
               COALESCE(m.mct_no, sat.mct_id) AS mct_no,
               COALESCE(sat.veh_nomenclature, m.veh_nomenclature) AS veh_nomenclature,
               sat.authorisation,
               st.unique_code AS status
        FROM cue_tms_standard_auth_transport sat
        LEFT JOIN cue_tms_mct_main_master m ON (sat.mct_id = m.id OR UPPER(TRIM(sat.mct_id)) = UPPER(TRIM(m.mct_no)))
        LEFT JOIN cue_tms_lookup st ON sat.status = st.id AND st.domainid = 'STATUS'
        WHERE sat.miso_we_pe_id = :miso_we_pe_id
          AND (st.unique_code IS NULL OR UPPER(st.unique_code) != 'REJECTED')
        ORDER BY sat.id
        """,
        miso_we_pe_id=miso_we_pe_id,
    )
    columns = [col[0].lower() for col in cursor.description]
    return [dict(zip(columns, r)) for r in cursor.fetchall()]


def get_linked_modification_records(cursor, link_ids: list[int], miso_we_pe_id: int) -> list[dict]:
    """
    Returns modification records linked to the specified link header IDs.
    """
    if not link_ids:
        return []

    bind_placeholders = ", ".join(f":id_{i}" for i in range(len(link_ids)))
    query = f"""
        SELECT d.id AS detail_id,
               m.id AS modification_id,
               m.modification,
               m.mod_scenario,
               m.mod_scenario_value,
               m.mod_auth_operation_type,
               m.mod_auth_amount,
               COALESCE(mm.mct_no, m.mct_id) AS mct_no,
               mm.veh_nomenclature AS veh_nomenclature,
               NVL(sat.authorisation, 0) AS base_authorisation,
               st.unique_code AS status
        FROM cue_tms_link_delink_detail d
        JOIN cue_tms_modification m ON d.modification_id = m.id
        LEFT JOIN cue_tms_mct_main_master mm ON (m.mct_id = mm.id OR UPPER(TRIM(m.mct_id)) = UPPER(TRIM(mm.mct_no)))
        LEFT JOIN cue_tms_standard_auth_transport sat ON sat.miso_we_pe_id = m.miso_we_pe_id
             AND (sat.mct_id = m.mct_id OR UPPER(TRIM(sat.mct_id)) = UPPER(TRIM(m.mct_id)) OR sat.mct_id = mm.id OR UPPER(TRIM(sat.mct_id)) = UPPER(TRIM(mm.mct_no)))
        LEFT JOIN cue_tms_lookup st ON m.status = st.id AND st.domainid = 'STATUS'
        WHERE d.link_delink_id IN ({bind_placeholders})
          AND m.miso_we_pe_id = :miso_we_pe_id
          AND (st.unique_code IS NULL OR UPPER(st.unique_code) != 'REJECTED')
        ORDER BY d.id
    """
    params = {f"id_{i}": lid for i, lid in enumerate(link_ids)}
    params["miso_we_pe_id"] = miso_we_pe_id
    cursor.execute(query, params)
    columns = [col[0].lower() for col in cursor.description]
    return [dict(zip(columns, r)) for r in cursor.fetchall()]


def get_linked_footnote_records(cursor, link_ids: list[int], miso_we_pe_id: int) -> list[dict]:
    """
    Returns general notes (inc/dec) records linked to the specified link header IDs.
    """
    if not link_ids:
        return []

    bind_placeholders = ", ".join(f":id_{i}" for i in range(len(link_ids)))
    query = f"""
        SELECT d.id AS detail_id,
               f.id AS footnote_id,
               f.notes_scenario,
               f.notes_scenario_value,
               f.notes_auth_type,
               f.notes_auth_value,
               f.gen_notes_cond,
               COALESCE(m.mct_no, f.mct_id) AS mct_no,
               m.veh_nomenclature AS veh_nomenclature,
               NVL(sat.authorisation, 0) AS base_authorisation,
               st.unique_code AS status
        FROM cue_tms_link_delink_detail d
        JOIN cue_tms_footnotes f ON d.footnote_id = f.id
        LEFT JOIN cue_tms_mct_main_master m ON (f.mct_id = m.id OR UPPER(TRIM(f.mct_id)) = UPPER(TRIM(m.mct_no)))
        LEFT JOIN cue_tms_standard_auth_transport sat ON sat.miso_we_pe_id = f.miso_we_pe_id
             AND (sat.mct_id = f.mct_id OR UPPER(TRIM(sat.mct_id)) = UPPER(TRIM(f.mct_id)) OR sat.mct_id = m.id OR UPPER(TRIM(sat.mct_id)) = UPPER(TRIM(m.mct_no)))
        LEFT JOIN cue_tms_lookup st ON f.status = st.id AND st.domainid = 'STATUS'
        WHERE d.link_delink_id IN ({bind_placeholders})
          AND f.miso_we_pe_id = :miso_we_pe_id
          AND (st.unique_code IS NULL OR UPPER(st.unique_code) != 'REJECTED')
        ORDER BY d.id
    """
    params = {f"id_{i}": lid for i, lid in enumerate(link_ids)}
    params["miso_we_pe_id"] = miso_we_pe_id
    cursor.execute(query, params)
    columns = [col[0].lower() for col in cursor.description]
    return [dict(zip(columns, r)) for r in cursor.fetchall()]


def get_linked_inlieu_records(cursor, link_ids: list[int], miso_we_pe_id: int) -> list[dict]:
    """
    Returns in-lieu records linked to the specified link header IDs.
    """
    if not link_ids:
        return []

    bind_placeholders = ", ".join(f":id_{i}" for i in range(len(link_ids)))
    query = f"""
        SELECT d.id AS detail_id,
               i.id AS inlieu_id,
               i.std_mct_id,
               i.inlieu_mct_id,
               i.inlieu_auth_value,
               i.condition,
               COALESCE(sm.mct_no, sat.mct_id, TO_CHAR(i.std_mct_id)) AS std_mct_no,
               COALESCE(sm.veh_nomenclature, sat.veh_nomenclature) AS std_veh_nomenclature,
               NVL(sat.authorisation, 0) AS base_authorisation,
               COALESCE(im.mct_no, TO_CHAR(i.inlieu_mct_id)) AS inlieu_mct_no,
               COALESCE(im.veh_nomenclature, 'In-Lieu Vehicle') AS inlieu_veh_nomenclature,
               st.unique_code AS status
        FROM cue_tms_link_delink_detail d
        JOIN cue_tms_inlieu i ON d.inlieu_id = i.id
        LEFT JOIN cue_tms_standard_auth_transport sat ON (
            TO_CHAR(sat.id) = TO_CHAR(i.std_mct_id)
            OR (sat.miso_we_pe_id = i.miso_we_pe_id AND (TO_CHAR(sat.mct_id) = TO_CHAR(i.std_mct_id) OR UPPER(TRIM(sat.veh_nomenclature)) = UPPER(TRIM(i.std_mct_id))))
        )
        LEFT JOIN cue_tms_mct_main_master sm ON (
            TO_CHAR(sm.id) = TO_CHAR(i.std_mct_id)
            OR UPPER(TRIM(sm.id)) = UPPER(TRIM(i.std_mct_id))
            OR UPPER(TRIM(sm.mct_no)) = UPPER(TRIM(i.std_mct_id))
            OR (sat.mct_id IS NOT NULL AND (sat.mct_id = sm.id OR UPPER(TRIM(sat.mct_id)) = UPPER(TRIM(sm.mct_no))))
        )
        LEFT JOIN cue_tms_mct_main_master im ON (
            TO_CHAR(im.id) = TO_CHAR(i.inlieu_mct_id)
            OR UPPER(TRIM(im.id)) = UPPER(TRIM(i.inlieu_mct_id))
            OR UPPER(TRIM(im.mct_no)) = UPPER(TRIM(i.inlieu_mct_id))
        )
        LEFT JOIN cue_tms_lookup st ON i.status = st.id AND st.domainid = 'STATUS'
        WHERE d.link_delink_id IN ({bind_placeholders})
          AND i.miso_we_pe_id = :miso_we_pe_id
          AND (st.unique_code IS NULL OR UPPER(st.unique_code) != 'REJECTED')
        ORDER BY d.id
    """
    params = {f"id_{i}": lid for i, lid in enumerate(link_ids)}
    params["miso_we_pe_id"] = miso_we_pe_id
    cursor.execute(query, params)
    columns = [col[0].lower() for col in cursor.description]
    return [dict(zip(columns, r)) for r in cursor.fetchall()]
