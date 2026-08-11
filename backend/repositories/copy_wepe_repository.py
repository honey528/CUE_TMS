def search_existing_records(cursor, query: str):
    """
    Autocomplete source for 'Existing WE/PE No' — only APPROVED records
    can be copied from, per business rule.
    """
    cursor.execute(
        """
        SELECT c.id,
               c.miso_we_pe AS existing_we_pe_no,
               c.uploaded_we_pe_no,
               c.superseded_doc_no,
               c.we_pe_title,
               TO_CHAR(c.letter_date, 'DD-MM-YYYY') AS letter_date,
               TO_CHAR(c.effect_from, 'DD-MM-YYYY') AS effective_from,
               TO_CHAR(c.effect_to, 'DD-MM-YYYY') AS effective_to,
               sc.unique_code AS security_classification,
               c.arm_service_id,
               c.sponsor_dte_id
        FROM cue_tms_capture_title_wepe c
        JOIN cue_tms_lookup st
          ON c.status = st.id AND st.domainid = 'STATUS' AND st.unique_code = 'Approved'
        LEFT JOIN cue_tms_lookup sc
          ON c.security_classification = sc.id
        WHERE UPPER(c.miso_we_pe) LIKE UPPER(:query) || '%'
        FETCH FIRST 10 ROWS ONLY
        """,
        query=query,
    )
    columns = [col[0].lower() for col in cursor.description]
    rows = cursor.fetchall()
    return [dict(zip(columns, row)) for row in rows]


def get_source_record(cursor, existing_we_pe_no: str):
    """
    Fetches the full source row (must be Approved) to copy from when
    actually saving — never trusts data sent from the frontend for this.
    """
    cursor.execute(
        """
        SELECT c.id,
               c.type_of_doc,
               c.miso_we_pe,
               c.we_pe_title,
               c.effect_from,
               c.effect_to,
               c.security_classification,
               c.arm_service_id,
               c.sponsor_dte_id,
               c.letter_date
        FROM cue_tms_capture_title_wepe c
        JOIN cue_tms_lookup st
          ON c.status = st.id AND st.domainid = 'STATUS' AND st.unique_code = 'Approved'
        WHERE c.miso_we_pe = :existing_we_pe_no
        FETCH FIRST 1 ROWS ONLY
        """,
        existing_we_pe_no=existing_we_pe_no,
    )
    columns = [col[0].lower() for col in cursor.description]
    row = cursor.fetchone()
    return dict(zip(columns, row)) if row else None


def insert_copy(cursor, data: dict) -> int:
    new_id_var = cursor.var(int)
    cursor.execute(
        """
        INSERT INTO cue_tms_capture_title_wepe (
            type_of_doc,
            miso_we_pe,
            is_new_we_pe,
            superseded_doc_no,
            we_pe_title,
            effect_from,
            effect_to,
            security_classification,
            arm_service_id,
            sponsor_dte_id,
            letter_date,
            status,
            created_by
        ) VALUES (
            :type_of_doc,
            :miso_we_pe,
            0,
            :superseded_doc_no,
            :we_pe_title,
            :effect_from,
            :effect_to,
            :security_classification,
            :arm_service_id,
            :sponsor_dte_id,
            :letter_date,
            :status,
            :created_by
        )
        RETURNING id INTO :new_id
        """,
        type_of_doc=data["type_of_doc"],
        miso_we_pe=data["miso_we_pe"],
        superseded_doc_no=data["superseded_doc_no"],
        we_pe_title=data["we_pe_title"],
        effect_from=data["effect_from"],
        effect_to=data["effect_to"],
        security_classification=data["security_classification"],
        arm_service_id=data["arm_service_id"],
        sponsor_dte_id=data["sponsor_dte_id"],
        letter_date=data["letter_date"],
        status=data["status"],
        created_by=data["created_by"],
        new_id=new_id_var,
    )
    return new_id_var.getvalue()[0]


def search_copies(cursor, type_of_doc=None, miso_we_pe_no=None, we_pe_title=None, status_label=None):
    """
    Lists only records that ARE copies — identified by having a
    superseded_doc_no set (a genuinely new/original title never has one).
    """
    query = """
        SELECT c.id,
               c.type_of_doc,
               c.miso_we_pe AS new_we_pe_no,
               c.superseded_doc_no AS existing_we_pe_no,
               c.we_pe_title,
               st.unique_code AS status
        FROM cue_tms_capture_title_wepe c
        LEFT JOIN cue_tms_lookup st ON c.status = st.id AND st.domainid = 'STATUS'
        WHERE c.superseded_doc_no IS NOT NULL
    """
    params = {}
    if type_of_doc:
        query += " AND c.type_of_doc = :type_of_doc"
        params["type_of_doc"] = type_of_doc
    if miso_we_pe_no:
        query += " AND UPPER(c.miso_we_pe) LIKE UPPER(:miso_we_pe_no) || '%'"
        params["miso_we_pe_no"] = miso_we_pe_no
    if we_pe_title:
        query += " AND UPPER(c.we_pe_title) LIKE '%' || UPPER(:we_pe_title) || '%'"
        params["we_pe_title"] = we_pe_title
    if status_label and status_label != "All":
        query += " AND st.unique_code = :status_label"
        params["status_label"] = status_label

    query += " ORDER BY c.id DESC FETCH FIRST 50 ROWS ONLY"

    cursor.execute(query, params)
    columns = [col[0].lower() for col in cursor.description]
    rows = cursor.fetchall()
    return [dict(zip(columns, row)) for row in rows]