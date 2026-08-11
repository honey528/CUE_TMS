from repositories.capture_title_repository import _prepare_like_term


def insert_link(cursor, data: dict) -> int:
    new_id_var = cursor.var(int)
    cursor.execute(
        """
        INSERT INTO cue_tms_link_delink (
            sus_no,
            type_of_doc,
            miso_wepe_no,
            remarks,
            status,
            created_by
        ) VALUES (
            :sus_no,
            :type_of_doc,
            :miso_wepe_no,
            :remarks,
            :status,
            :created_by
        )
        RETURNING id INTO :new_id
        """,
        sus_no=data["sus_no"],
        type_of_doc=data["type_of_doc"],
        miso_wepe_no=data["miso_wepe_no"],
        remarks=data["remarks"],
        status=data["status"],
        created_by=data["created_by"],
        new_id=new_id_var,
    )
    return new_id_var.getvalue()[0]


def get_link_by_id(cursor, record_id: int):
    """
    Fetches a single link record with resolved WE/PE Title (best-effort -
    cue_tms_link_delink stores miso_wepe_no as plain text, not an FK, so
    this is a join-by-value against cue_tms_capture_title_wepe purely for
    display) and status label.
    """
    cursor.execute(
        """
        SELECT l.id,
               l.sus_no,
               l.type_of_doc,
               l.miso_wepe_no AS miso_we_pe_no,
               c.we_pe_title,
               l.remarks,
               st.unique_code AS status,
               l.created_at,
               l.delink_at,
               l.delink_by
        FROM cue_tms_link_delink l
        LEFT JOIN cue_tms_capture_title_wepe c ON c.miso_we_pe = l.miso_wepe_no
        LEFT JOIN cue_tms_lookup st ON l.status = st.id AND st.domainid = 'STATUS'
        WHERE l.id = :record_id
        """,
        record_id=record_id,
    )
    columns = [col[0].lower() for col in cursor.description]
    row = cursor.fetchone()
    return dict(zip(columns, row)) if row else None


def search_links(cursor, sus_no=None, type_of_doc=None, miso_we_pe_no=None, status_label=None):
    query = """
        SELECT l.id,
               l.sus_no,
               l.type_of_doc,
               l.miso_wepe_no AS miso_we_pe_no,
               c.we_pe_title,
               l.remarks,
               st.unique_code AS status,
               l.created_at,
               l.delink_at,
               l.delink_by
        FROM cue_tms_link_delink l
        LEFT JOIN cue_tms_capture_title_wepe c ON c.miso_we_pe = l.miso_wepe_no
        LEFT JOIN cue_tms_lookup st ON l.status = st.id AND st.domainid = 'STATUS'
        WHERE 1=1
    """
    params = {}
    if sus_no:
        query += " AND UPPER(TRIM(l.sus_no)) LIKE '%' || UPPER(:sus_no) || '%' ESCAPE '\\'"
        params["sus_no"] = _prepare_like_term(sus_no)
    if type_of_doc:
        query += " AND UPPER(l.type_of_doc) = UPPER(:type_of_doc)"
        params["type_of_doc"] = type_of_doc
    if miso_we_pe_no:
        query += " AND UPPER(TRIM(l.miso_wepe_no)) LIKE '%' || UPPER(:miso_we_pe_no) || '%' ESCAPE '\\'"
        params["miso_we_pe_no"] = _prepare_like_term(miso_we_pe_no)
    if status_label and status_label != "All":
        query += " AND UPPER(st.unique_code) = UPPER(:status_label)"
        params["status_label"] = status_label

    query += " ORDER BY NVL(l.delink_at, l.created_at) DESC, l.id DESC FETCH FIRST 50 ROWS ONLY"

    cursor.execute(query, params)
    columns = [col[0].lower() for col in cursor.description]
    rows = cursor.fetchall()
    return [dict(zip(columns, row)) for row in rows]


def update_link(cursor, record_id: int, data: dict):
    """
    Lets a Pending/Rejected record's own fields (SUS No, Type of Document,
    MISO WE/PE No, Remarks) be corrected before it's approved - status is
    deliberately untouched here (Approve/Reject/Delink each own that via
    update_status/delink above).
    """
    cursor.execute(
        """
        UPDATE cue_tms_link_delink
        SET sus_no = :sus_no,
            type_of_doc = :type_of_doc,
            miso_wepe_no = :miso_wepe_no,
            remarks = :remarks
        WHERE id = :record_id
        """,
        sus_no=data["sus_no"],
        type_of_doc=data["type_of_doc"],
        miso_wepe_no=data["miso_wepe_no"],
        remarks=data["remarks"],
        record_id=record_id,
    )
    return cursor.rowcount


def update_status(cursor, record_id: int, status_id: int):
    # Used for both Approve and Reject - cue_tms_link_delink has no
    # reject_remarks/reject_letter_no/last_updated_at column (confirmed via
    # DESCRIBE - its only columns are id, sus_no, type_of_doc, miso_wepe_no,
    # remarks, created_by, created_at, delink_at, delink_by, status), so
    # unlike the other modules' update_status, there's nothing extra to
    # touch beyond the status itself.
    cursor.execute(
        """
        UPDATE cue_tms_link_delink
        SET status = :status_id
        WHERE id = :record_id
        """,
        status_id=status_id,
        record_id=record_id,
    )
    return cursor.rowcount


def delink(cursor, record_id: int, pending_status_id: int, delink_by: str):
    """
    Delinking never deletes the row (and never touches the MISO WE/PE's own
    Standard Auth/Inc-Dec/Modification/In-Lieu records - this table has no
    relationship to them beyond storing the same miso_wepe_no text) - it
    resets status back to Pending and stamps delink_at/delink_by, so the
    same row is immediately available to be linked (re-approved) again per
    the business rule.
    """
    cursor.execute(
        """
        UPDATE cue_tms_link_delink
        SET status = :pending_status_id,
            delink_at = CURRENT_TIMESTAMP,
            delink_by = :delink_by
        WHERE id = :record_id
        """,
        pending_status_id=pending_status_id,
        delink_by=delink_by,
        record_id=record_id,
    )
    return cursor.rowcount


def delete_link(cursor, record_id: int):
    cursor.execute(
        "DELETE FROM cue_tms_link_delink WHERE id = :record_id",
        record_id=record_id,
    )


def deactivate_active_links_for_sus(cursor, sus_no: str, delink_by: str):
    """
    Deactivates (stamps delink_at) any existing active link record for the given
    SUS No so a new link record can be inserted without violating UX_LINK_ACTIVE_UNIT.
    """
    cursor.execute(
        """
        UPDATE cue_tms_link_delink
        SET delink_at = CURRENT_TIMESTAMP,
            delink_by = :delink_by
        WHERE UPPER(TRIM(sus_no)) = UPPER(TRIM(:sus_no))
          AND delink_at IS NULL
        """,
        sus_no=sus_no,
        delink_by=delink_by,
    )
    return cursor.rowcount



# ===========================================================================
# cue_tms_link_delink_detail  –  detail-row functions
# ===========================================================================

def check_footnote_exists(cursor, footnote_id: int) -> bool:
    """Returns True if a row exists in cue_tms_footnotes for the given ID."""
    cursor.execute(
        "SELECT 1 FROM cue_tms_footnotes WHERE id = :fid FETCH FIRST 1 ROWS ONLY",
        fid=footnote_id,
    )
    return cursor.fetchone() is not None


def check_modification_exists(cursor, modification_id: int) -> bool:
    """Returns True if a row exists in cue_tms_modification for the given ID."""
    cursor.execute(
        "SELECT 1 FROM cue_tms_modification WHERE id = :mid FETCH FIRST 1 ROWS ONLY",
        mid=modification_id,
    )
    return cursor.fetchone() is not None


def check_inlieu_exists(cursor, inlieu_id: int) -> bool:
    """Returns True if a row exists in cue_tms_inlieu for the given ID."""
    cursor.execute(
        "SELECT 1 FROM cue_tms_inlieu WHERE id = :iid FETCH FIRST 1 ROWS ONLY",
        iid=inlieu_id,
    )
    return cursor.fetchone() is not None


def get_footnote_status(cursor, footnote_id: int) -> str | None:
    """Returns the unique_code (e.g. 'Approved') from cue_tms_lookup for a footnote."""
    cursor.execute(
        """
        SELECT st.unique_code
        FROM cue_tms_footnotes f
        LEFT JOIN cue_tms_lookup st ON f.status = st.id AND st.domainid = 'STATUS'
        WHERE f.id = :fid
        """,
        fid=footnote_id,
    )
    row = cursor.fetchone()
    return row[0] if row else None


def get_modification_status(cursor, modification_id: int) -> str | None:
    """Returns the unique_code (e.g. 'Approved') for a modification record."""
    cursor.execute(
        """
        SELECT st.unique_code
        FROM cue_tms_modification m
        LEFT JOIN cue_tms_lookup st ON m.status = st.id AND st.domainid = 'STATUS'
        WHERE m.id = :mid
        """,
        mid=modification_id,
    )
    row = cursor.fetchone()
    return row[0] if row else None


def get_inlieu_status(cursor, inlieu_id: int) -> str | None:
    """Returns the unique_code (e.g. 'Approved') for an in-lieu record."""
    cursor.execute(
        """
        SELECT st.unique_code
        FROM cue_tms_inlieu i
        LEFT JOIN cue_tms_lookup st ON i.status = st.id AND st.domainid = 'STATUS'
        WHERE i.id = :iid
        """,
        iid=inlieu_id,
    )
    row = cursor.fetchone()
    return row[0] if row else None


def check_detail_duplicate(
    cursor,
    link_delink_id: int,
    footnote_id: int = None,
    modification_id: int = None,
    inlieu_id: int = None,
) -> bool:
    """
    Returns True if this exact combination already exists in
    cue_tms_link_delink_detail.  Only one of the three reference IDs
    should be non-None per call (polymorphic row design).
    """
    if footnote_id is not None:
        cursor.execute(
            """
            SELECT 1 FROM cue_tms_link_delink_detail
            WHERE link_delink_id = :ldid AND footnote_id = :fid
            FETCH FIRST 1 ROWS ONLY
            """,
            ldid=link_delink_id,
            fid=footnote_id,
        )
    elif modification_id is not None:
        cursor.execute(
            """
            SELECT 1 FROM cue_tms_link_delink_detail
            WHERE link_delink_id = :ldid AND modification_id = :mid
            FETCH FIRST 1 ROWS ONLY
            """,
            ldid=link_delink_id,
            mid=modification_id,
        )
    elif inlieu_id is not None:
        cursor.execute(
            """
            SELECT 1 FROM cue_tms_link_delink_detail
            WHERE link_delink_id = :ldid AND inlieu_id = :iid
            FETCH FIRST 1 ROWS ONLY
            """,
            ldid=link_delink_id,
            iid=inlieu_id,
        )
    else:
        return False
    return cursor.fetchone() is not None


def insert_detail(
    cursor,
    link_delink_id: int,
    created_by: str,
    footnote_id: int = None,
    modification_id: int = None,
    inlieu_id: int = None,
) -> int:
    """
    Inserts one polymorphic detail row into cue_tms_link_delink_detail.
    Exactly one of footnote_id / modification_id / inlieu_id should be
    provided; the others are NULL, matching the polymorphic design.
    Returns the generated row ID.
    """
    new_id_var = cursor.var(int)
    cursor.execute(
        """
        INSERT INTO cue_tms_link_delink_detail (
            link_delink_id,
            footnote_id,
            modification_id,
            inlieu_id,
            created_by
        ) VALUES (
            :link_delink_id,
            :footnote_id,
            :modification_id,
            :inlieu_id,
            :created_by
        )
        RETURNING id INTO :new_id
        """,
        link_delink_id=link_delink_id,
        footnote_id=footnote_id,
        modification_id=modification_id,
        inlieu_id=inlieu_id,
        created_by=created_by,
        new_id=new_id_var,
    )
    return new_id_var.getvalue()[0]


def get_details_by_link_delink_id(cursor, link_delink_id: int) -> dict:
    """
    Returns all detail rows for the given parent, enriched with human-readable labels,
    vehicle details, authorization values, and status.
    Results are pre-grouped into four lists: standard_auth / footnotes / modifications / inlieu.
    """
    # ---- Standard Auth rows (fetched by MISO WE/PE No from the parent link record) ----
    # Step 1: get the miso_wepe_no text from the parent link record
    cursor.execute(
        "SELECT miso_wepe_no FROM cue_tms_link_delink WHERE id = :ldid",
        ldid=link_delink_id,
    )
    parent_row = cursor.fetchone()
    parent_miso = parent_row[0] if parent_row else None

    if parent_miso:
        cursor.execute(
            """
            SELECT sat.id                           AS detail_id,
                   sat.id                           AS standard_auth_id,
                   COALESCE(m.mct_no, sat.mct_id)   AS mct_no,
                   sat.veh_nomenclature,
                   sat.authorisation,
                   st.unique_code                   AS status
            FROM cue_tms_standard_auth_transport sat
            JOIN cue_tms_capture_title_wepe c
                   ON sat.miso_we_pe_id = c.id
                  AND UPPER(TRIM(c.miso_we_pe)) = UPPER(TRIM(:miso_wepe_no))
            LEFT JOIN cue_tms_mct_main_master m
                   ON (sat.mct_id = m.id OR UPPER(TRIM(sat.mct_id)) = UPPER(TRIM(m.mct_no)))
            LEFT JOIN cue_tms_lookup st
                   ON sat.status = st.id AND st.domainid = 'STATUS'
            WHERE UPPER(st.unique_code) = 'APPROVED'
            ORDER BY sat.id
            """,
            miso_wepe_no=str(parent_miso).strip(),
        )
        cols = [c[0].lower() for c in cursor.description]
        standard_auth_rows = [dict(zip(cols, r)) for r in cursor.fetchall()]
    else:
        standard_auth_rows = []

    # ---- Footnote rows ----
    cursor.execute(
        """
        SELECT d.id                             AS detail_id,
               f.id                             AS footnote_id,
               f.notes_scenario,
               f.notes_scenario_value,
               f.notes_auth_type,
               f.notes_auth_value,
               f.gen_notes_cond,
               COALESCE(m.mct_no, f.mct_id)     AS mct_no,
               COALESCE(m.veh_nomenclature, sat.veh_nomenclature) AS veh_nomenclature,
               NVL(sat.authorisation, 0)        AS base_authorisation,
               st.unique_code                   AS status,
               d.created_by,
               TO_CHAR(d.created_at, 'YYYY-MM-DD HH24:MI:SS') AS created_at
        FROM cue_tms_link_delink_detail d
        JOIN cue_tms_footnotes f ON d.footnote_id = f.id
        LEFT JOIN cue_tms_mct_main_master m ON (f.mct_id = m.id OR UPPER(TRIM(f.mct_id)) = UPPER(TRIM(m.mct_no)))
        LEFT JOIN cue_tms_standard_auth_transport sat ON sat.miso_we_pe_id = f.miso_we_pe_id
             AND (sat.mct_id = f.mct_id OR UPPER(TRIM(sat.mct_id)) = UPPER(TRIM(f.mct_id)) OR sat.mct_id = m.id OR UPPER(TRIM(sat.mct_id)) = UPPER(TRIM(m.mct_no)))
        LEFT JOIN cue_tms_lookup st ON f.status = st.id AND st.domainid = 'STATUS'
        WHERE d.link_delink_id = :ldid
          AND d.footnote_id IS NOT NULL
        ORDER BY d.id
        """,
        ldid=link_delink_id,
    )
    cols = [c[0].lower() for c in cursor.description]
    footnote_rows = [dict(zip(cols, r)) for r in cursor.fetchall()]

    # ---- Modification rows ----
    cursor.execute(
        """
        SELECT d.id                             AS detail_id,
               m.id                             AS modification_id,
               m.modification,
               m.mod_scenario,
               m.mod_scenario_value,
               m.mod_auth_operation_type,
               m.mod_auth_amount,
               COALESCE(mm.mct_no, m.mct_id)   AS mct_no,
               COALESCE(mm.veh_nomenclature, sat.veh_nomenclature) AS veh_nomenclature,
               NVL(sat.authorisation, 0)        AS base_authorisation,
               st.unique_code                   AS status,
               d.created_by,
               TO_CHAR(d.created_at, 'YYYY-MM-DD HH24:MI:SS') AS created_at
        FROM cue_tms_link_delink_detail d
        JOIN cue_tms_modification m ON d.modification_id = m.id
        LEFT JOIN cue_tms_mct_main_master mm ON (m.mct_id = mm.id OR UPPER(TRIM(m.mct_id)) = UPPER(TRIM(mm.mct_no)))
        LEFT JOIN cue_tms_standard_auth_transport sat ON sat.miso_we_pe_id = m.miso_we_pe_id
             AND (sat.mct_id = m.mct_id OR UPPER(TRIM(sat.mct_id)) = UPPER(TRIM(m.mct_id)) OR sat.mct_id = mm.id OR UPPER(TRIM(sat.mct_id)) = UPPER(TRIM(mm.mct_no)))
        LEFT JOIN cue_tms_lookup st ON m.status = st.id AND st.domainid = 'STATUS'
        WHERE d.link_delink_id = :ldid
          AND d.modification_id IS NOT NULL
        ORDER BY d.id
        """,
        ldid=link_delink_id,
    )
    cols = [c[0].lower() for c in cursor.description]
    modification_rows = [dict(zip(cols, r)) for r in cursor.fetchall()]


    # ---- In-Lieu rows ----
    cursor.execute(
        """
        SELECT d.id                             AS detail_id,
               i.id                             AS inlieu_id,
               i.inlieu_auth_value,
               i.condition,
               COALESCE(sm.mct_no, sat.mct_id, TO_CHAR(i.std_mct_id)) AS std_mct_no,
               COALESCE(sm.veh_nomenclature, sat.veh_nomenclature)   AS std_veh_nomenclature,
               COALESCE(im.mct_no, TO_CHAR(i.inlieu_mct_id))           AS inlieu_mct_no,
               COALESCE(im.veh_nomenclature, 'In-Lieu Vehicle')        AS inlieu_veh_nomenclature,
               st.unique_code                                         AS status,
               d.created_by,
               TO_CHAR(d.created_at, 'YYYY-MM-DD HH24:MI:SS')        AS created_at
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
        WHERE d.link_delink_id = :ldid
          AND d.inlieu_id IS NOT NULL
        ORDER BY d.id
        """,
        ldid=link_delink_id,
    )
    cols = [c[0].lower() for c in cursor.description]
    inlieu_rows = [dict(zip(cols, r)) for r in cursor.fetchall()]


    return {
        "link_delink_id": link_delink_id,
        "standard_auth": standard_auth_rows,
        "footnotes": footnote_rows,
        "modifications": modification_rows,
        "inlieu": inlieu_rows,
    }



def get_detail_row(cursor, detail_id: int, link_delink_id: int) -> dict | None:
    """
    Fetches one detail row and confirms it belongs to the given
    link_delink_id (security: prevent cross-resource access).
    """
    cursor.execute(
        """
        SELECT id, link_delink_id, footnote_id, modification_id, inlieu_id,
               created_by,
               TO_CHAR(created_at, 'YYYY-MM-DD HH24:MI:SS') AS created_at
        FROM cue_tms_link_delink_detail
        WHERE id = :detail_id AND link_delink_id = :ldid
        """,
        detail_id=detail_id,
        ldid=link_delink_id,
    )
    cols = [c[0].lower() for c in cursor.description]
    row = cursor.fetchone()
    return dict(zip(cols, row)) if row else None


def delete_detail_row(cursor, detail_id: int):
    """Physically removes one detail row by primary key."""
    cursor.execute(
        "DELETE FROM cue_tms_link_delink_detail WHERE id = :detail_id",
        detail_id=detail_id,
    )
    return cursor.rowcount
