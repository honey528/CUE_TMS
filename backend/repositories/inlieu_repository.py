from repositories.capture_title_repository import _prepare_like_term
from repositories.inc_dec_notes_repository import (
    get_capture_title_id_by_miso,
    get_base_authorisation,
)


def search_standard_vehicles(cursor, miso_we_pe_no: str, term: str = None):
    if not miso_we_pe_no:
        return []

    miso_we_pe_id = get_capture_title_id_by_miso(cursor, miso_we_pe_no)
    if miso_we_pe_id is None:
        return []

    query = """
        SELECT sat.id AS std_mct_id,
               COALESCE(m.mct_no, sat.mct_id, TO_CHAR(sat.id)) AS std_mct_no,
               sat.veh_nomenclature AS std_veh_nomenclature,
               sat.authorisation AS base_authorisation
        FROM cue_tms_standard_auth_transport sat
        LEFT JOIN cue_tms_mct_main_master m ON (sat.mct_id = m.id OR UPPER(TRIM(sat.mct_id)) = UPPER(TRIM(m.mct_no)))
        WHERE sat.miso_we_pe_id = :miso_we_pe_id
          AND sat.veh_nomenclature IS NOT NULL
    """
    params = {"miso_we_pe_id": miso_we_pe_id}
    if term:
        query += """ AND (
            UPPER(TRIM(sat.veh_nomenclature)) LIKE '%' || UPPER(:term) || '%' ESCAPE '\\'
            OR UPPER(TRIM(m.mct_no)) LIKE '%' || UPPER(:term) || '%' ESCAPE '\\'
            OR UPPER(TRIM(sat.mct_id)) LIKE '%' || UPPER(:term) || '%' ESCAPE '\\'
        )"""
        params["term"] = _prepare_like_term(term)

    query += " ORDER BY sat.id FETCH FIRST 50 ROWS ONLY"

    cursor.execute(query, params)
    rows = cursor.fetchall()
    seen = set()
    distinct_results = []
    for row in rows:
        mct_no = str(row[1] or row[0]).strip()
        veh_nom = str(row[2] or "").strip()
        key = (mct_no.upper(), veh_nom.upper())
        if key not in seen:
            seen.add(key)
            distinct_results.append({
                "std_mct_id": str(row[0]),
                "mct_no": mct_no,
                "veh_nomenclature": veh_nom,
                "base_authorisation": row[3] if row[3] is not None else 0,
            })
    return distinct_results


def search_inlieu_vehicles(cursor, term: str = None):
    query = """
        SELECT id, mct_no, veh_nomenclature
        FROM cue_tms_mct_main_master
        WHERE 1=1
    """
    params = {}
    if term:
        query += """ AND (
            UPPER(TRIM(veh_nomenclature)) LIKE '%' || UPPER(:term) || '%' ESCAPE '\\'
            OR UPPER(TRIM(mct_no)) LIKE '%' || UPPER(:term) || '%' ESCAPE '\\'
        )"""
        params["term"] = _prepare_like_term(term)

    query += " ORDER BY mct_no FETCH FIRST 50 ROWS ONLY"

    cursor.execute(query, params)
    rows = cursor.fetchall()
    return [
        {
            "inlieu_mct_id": row[1],
            "mct_no": row[1],
            "veh_nomenclature": row[2],
        }
        for row in rows
    ]


def check_inlieu_duplicate(
    cursor,
    miso_we_pe_no: str,
    std_mct_id: str,
    inlieu_mct_id: str,
    inlieu_auth_value: int,
    exclude_id: int = None,
) -> bool:
    if not miso_we_pe_no or not std_mct_id or not inlieu_mct_id:
        return False

    query = """
        SELECT i.id
        FROM cue_tms_inlieu i
        JOIN cue_tms_capture_title_wepe c ON i.miso_we_pe_id = c.id
        WHERE UPPER(TRIM(c.miso_we_pe)) = UPPER(TRIM(:miso_we_pe_no))
          AND (UPPER(TRIM(TO_CHAR(i.std_mct_id))) = UPPER(TRIM(:std_mct_id))
               OR EXISTS (
                   SELECT 1 FROM cue_tms_standard_auth_transport sat
                   WHERE sat.miso_we_pe_id = c.id
                     AND TO_CHAR(sat.id) = TO_CHAR(i.std_mct_id)
                     AND (UPPER(TRIM(sat.mct_id)) = UPPER(TRIM(:std_mct_id)) OR UPPER(TRIM(sat.veh_nomenclature)) = UPPER(TRIM(:std_mct_id)))
               ))
          AND (UPPER(TRIM(TO_CHAR(i.inlieu_mct_id))) = UPPER(TRIM(:inlieu_mct_id))
               OR EXISTS (
                   SELECT 1 FROM cue_tms_mct_main_master m
                   WHERE (TO_CHAR(m.id) = TO_CHAR(i.inlieu_mct_id) OR UPPER(TRIM(m.mct_no)) = UPPER(TRIM(i.inlieu_mct_id)))
                     AND UPPER(TRIM(m.mct_no)) = UPPER(TRIM(:inlieu_mct_id))
               ))
          AND i.inlieu_auth_value = :inlieu_auth_value
    """
    params = {
        "miso_we_pe_no": str(miso_we_pe_no).strip(),
        "std_mct_id": str(std_mct_id).strip(),
        "inlieu_mct_id": str(inlieu_mct_id).strip(),
        "inlieu_auth_value": int(inlieu_auth_value or 0),
    }

    if exclude_id is not None:
        query += " AND i.id != :exclude_id"
        params["exclude_id"] = exclude_id

    query += " FETCH FIRST 1 ROWS ONLY"
    cursor.execute(query, params)
    return cursor.fetchone() is not None


def insert_inlieu(cursor, data: dict) -> int:
    new_id_var = cursor.var(int)
    cursor.execute(
        """
        INSERT INTO cue_tms_inlieu (
            type_of_doc,
            miso_we_pe_id,
            std_mct_id,
            inlieu_mct_id,
            inlieu_auth_value,
            condition,
            remarks,
            status,
            created_by
        ) VALUES (
            :type_of_doc,
            :miso_we_pe_id,
            :std_mct_id,
            :inlieu_mct_id,
            :inlieu_auth_value,
            :condition,
            :remarks,
            :status,
            :created_by
        )
        RETURNING id INTO :new_id
        """,
        type_of_doc=data["type_of_doc"],
        miso_we_pe_id=data["miso_we_pe_id"],
        std_mct_id=data.get("std_mct_id"),
        inlieu_mct_id=data.get("inlieu_mct_id"),
        inlieu_auth_value=data["inlieu_auth_value"],
        condition=data["condition"],
        remarks=data["remarks"],
        status=data["status"],
        created_by=data["created_by"],
        new_id=new_id_var,
    )
    return new_id_var.getvalue()[0]


def get_inlieu_by_id(cursor, record_id: int):
    cursor.execute(
        """
        SELECT i.id,
               i.type_of_doc,
               c.miso_we_pe AS miso_we_pe_no,
               c.we_pe_title,
               i.std_mct_id,
               COALESCE(m_std.mct_no, sat.mct_id, TO_CHAR(i.std_mct_id)) AS std_mct_no,
               sat.veh_nomenclature AS std_veh_nomenclature,
               sat.authorisation AS base_authorisation,
               i.inlieu_mct_id,
               COALESCE(m_il.mct_no, TO_CHAR(i.inlieu_mct_id)) AS inlieu_mct_no,
               COALESCE(m_il.veh_nomenclature, 'In-Lieu Vehicle') AS inlieu_veh_nomenclature,
               i.inlieu_auth_value,
               i.condition,
               st.unique_code AS status,
               i.remarks,
               i.reject_remarks,
               i.reject_letter_no AS letter_no
        FROM cue_tms_inlieu i
        LEFT JOIN cue_tms_capture_title_wepe c ON i.miso_we_pe_id = c.id
        LEFT JOIN cue_tms_standard_auth_transport sat ON (
            TO_CHAR(sat.id) = TO_CHAR(i.std_mct_id)
            OR (sat.miso_we_pe_id = i.miso_we_pe_id AND (TO_CHAR(sat.mct_id) = TO_CHAR(i.std_mct_id) OR UPPER(TRIM(sat.veh_nomenclature)) = UPPER(TRIM(i.std_mct_id))))
        )
        LEFT JOIN cue_tms_mct_main_master m_std ON (
            TO_CHAR(m_std.id) = TO_CHAR(i.std_mct_id)
            OR UPPER(TRIM(m_std.id)) = UPPER(TRIM(i.std_mct_id))
            OR UPPER(TRIM(m_std.mct_no)) = UPPER(TRIM(i.std_mct_id))
            OR (sat.mct_id IS NOT NULL AND (sat.mct_id = m_std.id OR UPPER(TRIM(sat.mct_id)) = UPPER(TRIM(m_std.mct_no))))
        )
        LEFT JOIN cue_tms_mct_main_master m_il ON (
            TO_CHAR(m_il.id) = TO_CHAR(i.inlieu_mct_id)
            OR UPPER(TRIM(m_il.id)) = UPPER(TRIM(i.inlieu_mct_id))
            OR UPPER(TRIM(m_il.mct_no)) = UPPER(TRIM(i.inlieu_mct_id))
        )
        LEFT JOIN cue_tms_lookup st ON i.status = st.id AND st.domainid = 'STATUS'
        WHERE i.id = :record_id
        """,
        record_id=record_id,
    )
    columns = [col[0].lower() for col in cursor.description]
    row = cursor.fetchone()
    if not row:
        return None
    return dict(zip(columns, row))


def update_inlieu(cursor, record_id: int, data: dict) -> int:
    cursor.execute(
        """
        UPDATE cue_tms_inlieu
        SET type_of_doc = :type_of_doc,
            miso_we_pe_id = :miso_we_pe_id,
            std_mct_id = :std_mct_id,
            inlieu_mct_id = :inlieu_mct_id,
            inlieu_auth_value = :inlieu_auth_value,
            condition = :condition,
            remarks = :remarks,
            status = :status,
            reject_remarks = NULL,
            reject_letter_no = NULL,
            last_updated_at = CURRENT_TIMESTAMP
        WHERE id = :record_id
        """,
        type_of_doc=data["type_of_doc"],
        miso_we_pe_id=data["miso_we_pe_id"],
        std_mct_id=data.get("std_mct_id"),
        inlieu_mct_id=data.get("inlieu_mct_id"),
        inlieu_auth_value=data["inlieu_auth_value"],
        condition=data["condition"],
        remarks=data["remarks"],
        status=data["status"],
        record_id=record_id,
    )
    return cursor.rowcount


def search_inlieu(cursor, type_of_doc=None, miso_we_pe_no=None, we_pe_title=None, std_veh_nomenclature=None, inlieu_mct_no=None, inlieu_veh_nomenclature=None, status_label=None, miso_we_pe_id=None):
    query = """
        SELECT i.id,
               i.type_of_doc,
               c.miso_we_pe AS miso_we_pe_no,
               c.we_pe_title,
               i.std_mct_id,
               COALESCE(m_std.mct_no, sat.mct_id, TO_CHAR(i.std_mct_id)) AS std_mct_no,
               sat.veh_nomenclature AS std_veh_nomenclature,
               sat.authorisation AS base_authorisation,
               i.inlieu_mct_id,
               COALESCE(m_il.mct_no, TO_CHAR(i.inlieu_mct_id)) AS inlieu_mct_no,
               COALESCE(m_il.veh_nomenclature, 'In-Lieu Vehicle') AS inlieu_veh_nomenclature,
               i.inlieu_auth_value,
               i.condition,
               st.unique_code AS status,
               i.remarks,
               i.reject_type,
               i.reject_reason
        FROM cue_tms_inlieu i
        LEFT JOIN cue_tms_capture_title_wepe c ON i.miso_we_pe_id = c.id
        LEFT JOIN cue_tms_standard_auth_transport sat ON (
            TO_CHAR(sat.id) = TO_CHAR(i.std_mct_id)
            OR (sat.miso_we_pe_id = i.miso_we_pe_id AND (TO_CHAR(sat.mct_id) = TO_CHAR(i.std_mct_id) OR UPPER(TRIM(sat.veh_nomenclature)) = UPPER(TRIM(i.std_mct_id))))
        )
        LEFT JOIN cue_tms_mct_main_master m_std ON (
            TO_CHAR(m_std.id) = TO_CHAR(i.std_mct_id)
            OR UPPER(TRIM(m_std.id)) = UPPER(TRIM(i.std_mct_id))
            OR UPPER(TRIM(m_std.mct_no)) = UPPER(TRIM(i.std_mct_id))
            OR (sat.mct_id IS NOT NULL AND (sat.mct_id = m_std.id OR UPPER(TRIM(sat.mct_id)) = UPPER(TRIM(m_std.mct_no))))
        )
        LEFT JOIN cue_tms_mct_main_master m_il ON (
            TO_CHAR(m_il.id) = TO_CHAR(i.inlieu_mct_id)
            OR UPPER(TRIM(m_il.id)) = UPPER(TRIM(i.inlieu_mct_id))
            OR UPPER(TRIM(m_il.mct_no)) = UPPER(TRIM(i.inlieu_mct_id))
        )
        LEFT JOIN cue_tms_lookup st ON i.status = st.id AND st.domainid = 'STATUS'
        WHERE 1=1
    """
    params = {}
    if miso_we_pe_id is not None:
        query += " AND i.miso_we_pe_id = :miso_we_pe_id"
        params["miso_we_pe_id"] = miso_we_pe_id
    if type_of_doc:
        query += " AND UPPER(i.type_of_doc) = UPPER(:type_of_doc)"
        params["type_of_doc"] = type_of_doc
    if miso_we_pe_no:
        query += " AND UPPER(TRIM(c.miso_we_pe)) LIKE '%' || UPPER(:miso_we_pe_no) || '%' ESCAPE '\\'"
        params["miso_we_pe_no"] = _prepare_like_term(miso_we_pe_no)
    if we_pe_title:
        query += " AND UPPER(TRIM(c.we_pe_title)) LIKE '%' || UPPER(:we_pe_title) || '%' ESCAPE '\\'"
        params["we_pe_title"] = _prepare_like_term(we_pe_title)
    if std_veh_nomenclature:
        query += " AND UPPER(TRIM(sat.veh_nomenclature)) LIKE '%' || UPPER(:std_veh_nomenclature) || '%' ESCAPE '\\'"
        params["std_veh_nomenclature"] = _prepare_like_term(std_veh_nomenclature)
    if inlieu_mct_no:
        query += " AND (UPPER(TRIM(m_il.mct_no)) LIKE '%' || UPPER(:inlieu_mct_no) || '%' ESCAPE '\\' OR UPPER(TRIM(TO_CHAR(i.inlieu_mct_id))) LIKE '%' || UPPER(:inlieu_mct_no) || '%' ESCAPE '\\')"
        params["inlieu_mct_no"] = _prepare_like_term(inlieu_mct_no)
    if inlieu_veh_nomenclature:
        query += " AND UPPER(TRIM(m_il.veh_nomenclature)) LIKE '%' || UPPER(:inlieu_veh_nomenclature) || '%' ESCAPE '\\'"
        params["inlieu_veh_nomenclature"] = _prepare_like_term(inlieu_veh_nomenclature)
    if status_label and status_label != "All":
        query += " AND UPPER(st.unique_code) = UPPER(:status_label)"
        params["status_label"] = status_label

    query += " ORDER BY NVL(i.last_updated_at, i.created_at) DESC, i.id DESC FETCH FIRST 50 ROWS ONLY"

    cursor.execute(query, params)
    columns = [col[0].lower() for col in cursor.description]
    rows = cursor.fetchall()
    return [dict(zip(columns, row)) for row in rows]


def update_status(cursor, record_id: int, status_id: int, reject_type: str = None, reject_reason: str = None):
    cursor.execute(
        """
        UPDATE cue_tms_inlieu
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


def delete_inlieu(cursor, record_id: int):
    cursor.execute(
        "DELETE FROM cue_tms_inlieu WHERE id = :record_id",
        record_id=record_id,
    )
