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



def get_mct_options(cursor):
    """
    Fetches available MCT No and Vehicle Nomenclature options from
    the CUE_TMS_MCT_MAIN_MASTER table.
    """
    cursor.execute(
        """
        SELECT id, mct_no, veh_nomenclature
        FROM cue_tms_mct_main_master
        ORDER BY mct_no
        """
    )
    columns = [col[0].lower() for col in cursor.description]
    rows = cursor.fetchall()
    return [dict(zip(columns, row)) for row in rows]


def get_mct_by_no(cursor, mct_no: str):
    """
    Look up an MCT record in CUE_TMS_MCT_MAIN_MASTER by MCT No.
    """
    cursor.execute(
        """
        SELECT id, mct_no, veh_nomenclature
        FROM cue_tms_mct_main_master
        WHERE UPPER(TRIM(mct_no)) = UPPER(TRIM(:mct_no))
        FETCH FIRST 1 ROWS ONLY
        """,
        mct_no=mct_no,
    )
    row = cursor.fetchone()
    if row:
        return {"id": row[0], "mct_no": row[1], "veh_nomenclature": row[2]}
    return None


def insert_standard_auth(cursor, data: dict) -> int:
    new_id_var = cursor.var(int)
    remarks_val = data.get("remarks")
    if not remarks_val or not str(remarks_val).strip():
        remarks_val = "NA"

    mct_id_val = data.get("mct_id")
    if not mct_id_val or not str(mct_id_val).strip():
        mct_id_val = "NA"

    user_val = data.get("created_by") or "admin"

    cursor.execute(
        """
        INSERT INTO cue_tms_standard_auth_transport (
            type_of_doc,
            miso_we_pe_id,
            mct_id,
            veh_nomenclature,
            authorisation,
            remarks,
            status,
            created_at,
            created_by,
            last_updated_at,
            last_updated_by
        ) VALUES (
            :type_of_doc,
            :miso_we_pe_id,
            :mct_id,
            :veh_nomenclature,
            :authorisation,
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
        mct_id=mct_id_val,
        veh_nomenclature=data["veh_nomenclature"],
        authorisation=data["authorisation"],
        remarks=remarks_val,
        status=data["status"],
        created_by=user_val,
        new_id=new_id_var,
    )
    return new_id_var.getvalue()[0]


def get_standard_auth_by_id(cursor, record_id: int):
    """
    Fetches a single record with resolved MISO/title/status labels and MCT master data.
    """
    cursor.execute(
        """
        SELECT sat.id,
               sat.type_of_doc,
               c.miso_we_pe AS miso_we_pe_no,
               c.we_pe_title,
               NVL(m.mct_no, 'NA') AS mct_no,
               NVL(sat.veh_nomenclature, m.veh_nomenclature) AS veh_nomenclature,
               sat.authorisation,
               st.unique_code AS status,
               sat.remarks,
               NULL AS reject_remarks
        FROM cue_tms_standard_auth_transport sat
        LEFT JOIN cue_tms_capture_title_wepe c ON sat.miso_we_pe_id = c.id
        LEFT JOIN cue_tms_mct_main_master m ON sat.mct_id = m.id
        LEFT JOIN cue_tms_lookup st ON sat.status = st.id AND st.domainid = 'STATUS'
        WHERE sat.id = :record_id
        """,
        record_id=record_id,
    )
    columns = [col[0].lower() for col in cursor.description]
    row = cursor.fetchone()
    return dict(zip(columns, row)) if row else None


def update_standard_auth(cursor, record_id: int, data: dict) -> int:
    """
    Updates every editable field of an existing Standard Auth record.
    """
    remarks_val = data.get("remarks")
    if not remarks_val or not str(remarks_val).strip():
        remarks_val = "NA"

    mct_id_val = data.get("mct_id")
    if not mct_id_val or not str(mct_id_val).strip():
        mct_id_val = "NA"

    user_val = data.get("updated_by") or "admin"

    cursor.execute(
        """
        UPDATE cue_tms_standard_auth_transport
        SET type_of_doc = :type_of_doc,
            miso_we_pe_id = :miso_we_pe_id,
            mct_id = :mct_id,
            veh_nomenclature = :veh_nomenclature,
            authorisation = :authorisation,
            remarks = :remarks,
            status = :status,
            last_updated_at = CURRENT_TIMESTAMP,
            last_updated_by = :updated_by
        WHERE id = :record_id
        """,
        type_of_doc=data["type_of_doc"],
        miso_we_pe_id=data["miso_we_pe_id"],
        mct_id=mct_id_val,
        veh_nomenclature=data["veh_nomenclature"],
        authorisation=data["authorisation"],
        remarks=remarks_val,
        status=data["status"],
        updated_by=user_val,
        record_id=record_id,
    )
    return cursor.rowcount


def search_standard_auth(cursor, type_of_doc=None, miso_we_pe_no=None, we_pe_title=None, veh_nomenclature=None, status_label=None, miso_we_pe_id=None):
    """
    Joins to cue_tms_capture_title_wepe, cue_tms_mct_main_master, and cue_tms_lookup.
    """
    query = """
        SELECT sat.id,
               sat.type_of_doc,
               c.miso_we_pe AS miso_we_pe_no,
               c.we_pe_title,
               NVL(m.mct_no, 'NA') AS mct_no,
               NVL(sat.veh_nomenclature, m.veh_nomenclature) AS veh_nomenclature,
               sat.authorisation,
               st.unique_code AS status,
               sat.remarks,
               sat.reject_type,
               sat.reject_reason
        FROM cue_tms_standard_auth_transport sat
        LEFT JOIN cue_tms_capture_title_wepe c ON sat.miso_we_pe_id = c.id
        LEFT JOIN cue_tms_mct_main_master m ON sat.mct_id = m.id
        LEFT JOIN cue_tms_lookup st ON sat.status = st.id AND st.domainid = 'STATUS'
        WHERE 1=1
    """
    params = {}
    if miso_we_pe_id is not None:
        query += " AND sat.miso_we_pe_id = :miso_we_pe_id"
        params["miso_we_pe_id"] = miso_we_pe_id
    if type_of_doc:
        query += " AND UPPER(sat.type_of_doc) = UPPER(:type_of_doc)"
        params["type_of_doc"] = type_of_doc
    if miso_we_pe_no:
        query += " AND UPPER(TRIM(c.miso_we_pe)) LIKE '%' || UPPER(:miso_we_pe_no) || '%' ESCAPE '\\'"
        params["miso_we_pe_no"] = _prepare_like_term(miso_we_pe_no)
    if we_pe_title:
        query += " AND UPPER(TRIM(c.we_pe_title)) LIKE '%' || UPPER(:we_pe_title) || '%' ESCAPE '\\'"
        params["we_pe_title"] = _prepare_like_term(we_pe_title)
    if veh_nomenclature:
        query += " AND (UPPER(TRIM(sat.veh_nomenclature)) LIKE '%' || UPPER(:veh_nomenclature) || '%' ESCAPE '\\' OR UPPER(TRIM(m.veh_nomenclature)) LIKE '%' || UPPER(:veh_nomenclature) || '%' ESCAPE '\\')"
        params["veh_nomenclature"] = _prepare_like_term(veh_nomenclature)
    if status_label and status_label != "All":
        query += " AND UPPER(st.unique_code) = UPPER(:status_label)"
        params["status_label"] = status_label

    query += " ORDER BY NVL(sat.last_updated_at, sat.created_at) DESC, sat.id DESC FETCH FIRST 50 ROWS ONLY"

    cursor.execute(query, params)
    columns = [col[0].lower() for col in cursor.description]
    rows = cursor.fetchall()
    return [dict(zip(columns, row)) for row in rows]


def update_status(cursor, record_id: int, status_id: int, reject_type: str = None, reject_reason: str = None):
    cursor.execute(
        """
        UPDATE cue_tms_standard_auth_transport
        SET status = :status_id,
            reject_type = :reject_type,
            reject_reason = :reject_reason,
            last_updated_at = CURRENT_TIMESTAMP,
            last_updated_by = 'admin'
        WHERE id = :record_id
        """,
        status_id=status_id,
        reject_type=reject_type,
        reject_reason=reject_reason,
        record_id=record_id,
    )
    return cursor.rowcount


def delete_standard_auth(cursor, record_id: int):
    cursor.execute(
        "DELETE FROM cue_tms_standard_auth_transport WHERE id = :record_id",
        record_id=record_id,
    )