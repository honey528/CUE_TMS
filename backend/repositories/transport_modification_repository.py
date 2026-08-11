from repositories.capture_title_repository import _prepare_like_term
from repositories.inc_dec_notes_repository import (
    get_capture_title_id_by_miso,
    get_base_authorisation,
)

SCENARIO_MAP = {
    "LOC": "LOCATION",
    "LOCATION": "LOCATION",
    "CMD": "FORMATION",
    "FORMATION": "FORMATION",
    "UNIT": "UNIT",
    "OTH": "OTHER",
    "OTHER": "OTHER",
}


def check_modification_duplicate(
    cursor,
    miso_we_pe_no: str,
    mct_id: str = None,
    mct_no: str = None,
    veh_nomenclature: str = None,
    modification: str = None,
    mod_scenario: str = None,
    mod_scenario_value: str = None,
    exclude_id: int = None,
) -> bool:
    if not miso_we_pe_no:
        return False

    query = """
        SELECT m.id
        FROM cue_tms_modification m
        JOIN cue_tms_capture_title_wepe c ON m.miso_we_pe_id = c.id
        LEFT JOIN cue_tms_mct_main_master mct ON (TO_CHAR(mct.id) = m.mct_id OR UPPER(TRIM(mct.mct_no)) = UPPER(TRIM(m.mct_id)))
        WHERE UPPER(TRIM(c.miso_we_pe)) = UPPER(TRIM(:miso_we_pe_no))
    """
    params = {"miso_we_pe_no": str(miso_we_pe_no).strip()}

    conditions = []
    if mct_id:
        conditions.append("TO_CHAR(m.mct_id) = :mct_id")
        conditions.append("TO_CHAR(mct.id) = :mct_id")
        params["mct_id"] = str(mct_id)
    if mct_no:
        conditions.append("UPPER(TRIM(m.mct_id)) = UPPER(TRIM(:mct_no))")
        conditions.append("UPPER(TRIM(mct.mct_no)) = UPPER(TRIM(:mct_no))")
        params["mct_no"] = str(mct_no).strip()
    if veh_nomenclature:
        conditions.append("UPPER(TRIM(mct.veh_nomenclature)) = UPPER(TRIM(:veh_nomenclature))")
        params["veh_nomenclature"] = str(veh_nomenclature).strip()

    if conditions:
        query += " AND (" + " OR ".join(conditions) + ")"

    if modification:
        query += " AND UPPER(TRIM(m.modification)) = UPPER(TRIM(:modification))"
        params["modification"] = str(modification).strip()

    if mod_scenario:
        scen_norm = SCENARIO_MAP.get(str(mod_scenario).strip().upper(), str(mod_scenario).strip().upper())
        query += """ AND (
            UPPER(TRIM(m.mod_scenario)) = :mod_scenario
            OR (CASE UPPER(TRIM(m.mod_scenario))
                WHEN 'LOC' THEN 'LOCATION'
                WHEN 'CMD' THEN 'FORMATION'
                WHEN 'OTH' THEN 'OTHER'
                ELSE UPPER(TRIM(m.mod_scenario)) END) = :mod_scenario
        )"""
        params["mod_scenario"] = scen_norm

    if mod_scenario_value:
        query += " AND UPPER(TRIM(m.mod_scenario_value)) = UPPER(TRIM(:mod_scenario_value))"
        params["mod_scenario_value"] = str(mod_scenario_value).strip()

    if exclude_id is not None:
        query += " AND m.id != :exclude_id"
        params["exclude_id"] = exclude_id

    query += " FETCH FIRST 1 ROWS ONLY"
    cursor.execute(query, params)
    return cursor.fetchone() is not None


def insert_modification(cursor, data: dict) -> int:
    new_id_var = cursor.var(int)
    cursor.execute(
        """
        INSERT INTO cue_tms_modification (
            type_of_doc,
            miso_we_pe_id,
            modification,
            mod_scenario,
            mod_scenario_value,
            mct_id,
            mod_auth_operation_type,
            mod_auth_amount,
            remarks,
            status,
            created_by,
            last_updated_by
        ) VALUES (
            :type_of_doc,
            :miso_we_pe_id,
            :modification,
            :mod_scenario,
            :mod_scenario_value,
            :mct_id,
            :mod_auth_operation_type,
            :mod_auth_amount,
            :remarks,
            :status,
            :created_by,
            :created_by
        )
        RETURNING id INTO :new_id
        """,
        type_of_doc=data["type_of_doc"],
        miso_we_pe_id=data["miso_we_pe_id"],
        modification=data["modification"],
        mod_scenario=data["mod_scenario"],
        mod_scenario_value=data["mod_scenario_value"],
        mct_id=data.get("mct_id"),
        mod_auth_operation_type=data["mod_auth_operation_type"],
        mod_auth_amount=data["mod_auth_amount"],
        remarks=data.get("remarks"),
        status=data["status"],
        created_by=data.get("created_by", "admin"),
        new_id=new_id_var,
    )
    return new_id_var.getvalue()[0]


def get_modification_by_id(cursor, record_id: int):
    cursor.execute(
        """
        SELECT m.id,
               m.type_of_doc,
               c.miso_we_pe AS miso_we_pe_no,
               c.we_pe_title,
               m.modification,
               m.mod_scenario,
               m.mod_scenario_value,
               m.mct_id,
               COALESCE(mct.mct_no, m.mct_id) AS mct_no,
               COALESCE(
                   mct.veh_nomenclature,
                   (
                       SELECT sat.veh_nomenclature
                       FROM cue_tms_standard_auth_transport sat
                       JOIN cue_tms_capture_title_wepe c2 ON sat.miso_we_pe_id = c2.id
                       WHERE UPPER(TRIM(c2.miso_we_pe)) = UPPER(TRIM(c.miso_we_pe))
                       ORDER BY sat.id DESC
                       FETCH FIRST 1 ROWS ONLY
                   )
               ) AS veh_nomenclature,
               (
                   SELECT sat.authorisation
                   FROM cue_tms_standard_auth_transport sat
                   JOIN cue_tms_capture_title_wepe c2 ON sat.miso_we_pe_id = c2.id
                   LEFT JOIN cue_tms_mct_main_master mct2 ON (sat.mct_id = mct2.id OR UPPER(TRIM(sat.mct_id)) = UPPER(TRIM(mct2.mct_no)))
                   WHERE UPPER(TRIM(c2.miso_we_pe)) = UPPER(TRIM(c.miso_we_pe))
                     AND (
                         m.mct_id IS NULL
                         OR TO_CHAR(sat.mct_id) = m.mct_id
                         OR UPPER(TRIM(sat.mct_id)) = UPPER(TRIM(m.mct_id))
                         OR UPPER(TRIM(mct2.mct_no)) = UPPER(TRIM(m.mct_id))
                         OR UPPER(TRIM(sat.veh_nomenclature)) = UPPER(TRIM(mct.veh_nomenclature))
                     )
                   ORDER BY sat.id DESC
                   FETCH FIRST 1 ROWS ONLY
               ) AS base_authorisation,
               m.mod_auth_operation_type,
               m.mod_auth_amount,
               st.unique_code AS status,
               m.remarks,
               NULL AS reject_remarks,
               NULL AS letter_no,
               m.vetted_by,
               m.vetted_at
        FROM cue_tms_modification m
        LEFT JOIN cue_tms_capture_title_wepe c ON m.miso_we_pe_id = c.id
        LEFT JOIN cue_tms_mct_main_master mct ON (TO_CHAR(mct.id) = m.mct_id OR UPPER(TRIM(mct.mct_no)) = UPPER(TRIM(m.mct_id)))
        LEFT JOIN cue_tms_lookup st ON m.status = st.id AND st.domainid = 'STATUS'
        WHERE m.id = :record_id
        """,
        record_id=record_id,
    )
    columns = [col[0].lower() for col in cursor.description]
    row = cursor.fetchone()
    return dict(zip(columns, row)) if row else None


def update_modification(cursor, record_id: int, data: dict) -> int:
    cursor.execute(
        """
        UPDATE cue_tms_modification
        SET type_of_doc = :type_of_doc,
            miso_we_pe_id = :miso_we_pe_id,
            modification = :modification,
            mod_scenario = :mod_scenario,
            mod_scenario_value = :mod_scenario_value,
            mct_id = :mct_id,
            mod_auth_operation_type = :mod_auth_operation_type,
            mod_auth_amount = :mod_auth_amount,
            remarks = :remarks,
            status = :status,
            last_updated_at = CURRENT_TIMESTAMP,
            last_updated_by = :last_updated_by
        WHERE id = :record_id
        """,
        type_of_doc=data["type_of_doc"],
        miso_we_pe_id=data["miso_we_pe_id"],
        modification=data["modification"],
        mod_scenario=data["mod_scenario"],
        mod_scenario_value=data["mod_scenario_value"],
        mct_id=data.get("mct_id"),
        mod_auth_operation_type=data["mod_auth_operation_type"],
        mod_auth_amount=data["mod_auth_amount"],
        remarks=data.get("remarks"),
        status=data["status"],
        last_updated_by=data.get("last_updated_by", "admin"),
        record_id=record_id,
    )
    return cursor.rowcount


def search_modifications(cursor, type_of_doc=None, miso_we_pe_no=None, we_pe_title=None, veh_nomenclature=None, modification=None, status_label=None, miso_we_pe_id=None, mct_no=None):
    query = """
        SELECT m.id,
               m.type_of_doc,
               c.miso_we_pe AS miso_we_pe_no,
               c.we_pe_title,
               m.modification,
               m.mod_scenario,
               m.mod_scenario_value,
               m.mct_id,
               COALESCE(mct.mct_no, m.mct_id) AS mct_no,
               COALESCE(
                   mct.veh_nomenclature,
                   (
                       SELECT sat.veh_nomenclature
                       FROM cue_tms_standard_auth_transport sat
                       JOIN cue_tms_capture_title_wepe c2 ON sat.miso_we_pe_id = c2.id
                       WHERE UPPER(TRIM(c2.miso_we_pe)) = UPPER(TRIM(c.miso_we_pe))
                       ORDER BY sat.id DESC
                       FETCH FIRST 1 ROWS ONLY
                   )
               ) AS veh_nomenclature,
               (
                   SELECT sat.authorisation
                   FROM cue_tms_standard_auth_transport sat
                   JOIN cue_tms_capture_title_wepe c2 ON sat.miso_we_pe_id = c2.id
                   LEFT JOIN cue_tms_mct_main_master mct2 ON (sat.mct_id = mct2.id OR UPPER(TRIM(sat.mct_id)) = UPPER(TRIM(mct2.mct_no)))
                   WHERE UPPER(TRIM(c2.miso_we_pe)) = UPPER(TRIM(c.miso_we_pe))
                     AND (
                         m.mct_id IS NULL
                         OR TO_CHAR(sat.mct_id) = m.mct_id
                         OR UPPER(TRIM(sat.mct_id)) = UPPER(TRIM(m.mct_id))
                         OR UPPER(TRIM(mct2.mct_no)) = UPPER(TRIM(m.mct_id))
                         OR UPPER(TRIM(sat.veh_nomenclature)) = UPPER(TRIM(mct.veh_nomenclature))
                     )
                   ORDER BY sat.id DESC
                   FETCH FIRST 1 ROWS ONLY
               ) AS base_authorisation,
               m.mod_auth_operation_type,
               m.mod_auth_amount,
               st.unique_code AS status,
               m.remarks,
               m.reject_type,
               m.reject_reason,
               m.vetted_by,
               m.vetted_at
        FROM cue_tms_modification m
        LEFT JOIN cue_tms_capture_title_wepe c ON m.miso_we_pe_id = c.id
        LEFT JOIN cue_tms_mct_main_master mct ON (TO_CHAR(mct.id) = m.mct_id OR UPPER(TRIM(mct.mct_no)) = UPPER(TRIM(m.mct_id)))
        LEFT JOIN cue_tms_lookup st ON m.status = st.id AND st.domainid = 'STATUS'
        WHERE 1=1
    """
    params = {}
    if miso_we_pe_id is not None:
        query += " AND m.miso_we_pe_id = :miso_we_pe_id"
        params["miso_we_pe_id"] = miso_we_pe_id
    if type_of_doc:
        query += " AND UPPER(m.type_of_doc) = UPPER(:type_of_doc)"
        params["type_of_doc"] = type_of_doc
    if miso_we_pe_no:
        query += " AND UPPER(TRIM(c.miso_we_pe)) LIKE '%' || UPPER(:miso_we_pe_no) || '%' ESCAPE '\\'"
        params["miso_we_pe_no"] = _prepare_like_term(miso_we_pe_no)
    if we_pe_title:
        query += " AND UPPER(TRIM(c.we_pe_title)) LIKE '%' || UPPER(:we_pe_title) || '%' ESCAPE '\\'"
        params["we_pe_title"] = _prepare_like_term(we_pe_title)
    if veh_nomenclature:
        query += " AND (UPPER(TRIM(mct.veh_nomenclature)) LIKE '%' || UPPER(:veh_nomenclature) || '%' ESCAPE '\\' OR EXISTS (SELECT 1 FROM cue_tms_standard_auth_transport sat WHERE sat.miso_we_pe_id = m.miso_we_pe_id AND UPPER(TRIM(sat.veh_nomenclature)) LIKE '%' || UPPER(:veh_nomenclature) || '%' ESCAPE '\\'))"
        params["veh_nomenclature"] = _prepare_like_term(veh_nomenclature)
    if mct_no:
        query += " AND (UPPER(TRIM(mct.mct_no)) LIKE '%' || UPPER(:mct_no) || '%' ESCAPE '\\' OR UPPER(TRIM(m.mct_id)) LIKE '%' || UPPER(:mct_no) || '%' ESCAPE '\\')"
        params["mct_no"] = _prepare_like_term(mct_no)
    if modification:
        query += " AND UPPER(m.modification) = UPPER(:modification)"
        params["modification"] = modification
    if status_label and status_label != "All":
        query += " AND UPPER(st.unique_code) = UPPER(:status_label)"
        params["status_label"] = status_label

    query += " ORDER BY NVL(m.last_updated_at, m.created_at) DESC, m.id DESC FETCH FIRST 50 ROWS ONLY"

    cursor.execute(query, params)
    columns = [col[0].lower() for col in cursor.description]
    rows = cursor.fetchall()
    return [dict(zip(columns, row)) for row in rows]


def update_status(cursor, record_id: int, status_id: int, reject_type: str = None, reject_reason: str = None, vetted_by: str = "admin"):
    cursor.execute(
        """
        UPDATE cue_tms_modification
        SET status = :status_id,
            reject_type = :reject_type,
            reject_reason = :reject_reason,
            vetted_by = :vetted_by,
            vetted_at = CURRENT_TIMESTAMP,
            last_updated_at = CURRENT_TIMESTAMP,
            last_updated_by = :vetted_by
        WHERE id = :record_id
        """,
        status_id=status_id,
        reject_type=reject_type,
        reject_reason=reject_reason,
        vetted_by=vetted_by,
        record_id=record_id,
    )
    return cursor.rowcount


def delete_modification(cursor, record_id: int):
    cursor.execute(
        "DELETE FROM cue_tms_modification WHERE id = :record_id",
        record_id=record_id,
    )
