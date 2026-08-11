from repositories.capture_title_repository import _prepare_like_term


def get_capture_title_id_by_miso(cursor, type_of_doc: str, miso_we_pe_no: str):
    """
    Resolves (type_of_doc, miso_we_pe_no) composite key -> numeric ID (miso_we_pe_id).
    Enforces that the captured document MUST match both Type of Document and MISO WE/PE No.
    """
    if not type_of_doc or not miso_we_pe_no:
        return None
    cursor.execute(
        """
        SELECT id FROM cue_tms_capture_title_wepe
        WHERE UPPER(TRIM(type_of_doc)) = UPPER(TRIM(:type_of_doc))
          AND UPPER(TRIM(miso_we_pe)) = UPPER(TRIM(:miso_we_pe_no))
        ORDER BY id DESC
        FETCH FIRST 1 ROWS ONLY
        """,
        type_of_doc=str(type_of_doc).strip(),
        miso_we_pe_no=str(miso_we_pe_no).strip(),
    )
    row = cursor.fetchone()
    return row[0] if row else None



SCENARIO_MAP = {
    "LOC": "LOCATION",
    "LOCATION": "LOCATION",
    "CMD": "FORMATION",
    "FORMATION": "FORMATION",
    "UNIT": "UNIT",
    "OTH": "OTHER",
    "OTHER": "OTHER",
}


def check_inc_dec_duplicate(
    cursor,
    miso_we_pe_no: str,
    mct_id: str = None,
    mct_no: str = None,
    veh_nomenclature: str = None,
    notes_scenario: str = None,
    notes_scenario_value: str = None,
    exclude_id: int = None,
) -> bool:
    if not miso_we_pe_no:
        return False

    query = """
        SELECT f.id
        FROM cue_tms_footnotes f
        JOIN cue_tms_capture_title_wepe c ON f.miso_we_pe_id = c.id
        LEFT JOIN cue_tms_mct_main_master m ON (f.mct_id = m.id OR UPPER(TRIM(f.mct_id)) = UPPER(TRIM(m.mct_no)))
        WHERE UPPER(TRIM(c.miso_we_pe)) = UPPER(TRIM(:miso_we_pe_no))
    """
    params = {"miso_we_pe_no": str(miso_we_pe_no).strip()}

    conditions = []
    if mct_id:
        conditions.append("TO_CHAR(f.mct_id) = :mct_id")
        conditions.append("TO_CHAR(m.id) = :mct_id")
        params["mct_id"] = str(mct_id)
    if mct_no:
        conditions.append("UPPER(TRIM(f.mct_id)) = UPPER(TRIM(:mct_no))")
        conditions.append("UPPER(TRIM(m.mct_no)) = UPPER(TRIM(:mct_no))")
        params["mct_no"] = str(mct_no).strip()
    if veh_nomenclature:
        conditions.append("UPPER(TRIM(m.veh_nomenclature)) = UPPER(TRIM(:veh_nomenclature))")
        params["veh_nomenclature"] = str(veh_nomenclature).strip()

    if conditions:
        query += " AND (" + " OR ".join(conditions) + ")"

    if notes_scenario:
        scen_norm = SCENARIO_MAP.get(str(notes_scenario).strip().upper(), str(notes_scenario).strip().upper())
        query += """ AND (
            UPPER(TRIM(f.notes_scenario)) = :notes_scenario
            OR (CASE UPPER(TRIM(f.notes_scenario))
                WHEN 'LOC' THEN 'LOCATION'
                WHEN 'CMD' THEN 'FORMATION'
                WHEN 'OTH' THEN 'OTHER'
                ELSE UPPER(TRIM(f.notes_scenario)) END) = :notes_scenario
        )"""
        params["notes_scenario"] = scen_norm

    if notes_scenario_value:
        query += " AND UPPER(TRIM(f.notes_scenario_value)) = UPPER(TRIM(:notes_scenario_value))"
        params["notes_scenario_value"] = str(notes_scenario_value).strip()

    if exclude_id is not None:
        query += " AND f.id != :exclude_id"
        params["exclude_id"] = exclude_id

    query += " FETCH FIRST 1 ROWS ONLY"
    cursor.execute(query, params)
    return cursor.fetchone() is not None


def get_base_authorisation(cursor, miso_we_pe_no: str, mct_id: str = None, veh_nomenclature: str = None):
    query = """
        SELECT sat.authorisation
        FROM cue_tms_standard_auth_transport sat
        JOIN cue_tms_capture_title_wepe c ON sat.miso_we_pe_id = c.id
        LEFT JOIN cue_tms_mct_main_master m ON (sat.mct_id = m.id OR UPPER(TRIM(sat.mct_id)) = UPPER(TRIM(m.mct_no)))
        WHERE UPPER(TRIM(c.miso_we_pe)) = UPPER(TRIM(:miso_we_pe_no))
    """
    params = {"miso_we_pe_no": str(miso_we_pe_no).strip()}
    if mct_id or veh_nomenclature:
        conditions = []
        if mct_id:
            conditions.append("TO_CHAR(sat.mct_id) = :mct_id")
            conditions.append("TO_CHAR(m.id) = :mct_id")
            conditions.append("UPPER(TRIM(m.mct_no)) = UPPER(TRIM(:mct_id))")
            params["mct_id"] = str(mct_id).strip()
        if veh_nomenclature:
            conditions.append("UPPER(TRIM(sat.veh_nomenclature)) = UPPER(TRIM(:veh_nomenclature))")
            conditions.append("UPPER(TRIM(m.veh_nomenclature)) = UPPER(TRIM(:veh_nomenclature))")
            params["veh_nomenclature"] = str(veh_nomenclature).strip()
        query += " AND (" + " OR ".join(conditions) + ")"

    query += " ORDER BY sat.id DESC FETCH FIRST 1 ROWS ONLY"
    cursor.execute(query, params)
    row = cursor.fetchone()
    return row[0] if row else None


def get_standard_auth_info(cursor, miso_we_pe_no: str, mct_id: str = None, veh_nomenclature: str = None):
    query = """
        SELECT sat.id, sat.authorisation
        FROM cue_tms_standard_auth_transport sat
        JOIN cue_tms_capture_title_wepe c ON sat.miso_we_pe_id = c.id
        LEFT JOIN cue_tms_mct_main_master m ON (sat.mct_id = m.id OR UPPER(TRIM(sat.mct_id)) = UPPER(TRIM(m.mct_no)))
        WHERE c.miso_we_pe = :miso_we_pe_no
    """
    params = {"miso_we_pe_no": miso_we_pe_no}
    if mct_id or veh_nomenclature:
        conditions = []
        if mct_id:
            conditions.append("TO_CHAR(sat.mct_id) = :mct_id")
            conditions.append("TO_CHAR(m.id) = :mct_id")
            conditions.append("UPPER(TRIM(m.mct_no)) = UPPER(TRIM(:mct_id))")
            params["mct_id"] = str(mct_id)
        if veh_nomenclature:
            conditions.append("UPPER(TRIM(sat.veh_nomenclature)) = UPPER(TRIM(:veh_nomenclature))")
            conditions.append("UPPER(TRIM(m.veh_nomenclature)) = UPPER(TRIM(:veh_nomenclature))")
            params["veh_nomenclature"] = veh_nomenclature
        query += " AND (" + " OR ".join(conditions) + ")"

    query += " ORDER BY sat.id DESC FETCH FIRST 1 ROWS ONLY"
    cursor.execute(query, params)
    row = cursor.fetchone()
    return (row[0], row[1]) if row else (None, None)


def insert_footnote(cursor, data: dict) -> int:
    new_id_var = cursor.var(int)
    remarks_val = data.get("remarks")
    if not remarks_val or not str(remarks_val).strip():
        remarks_val = "NA"

    cond_val = data.get("gen_notes_cond")
    if not cond_val or not str(cond_val).strip():
        cond_val = "NA"

    user_val = data.get("created_by") or "admin"

    cursor.execute(
        """
        INSERT INTO cue_tms_footnotes (
            type_of_doc,
            miso_we_pe_id,
            notes_scenario,
            notes_scenario_value,
            mct_id,
            notes_auth_type,
            notes_auth_value,
            gen_notes_cond,
            remarks,
            status,
            created_at,
            created_by,
            last_updated_at,
            last_updated_by
        ) VALUES (
            :type_of_doc,
            :miso_we_pe_id,
            :notes_scenario,
            :notes_scenario_value,
            :mct_id,
            :notes_auth_type,
            :notes_auth_value,
            :gen_notes_cond,
            :remarks,
            :status,
            CURRENT_TIMESTAMP,
            :created_by,
            CURRENT_TIMESTAMP,
            :created_by
        )
        RETURNING id INTO :new_id
        """,
        type_of_doc=data["type_of_doc"],
        miso_we_pe_id=data["miso_we_pe_id"],
        notes_scenario=data["notes_scenario"],
        notes_scenario_value=data["notes_scenario_value"],
        mct_id=data.get("mct_id"),
        notes_auth_type=data["notes_auth_type"],
        notes_auth_value=data["notes_auth_value"],
        gen_notes_cond=cond_val,
        remarks=remarks_val,
        status=data["status"],
        created_by=user_val,
        new_id=new_id_var,
    )
    return new_id_var.getvalue()[0]


def get_footnote_by_id(cursor, record_id: int):
    """
    Fetches a single footnote record joining CUE_TMS_MCT_MAIN_MASTER and CUE_TMS_STANDARD_AUTH_TRANSPORT.
    """
    cursor.execute(
        """
        SELECT f.id,
               f.type_of_doc,
               c.miso_we_pe AS miso_we_pe_no,
               c.we_pe_title,
               NVL(m.mct_no, 'NA') AS mct_no,
               NVL(m.veh_nomenclature, sat.veh_nomenclature) AS veh_nomenclature,
               sat.authorisation AS base_authorisation,
               f.notes_scenario,
               f.notes_scenario_value,
               f.notes_auth_type,
               f.notes_auth_value,
               f.gen_notes_cond,
               f.remarks,
               f.reject_type,
               f.reject_reason
        FROM cue_tms_footnotes f
        LEFT JOIN cue_tms_capture_title_wepe c ON f.miso_we_pe_id = c.id
        LEFT JOIN cue_tms_mct_main_master m ON f.mct_id = m.id
        LEFT JOIN cue_tms_standard_auth_transport sat ON sat.miso_we_pe_id = f.miso_we_pe_id AND sat.mct_id = f.mct_id
        LEFT JOIN cue_tms_lookup st ON f.status = st.id AND st.domainid = 'STATUS'
        WHERE f.id = :record_id
        """,
        record_id=record_id,
    )
    columns = [col[0].lower() for col in cursor.description]
    row = cursor.fetchone()
    return dict(zip(columns, row)) if row else None


def update_footnote(cursor, record_id: int, data: dict) -> int:
    remarks_val = data.get("remarks")
    if not remarks_val or not str(remarks_val).strip():
        remarks_val = "NA"

    cond_val = data.get("gen_notes_cond")
    if not cond_val or not str(cond_val).strip():
        cond_val = "NA"

    user_val = data.get("updated_by") or "admin"

    cursor.execute(
        """
        UPDATE cue_tms_footnotes
        SET type_of_doc = :type_of_doc,
            miso_we_pe_id = :miso_we_pe_id,
            notes_scenario = :notes_scenario,
            notes_scenario_value = :notes_scenario_value,
            mct_id = :mct_id,
            notes_auth_type = :notes_auth_type,
            notes_auth_value = :notes_auth_value,
            gen_notes_cond = :gen_notes_cond,
            remarks = :remarks,
            status = :status,
            last_updated_at = CURRENT_TIMESTAMP,
            last_updated_by = :updated_by
        WHERE id = :record_id
        """,
        type_of_doc=data["type_of_doc"],
        miso_we_pe_id=data["miso_we_pe_id"],
        notes_scenario=data["notes_scenario"],
        notes_scenario_value=data["notes_scenario_value"],
        mct_id=data.get("mct_id"),
        notes_auth_type=data["notes_auth_type"],
        notes_auth_value=data["notes_auth_value"],
        gen_notes_cond=cond_val,
        remarks=remarks_val,
        status=data["status"],
        updated_by=user_val,
        record_id=record_id,
    )
    return cursor.rowcount


def search_footnotes(cursor, type_of_doc=None, miso_we_pe_no=None, we_pe_title=None, veh_nomenclature=None, status_label=None, miso_we_pe_id=None):
    query = """
        SELECT f.id,
               f.type_of_doc,
               c.miso_we_pe AS miso_we_pe_no,
               c.we_pe_title,
               NVL(m.mct_no, 'NA') AS mct_no,
               NVL(m.veh_nomenclature, sat.veh_nomenclature) AS veh_nomenclature,
               NVL(sat.authorisation, 0) AS base_authorisation,

               f.notes_scenario,
               f.notes_scenario_value,
               f.notes_auth_type,
               f.notes_auth_value,
               f.gen_notes_cond,
               st.unique_code AS status,
               f.remarks,
               f.reject_type,
               f.reject_reason
        FROM cue_tms_footnotes f
        LEFT JOIN cue_tms_capture_title_wepe c ON f.miso_we_pe_id = c.id
        LEFT JOIN cue_tms_mct_main_master m ON f.mct_id = m.id
        LEFT JOIN cue_tms_standard_auth_transport sat ON sat.miso_we_pe_id = f.miso_we_pe_id
             AND (sat.mct_id = f.mct_id
                  OR UPPER(TRIM(sat.mct_id)) = UPPER(TRIM(f.mct_id))
                  OR sat.mct_id = m.id
                  OR UPPER(TRIM(sat.mct_id)) = UPPER(TRIM(m.mct_no))
                  OR (sat.veh_nomenclature IS NOT NULL AND UPPER(TRIM(sat.veh_nomenclature)) = UPPER(TRIM(m.veh_nomenclature))))

        LEFT JOIN cue_tms_lookup st ON f.status = st.id AND st.domainid = 'STATUS'
        WHERE 1=1
    """
    params = {}
    if miso_we_pe_id is not None:
        query += " AND f.miso_we_pe_id = :miso_we_pe_id"
        params["miso_we_pe_id"] = miso_we_pe_id
    if type_of_doc:
        query += " AND UPPER(f.type_of_doc) = UPPER(:type_of_doc)"
        params["type_of_doc"] = type_of_doc
    if miso_we_pe_no:
        query += " AND UPPER(TRIM(c.miso_we_pe)) LIKE '%' || UPPER(:miso_we_pe_no) || '%' ESCAPE '\\'"
        params["miso_we_pe_no"] = _prepare_like_term(miso_we_pe_no)
    if we_pe_title:
        query += " AND UPPER(TRIM(c.we_pe_title)) LIKE '%' || UPPER(:we_pe_title) || '%' ESCAPE '\\'"
        params["we_pe_title"] = _prepare_like_term(we_pe_title)
    if veh_nomenclature:
        query += """ AND (
            UPPER(TRIM(m.veh_nomenclature)) LIKE '%' || UPPER(:veh_nomenclature) || '%' ESCAPE '\\'
            OR UPPER(TRIM(m.mct_no)) LIKE '%' || UPPER(:veh_nomenclature) || '%' ESCAPE '\\'
            OR EXISTS (
                SELECT 1 FROM cue_tms_standard_auth_transport sat2
                WHERE sat2.miso_we_pe_id = f.miso_we_pe_id
                  AND UPPER(TRIM(sat2.veh_nomenclature)) LIKE '%' || UPPER(:veh_nomenclature) || '%' ESCAPE '\\'
            )
        )"""
        params["veh_nomenclature"] = _prepare_like_term(veh_nomenclature)
    if status_label and status_label != "All":
        query += " AND UPPER(st.unique_code) = UPPER(:status_label)"
        params["status_label"] = status_label

    query += " ORDER BY NVL(f.last_updated_at, f.created_at) DESC, f.id DESC FETCH FIRST 50 ROWS ONLY"

    cursor.execute(query, params)
    columns = [col[0].lower() for col in cursor.description]
    rows = cursor.fetchall()
    return [dict(zip(columns, row)) for row in rows]


def update_status(cursor, record_id: int, status_id: int, reject_type: str = None, reject_reason: str = None):
    cursor.execute(
        """
        UPDATE cue_tms_footnotes
        SET status = :status_id,
            reject_type = :reject_type,
            reject_reason = :reject_reason,
            last_updated_at = CURRENT_TIMESTAMP
        WHERE id = :record_id
        """,
        status_id=status_id,
        reject_type=reject_type,
        reject_reason=reject_reason,
        record_id=record_id,
    )
    return cursor.rowcount


def delete_footnote(cursor, record_id: int):
    cursor.execute(
        "DELETE FROM cue_tms_footnotes WHERE id = :record_id",
        record_id=record_id,
    )
