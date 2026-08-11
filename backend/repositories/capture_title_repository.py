def _prepare_like_term(value: str) -> str:
    """
    Escapes % and _ (SQL LIKE wildcards) and the backslash itself, so a
    literal % or _ typed by the user in a search box doesn't get treated
    as a wildcard - callers must pair this with ESCAPE '\\' in their LIKE
    clause (see search_standard_auth for the pattern).
    """
    if value is None:
        return value
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")

def get_lookup_id(cursor, domain_id: str, unique_code: str):
    # Case-insensitive on purpose: the frontend's lookup-driven dropdowns
    # (getLookupOptions in captureTitleService.js) uppercase every
    # unique_code for display, and that uppercased value is what actually
    # gets submitted back on Save/Update (e.g. "CONFIDENTIAL" instead of the
    # DB's stored "Confidential"). Matching case-sensitively here rejected
    # otherwise-valid selections with "Invalid Security Classification" -
    # normalizing case on both sides fixes that without changing the
    # dropdown's display behavior.
    cursor.execute(
        """
        SELECT id FROM cue_tms_lookup
        WHERE domainid = :domain_id AND UPPER(unique_code) = UPPER(:unique_code)
        """,
        domain_id=domain_id,
        unique_code=unique_code,
    )
    row = cursor.fetchone()
    return row[0] if row else None


def get_lookup_options(cursor, domain_id: str):
    cursor.execute(
        """
        SELECT id, unique_code
        FROM cue_tms_lookup
        WHERE domainid = :domain_id
        ORDER BY id
        """,
        domain_id=domain_id,
    )
    rows = cursor.fetchall()
    return [{"id": row[0], "unique_code": row[1]} for row in rows]


# NOTE: The old same-MISO duplicate-check helpers that used to live here
# (check_duplicate_miso_we_pe, check_approved_miso_we_pe) have been removed.
# Per current business rules, MISO WE/PE/FE/GSL numbers are NOT required to
# be unique - the same MISO number may be captured multiple times (Pending
# or Approved) with no validation against existing records. Do not
# reintroduce a same-MISO uniqueness check into the active Create/Update
# path without an explicit business requirement to do so.


def resolve_capture_title_id_by_miso(cursor, miso_we_pe: str):
    """
    Looks up the id of the (most recent) cue_tms_capture_title_wepe row for a
    given MISO WE/PE No - used to locate the superseded record's id before a
    selective authorization-data copy on approval. Returns None if no match.
    """
    if not miso_we_pe or not str(miso_we_pe).strip():
        return None

    cursor.execute(
        """
        SELECT id FROM cue_tms_capture_title_wepe
        WHERE UPPER(TRIM(miso_we_pe)) = UPPER(TRIM(:miso_code))
        ORDER BY id DESC
        FETCH FIRST 1 ROWS ONLY
        """,
        miso_code=str(miso_we_pe).strip(),
    )
    row = cursor.fetchone()
    return row[0] if row else None


def copy_superseded_authorization_data(cursor, superseded_miso_we_pe: str, new_miso_we_pe_id: int):
    """
    Finds the existing WE/PE record matching superseded_miso_we_pe and deep-copies
    ALL associated records from Standard Auth, Increase/Decrease Notes, Modification,
    and In-Lieu tables into new_miso_we_pe_id.

    NOT used by the Capture Title approval flow anymore (see
    copy_standard_auth_data / copy_footnotes_data / copy_modification_data /
    copy_inlieu_data below for that - approval now copies only the modules
    the user explicitly selects). This function is kept as-is because the
    separate "Copy WE/PE Title" feature (services/copy_wepe_service.py,
    create_copy) still relies on it to copy everything immediately at
    creation time - that is a different, unrelated business flow and is not
    part of this change.
    """
    if not superseded_miso_we_pe or not str(superseded_miso_we_pe).strip():
        return

    old_we_pe_id = resolve_capture_title_id_by_miso(cursor, superseded_miso_we_pe)
    if old_we_pe_id is None:
        return

    copy_standard_auth_data(cursor, old_we_pe_id, new_miso_we_pe_id)
    copy_footnotes_data(cursor, old_we_pe_id, new_miso_we_pe_id)
    copy_modification_data(cursor, old_we_pe_id, new_miso_we_pe_id)
    copy_inlieu_data(cursor, old_we_pe_id, new_miso_we_pe_id)


# Selective authorization-data copy, one function per module. Each copies
# exactly one module's rows from old_we_pe_id to new_we_pe_id - the caller
# (capture_title_service.approve_capture_title) decides, per the user's
# module selection, which of these to invoke. None of these run
# automatically anymore; a superseding approval with no modules selected
# (or Copy Data = No) copies nothing.

def copy_standard_auth_data(cursor, old_we_pe_id: int, new_we_pe_id: int):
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
        )
        SELECT type_of_doc,
               :new_we_pe_id,
               mct_id,
               veh_nomenclature,
               authorisation,
               NVL(remarks, 'NA'),
               status,
               CURRENT_TIMESTAMP,
               NVL(created_by, 'admin'),
               CURRENT_TIMESTAMP,
               NVL(last_updated_by, 'admin')
        FROM cue_tms_standard_auth_transport
        WHERE miso_we_pe_id = :old_we_pe_id
        """,
        new_we_pe_id=new_we_pe_id,
        old_we_pe_id=old_we_pe_id,
    )


def copy_footnotes_data(cursor, old_we_pe_id: int, new_we_pe_id: int):
    """Copies Increase / Decrease General Notes (cue_tms_footnotes)."""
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
        )
        SELECT type_of_doc,
               :new_we_pe_id,
               notes_scenario,
               notes_scenario_value,
               mct_id,
               notes_auth_type,
               notes_auth_value,
               NVL(gen_notes_cond, 'NA'),
               NVL(remarks, 'NA'),
               status,
               CURRENT_TIMESTAMP,
               NVL(created_by, 'admin'),
               CURRENT_TIMESTAMP,
               NVL(last_updated_by, 'admin')
        FROM cue_tms_footnotes
        WHERE miso_we_pe_id = :old_we_pe_id
        """,
        new_we_pe_id=new_we_pe_id,
        old_we_pe_id=old_we_pe_id,
    )


def copy_modification_data(cursor, old_we_pe_id: int, new_we_pe_id: int):
    """Copies Modification records (cue_tms_modification)."""
    cursor.execute(
        """
        INSERT INTO cue_tms_modification (
            type_of_doc,
            miso_we_pe_id,
            mod_scenario,
            mod_scenario_value,
            modification,
            mct_id,
            mod_auth_operation_type,
            mod_auth_amount,
            remarks,
            status,
            created_by,
            created_at,
            last_updated_at,
            last_updated_by
        )
        SELECT type_of_doc,
               :new_we_pe_id,
               mod_scenario,
               mod_scenario_value,
               modification,
               mct_id,
               mod_auth_operation_type,
               mod_auth_amount,
               NVL(remarks, 'NA'),
               status,
               NVL(created_by, 'admin'),
               CURRENT_TIMESTAMP,
               CURRENT_TIMESTAMP,
               NVL(last_updated_by, 'admin')
        FROM cue_tms_modification
        WHERE miso_we_pe_id = :old_we_pe_id
        """,
        new_we_pe_id=new_we_pe_id,
        old_we_pe_id=old_we_pe_id,
    )


def copy_inlieu_data(cursor, old_we_pe_id: int, new_we_pe_id: int):
    """Copies In-Lieu records (cue_tms_inlieu)."""
    cursor.execute(
        """
        INSERT INTO cue_tms_inlieu (
            type_of_doc,
            miso_we_pe_id,
            std_mct_id,
            inlieu_auth_value,
            inlieu_mct_id,
            condition,
            remarks,
            status,
            created_by,
            created_at,
            last_updated_at,
            last_updated_by
        )
        SELECT type_of_doc,
               :new_we_pe_id,
               std_mct_id,
               inlieu_auth_value,
               inlieu_mct_id,
               NVL(condition, 'NA'),
               NVL(remarks, 'NA'),
               status,
               NVL(created_by, 'admin'),
               CURRENT_TIMESTAMP,
               CURRENT_TIMESTAMP,
               NVL(last_updated_by, 'admin')
        FROM cue_tms_inlieu
        WHERE miso_we_pe_id = :old_we_pe_id
        """,
        new_we_pe_id=new_we_pe_id,
        old_we_pe_id=old_we_pe_id,
    )


def mark_miso_we_pe_superseded(cursor, old_miso_we_pe: str, superseded_status_id: int):
    """
    Updates the status of the superseded MISO WE/PE record to 'Superseded'
    in cue_tms_capture_title_wepe so it is removed from active Approved lists
    while keeping the record and history for audit/traceability.
    """
    if not old_miso_we_pe or not str(old_miso_we_pe).strip():
        return
    cursor.execute(
        """
        UPDATE cue_tms_capture_title_wepe
        SET status = :superseded_id,
            last_updated_at = CURRENT_TIMESTAMP,
            last_updated_by = 'admin'
        WHERE UPPER(TRIM(miso_we_pe)) = UPPER(TRIM(:old_miso))
        """,
        superseded_id=superseded_status_id,
        old_miso=str(old_miso_we_pe).strip(),
    )


def insert_capture_title(cursor, data: dict) -> int:
    new_id_var = cursor.var(int)

    cursor.execute(
        """
        INSERT INTO cue_tms_capture_title_wepe (
            type_of_doc,
            uploaded_we_pe_no,
            miso_we_pe,
            is_new_we_pe,
            superseded_doc_no,
            we_pe_title,
            effect_from,
            effect_to,
            security_classification,
            arm_service_id,
            sponsor_dte_id,
            status,
            created_by,
            remarks
        ) VALUES (
            :type_of_doc,
            :uploaded_we_pe_no,
            :miso_we_pe,
            :is_new_we_pe,
            :superseded_doc_no,
            :we_pe_title,
            TO_DATE(:effect_from, 'DD-MM-YYYY'),
            TO_DATE(:effect_to, 'DD-MM-YYYY'),
            :security_classification,
            :arm_service_id,
            :sponsor_dte_id,
            :status,
            :created_by,
            :remarks
        )
        RETURNING id INTO :new_id
        """,
        type_of_doc=data["type_of_doc"],
        uploaded_we_pe_no=data["uploaded_we_pe_no"],
        miso_we_pe=data["miso_we_pe"],
        is_new_we_pe=data["is_new_we_pe"],
        superseded_doc_no=data["superseded_doc_no"],
        we_pe_title=data["we_pe_title"],
        effect_from=data.get("effect_from"),
        effect_to=data.get("effect_to"),
        security_classification=data["security_classification"],
        arm_service_id=data["arm_service_id"],
        sponsor_dte_id=data["sponsor_dte_id"],
        status=data["status"],
        created_by=data["created_by"],
        remarks=data.get("remarks"),
        new_id=new_id_var,
    )

    return new_id_var.getvalue()[0]


def update_capture_title(cursor, record_id: int, data: dict):
    cursor.execute(
        """
        UPDATE cue_tms_capture_title_wepe
        SET type_of_doc = :type_of_doc,
            uploaded_we_pe_no = :uploaded_we_pe_no,
            miso_we_pe = :miso_we_pe,
            is_new_we_pe = :is_new_we_pe,
            superseded_doc_no = :superseded_doc_no,
            we_pe_title = :we_pe_title,
            effect_from = TO_DATE(:effect_from, 'DD-MM-YYYY'),
            effect_to = TO_DATE(:effect_to, 'DD-MM-YYYY'),
            security_classification = :security_classification,
            arm_service_id = :arm_service_id,
            sponsor_dte_id = :sponsor_dte_id,
            remarks = :remarks,
            status = :status,
            last_updated_at = CURRENT_TIMESTAMP,
            last_updated_by = :updated_by
        WHERE id = :record_id
        """,
        type_of_doc=data["type_of_doc"],
        uploaded_we_pe_no=data["uploaded_we_pe_no"],
        miso_we_pe=data["miso_we_pe"],
        is_new_we_pe=data["is_new_we_pe"],
        superseded_doc_no=data["superseded_doc_no"],
        we_pe_title=data["we_pe_title"],
        effect_from=data.get("effect_from"),
        effect_to=data.get("effect_to"),
        security_classification=data["security_classification"],
        arm_service_id=data["arm_service_id"],
        sponsor_dte_id=data["sponsor_dte_id"],
        remarks=data.get("remarks"),
        status=data["status"],
        updated_by=data["updated_by"],
        record_id=record_id,
    )
    return cursor.rowcount


def get_capture_title_by_id(cursor, record_id: int):
    cursor.execute(
        """
        SELECT c.id,
               c.type_of_doc,
               c.miso_we_pe AS miso_we_pe_no,
               c.uploaded_we_pe_no,
               c.superseded_doc_no AS superseded_we_pe_no,
               c.we_pe_title,
               TO_CHAR(c.effect_from, 'DD-MM-YYYY') AS effective_from,
               TO_CHAR(c.effect_to, 'DD-MM-YYYY') AS effective_to,
               sc.unique_code AS security_classification,
               c.arm_service_id,
               c.sponsor_dte_id,
               c.is_new_we_pe,
               st.unique_code AS status,
               c.remarks
        FROM cue_tms_capture_title_wepe c
        LEFT JOIN cue_tms_lookup sc ON c.security_classification = sc.id
        LEFT JOIN cue_tms_lookup st ON c.status = st.id AND st.domainid = 'STATUS'
        WHERE c.id = :record_id
        """,
        record_id=record_id,
    )
    columns = [col[0].lower() for col in cursor.description]
    row = cursor.fetchone()
    if row is None:
        return None
    result = dict(zip(columns, row))
    result["is_new_we_pe"] = "Yes" if result.get("is_new_we_pe") == 1 else "No"
    return result


def search_uploaded_we_pe_no(cursor, query: str):
    cursor.execute(
        """
        WITH ranked AS (
            SELECT c.id,
                   c.uploaded_we_pe_no,
                   c.we_pe_title,
                   TO_CHAR(c.effect_from, 'DD-MM-YYYY') AS effective_from,
                   TO_CHAR(c.effect_to, 'DD-MM-YYYY') AS effective_to,
                   sc.unique_code AS security_classification,
                   c.arm_service_id,
                   c.sponsor_dte_id,
                   ROW_NUMBER() OVER (
                       PARTITION BY UPPER(TRIM(c.uploaded_we_pe_no))
                       ORDER BY NVL(c.last_updated_at, c.created_at) DESC, c.id DESC
                   ) as rn
            FROM cue_tms_capture_title_wepe c
            JOIN cue_tms_lookup st
              ON c.status = st.id AND st.domainid = 'STATUS' AND st.unique_code = 'Approved'
            LEFT JOIN cue_tms_lookup sc ON c.security_classification = sc.id
            WHERE c.uploaded_we_pe_no IS NOT NULL
              AND UPPER(c.uploaded_we_pe_no) LIKE UPPER(:query) || '%'
        )
        SELECT id, uploaded_we_pe_no, we_pe_title, effective_from, effective_to,
               security_classification, arm_service_id, sponsor_dte_id
        FROM ranked
        WHERE rn = 1
        FETCH FIRST 10 ROWS ONLY
        """,
        query=query,
    )
    columns = [col[0].lower() for col in cursor.description]
    rows = cursor.fetchall()
    return [dict(zip(columns, row)) for row in rows]


def search_uploaded_we_pe_no_any_status(cursor, query: str):
    cursor.execute(
        """
        WITH ranked AS (
            SELECT c.id,
                   c.uploaded_we_pe_no,
                   c.we_pe_title,
                   TO_CHAR(c.effect_from, 'DD-MM-YYYY') AS effective_from,
                   TO_CHAR(c.effect_to, 'DD-MM-YYYY') AS effective_to,
                   sc.unique_code AS security_classification,
                   c.arm_service_id,
                   c.sponsor_dte_id,
                   ROW_NUMBER() OVER (
                       PARTITION BY UPPER(TRIM(c.uploaded_we_pe_no))
                       ORDER BY NVL(c.last_updated_at, c.created_at) DESC, c.id DESC
                   ) as rn
            FROM cue_tms_capture_title_wepe c
            LEFT JOIN cue_tms_lookup sc ON c.security_classification = sc.id
            WHERE c.uploaded_we_pe_no IS NOT NULL
              AND UPPER(c.uploaded_we_pe_no) LIKE UPPER(:query) || '%'
        )
        SELECT id, uploaded_we_pe_no, we_pe_title, effective_from, effective_to,
               security_classification, arm_service_id, sponsor_dte_id
        FROM ranked
        WHERE rn = 1
        FETCH FIRST 10 ROWS ONLY
        """,
        query=query,
    )
    columns = [col[0].lower() for col in cursor.description]
    rows = cursor.fetchall()
    return [dict(zip(columns, row)) for row in rows]


def get_capture_by_type_and_miso(cursor, type_of_doc: str, miso_we_pe: str):
    """
    Validates that a captured document exists for the exact combination of
    Type of Document AND MISO WE/PE No. Returns dict of the record if found, None otherwise.
    """
    if not type_of_doc or not miso_we_pe:
        return None
    cursor.execute(
        """
        SELECT id, type_of_doc, miso_we_pe, we_pe_title, status
        FROM cue_tms_capture_title_wepe
        WHERE UPPER(TRIM(type_of_doc)) = UPPER(TRIM(:type_of_doc))
          AND UPPER(TRIM(miso_we_pe)) = UPPER(TRIM(:miso_we_pe))
        ORDER BY id DESC
        FETCH FIRST 1 ROWS ONLY
        """,
        type_of_doc=str(type_of_doc).strip(),
        miso_we_pe=str(miso_we_pe).strip(),
    )
    cols = [c[0].lower() for c in cursor.description]
    row = cursor.fetchone()
    return dict(zip(cols, row)) if row else None


def search_miso_we_pe(cursor, query: str):
    cursor.execute(
        """
        SELECT DISTINCT miso_we_pe
        FROM cue_tms_capture_title_wepe
        WHERE miso_we_pe IS NOT NULL
          AND UPPER(miso_we_pe) LIKE UPPER(:query) || '%'
        ORDER BY miso_we_pe ASC
        FETCH FIRST 10 ROWS ONLY
        """,
        query=query,
    )
    rows = cursor.fetchall()
    return [row[0] for row in rows if row[0]]


def search_miso_we_pe_with_title(cursor, query: str, type_of_doc: str = None):
    sql = """
        WITH ranked AS (
            SELECT id, miso_we_pe, we_pe_title,
                   ROW_NUMBER() OVER (
                       PARTITION BY UPPER(TRIM(miso_we_pe))
                       ORDER BY NVL(last_updated_at, created_at) DESC, id DESC
                   ) as rn
            FROM cue_tms_capture_title_wepe
            WHERE miso_we_pe IS NOT NULL
              AND UPPER(miso_we_pe) LIKE UPPER(:query) || '%'
    """
    params = {"query": query}
    if type_of_doc and str(type_of_doc).strip():
        sql += " AND UPPER(TRIM(type_of_doc)) = UPPER(TRIM(:type_of_doc))"
        params["type_of_doc"] = str(type_of_doc).strip()

    sql += """
        )
        SELECT id, miso_we_pe, we_pe_title
        FROM ranked
        WHERE rn = 1
        FETCH FIRST 10 ROWS ONLY
    """
    cursor.execute(sql, params)
    columns = [col[0].lower() for col in cursor.description]
    rows = cursor.fetchall()
    return [dict(zip(columns, row)) for row in rows]



def search_we_pe_title(cursor, query: str):
    cursor.execute(
        """
        SELECT DISTINCT we_pe_title
        FROM cue_tms_capture_title_wepe
        WHERE UPPER(we_pe_title) LIKE '%' || UPPER(:query) || '%'
        FETCH FIRST 10 ROWS ONLY
        """,
        query=query,
    )
    rows = cursor.fetchall()
    return [{"we_pe_title": row[0]} for row in rows]


def search_we_pe_title_with_miso(cursor, query: str):
    cursor.execute(
        """
        SELECT id, miso_we_pe, we_pe_title
        FROM cue_tms_capture_title_wepe
        WHERE UPPER(we_pe_title) LIKE '%' || UPPER(:query) || '%'
        FETCH FIRST 10 ROWS ONLY
        """,
        query=query,
    )
    columns = [col[0].lower() for col in cursor.description]
    rows = cursor.fetchall()
    return [dict(zip(columns, row)) for row in rows]


def search_capture_titles(
    cursor,
    type_of_doc=None,
    miso_we_pe_no=None,
    we_pe_title=None,
    uploaded_we_pe_no=None,
    status_label=None,
    security_classification=None,
    arm_service_id=None,
    sponsor_dte_id=None,
    is_new_we_pe=None,
    superseded_we_pe_no=None,
    effective_from=None,
    effective_to=None,
    remarks=None,
):
    query = """
        SELECT c.id,
               c.type_of_doc,
               c.miso_we_pe AS miso_we_pe_no,
               c.uploaded_we_pe_no,
               c.superseded_doc_no AS superseded_we_pe_no,
               c.we_pe_title,
               TO_CHAR(c.effect_from, 'DD-MM-YYYY') AS effective_from,
               TO_CHAR(c.effect_to, 'DD-MM-YYYY') AS effective_to,
               sc.unique_code AS security_classification,
               c.arm_service_id,
               c.sponsor_dte_id,
               st.unique_code AS status,
               c.remarks,
               c.reject_type,
               c.reject_reason
        FROM cue_tms_capture_title_wepe c
        LEFT JOIN cue_tms_lookup sc ON c.security_classification = sc.id
        LEFT JOIN cue_tms_lookup st ON c.status = st.id AND st.domainid = 'STATUS'
        WHERE 1=1
    """
    params = {}
    if type_of_doc and type_of_doc.strip():
        query += " AND c.type_of_doc = :type_of_doc"
        params["type_of_doc"] = type_of_doc.strip()
    if miso_we_pe_no and miso_we_pe_no.strip():
        query += " AND UPPER(TRIM(c.miso_we_pe)) LIKE UPPER(:miso_we_pe_no) || '%'"
        params["miso_we_pe_no"] = miso_we_pe_no.strip()
    if we_pe_title and we_pe_title.strip():
        query += """ AND (
            UPPER(TRIM(c.we_pe_title)) = UPPER(TRIM(:we_pe_title))
            OR (
                NOT EXISTS (
                    SELECT 1 FROM cue_tms_capture_title_wepe x
                    WHERE UPPER(TRIM(x.we_pe_title)) = UPPER(TRIM(:we_pe_title))
                )
                AND UPPER(TRIM(c.we_pe_title)) LIKE UPPER(:we_pe_title) || '%'
            )
        )"""
        params["we_pe_title"] = we_pe_title.strip()
    if uploaded_we_pe_no and uploaded_we_pe_no.strip():
        query += " AND UPPER(TRIM(c.uploaded_we_pe_no)) LIKE UPPER(:uploaded_we_pe_no) || '%'"
        params["uploaded_we_pe_no"] = uploaded_we_pe_no.strip()
    if status_label and status_label != "All":
        query += " AND st.unique_code = :status_label"
        params["status_label"] = status_label
    if security_classification:
        # Case-insensitive for the same reason as get_lookup_id: the
        # frontend's Security Classification dropdown submits an
        # uppercased value ("CONFIDENTIAL"), not the DB's stored casing
        # ("Confidential").
        query += " AND UPPER(sc.unique_code) = UPPER(:security_classification)"
        params["security_classification"] = security_classification
    if arm_service_id:
        query += " AND c.arm_service_id = :arm_service_id"
        params["arm_service_id"] = arm_service_id
    if sponsor_dte_id:
        query += " AND c.sponsor_dte_id = :sponsor_dte_id"
        params["sponsor_dte_id"] = sponsor_dte_id
    if is_new_we_pe:
        query += " AND c.is_new_we_pe = :is_new_we_pe"
        params["is_new_we_pe"] = 1 if is_new_we_pe == "Yes" else 0
    if superseded_we_pe_no:
        query += " AND UPPER(c.superseded_doc_no) LIKE UPPER(:superseded_we_pe_no) || '%'"
        params["superseded_we_pe_no"] = superseded_we_pe_no
    if effective_from:
        query += " AND TO_CHAR(c.effect_from, 'DD-MM-YYYY') = :effective_from"
        params["effective_from"] = effective_from
    if effective_to:
        query += " AND TO_CHAR(c.effect_to, 'DD-MM-YYYY') = :effective_to"
        params["effective_to"] = effective_to
    if remarks:
        query += " AND UPPER(c.remarks) LIKE '%' || UPPER(:remarks) || '%'"
        params["remarks"] = remarks

    query += " ORDER BY NVL(c.last_updated_at, c.created_at) DESC, c.id DESC FETCH FIRST 50 ROWS ONLY"

    cursor.execute(query, params)
    columns = [col[0].lower() for col in cursor.description]
    rows = cursor.fetchall()
    return [dict(zip(columns, row)) for row in rows]


def update_capture_title_status(cursor, record_id: int, status_id: int, reject_type: str = None, reject_reason: str = None):
    cursor.execute(
        """
        UPDATE cue_tms_capture_title_wepe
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


def delete_capture_title(cursor, record_id: int):
    # Fetch miso_we_pe for string-based references (LINK_DELINK, VETTING)
    cursor.execute("SELECT miso_we_pe FROM cue_tms_capture_title_wepe WHERE id = :record_id", record_id=record_id)
    row = cursor.fetchone()
    miso_we_pe = row[0] if row else None

    # Delete dependent child records first to satisfy FK constraints
    cursor.execute("DELETE FROM cue_tms_modification WHERE miso_we_pe_id = :record_id", record_id=record_id)
    cursor.execute("DELETE FROM cue_tms_footnotes WHERE miso_we_pe_id = :record_id", record_id=record_id)
    cursor.execute("DELETE FROM cue_tms_inlieu WHERE miso_we_pe_id = :record_id", record_id=record_id)
    cursor.execute("DELETE FROM cue_tms_standard_auth_transport WHERE miso_we_pe_id = :record_id", record_id=record_id)

    if miso_we_pe:
        cursor.execute("DELETE FROM cue_tms_link_delink WHERE miso_wepe_no = :miso_we_pe", miso_we_pe=miso_we_pe)
        cursor.execute("DELETE FROM cue_we_pe_vetting WHERE miso_wepe_no = :miso_we_pe", miso_we_pe=miso_we_pe)

    cursor.execute(
        "DELETE FROM cue_tms_capture_title_wepe WHERE id = :record_id",
        record_id=record_id,
    )