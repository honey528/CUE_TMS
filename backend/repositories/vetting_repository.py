def search_for_vetting(
    cursor,
    type_of_doc=None,
    miso_we_pe_no=None,
    we_pe_title=None,
    arm_service=None,
    sponsor_directorate=None,
    search_operator="AND",
):
    """
    Lists MISO WE/PE/FE/GSL Title records available for Vetting.
    STRICT ELIGIBILITY RULE:
    Status = APPROVED AND currently linked to at least one active Unit/SUS (delink_at IS NULL) AND NOT Superseded.
    Supports AND / OR search filtering operator.
    """
    query = """
        SELECT c.id,
               c.type_of_doc,
               c.miso_we_pe AS miso_we_pe_no,
               c.we_pe_title,
               TO_CHAR(c.effect_from, 'DD-MM-YYYY') AS effective_from,
               TO_CHAR(c.effect_to, 'DD-MM-YYYY') AS effective_to,
               sc.unique_code AS security_classification,
               arm.unique_code AS arm_service,
               spon.unique_code AS sponsor_directorate,
               v.vetted_by,
               CASE WHEN v.id IS NOT NULL THEN 'Vetted' ELSE 'Pending' END AS vetting_status
        FROM cue_tms_capture_title_wepe c
        JOIN cue_tms_lookup st ON c.status = st.id AND st.domainid = 'STATUS'
        LEFT JOIN cue_we_pe_vetting v ON v.miso_wepe_no = c.miso_we_pe
        LEFT JOIN cue_tms_lookup sc ON c.security_classification = sc.id
        LEFT JOIN cue_tms_lookup arm ON c.arm_service_id = arm.id
        LEFT JOIN cue_tms_lookup spon ON c.sponsor_dte_id = spon.id
        WHERE UPPER(st.unique_code) = 'APPROVED'
          AND EXISTS (
              SELECT 1 FROM cue_tms_link_delink l
              LEFT JOIN cue_tms_lookup lst ON l.status = lst.id AND lst.domainid = 'STATUS'
              WHERE UPPER(TRIM(l.miso_wepe_no)) = UPPER(TRIM(c.miso_we_pe))
                AND l.delink_at IS NULL
                AND (lst.unique_code IS NULL OR UPPER(lst.unique_code) != 'REJECTED')
          )
    """

    filter_clauses = []
    params = {}

    if type_of_doc and str(type_of_doc).strip():
        filter_clauses.append("UPPER(TRIM(c.type_of_doc)) = UPPER(TRIM(:type_of_doc))")
        params["type_of_doc"] = str(type_of_doc).strip()

    if miso_we_pe_no and str(miso_we_pe_no).strip():
        filter_clauses.append("UPPER(TRIM(c.miso_we_pe)) LIKE UPPER(:miso_we_pe_no) || '%'")
        params["miso_we_pe_no"] = str(miso_we_pe_no).strip()

    if we_pe_title and str(we_pe_title).strip():
        filter_clauses.append("UPPER(TRIM(c.we_pe_title)) LIKE '%' || UPPER(:we_pe_title) || '%'")
        params["we_pe_title"] = str(we_pe_title).strip()

    if arm_service and str(arm_service).strip():
        filter_clauses.append("UPPER(TRIM(arm.unique_code)) = UPPER(TRIM(:arm_service))")
        params["arm_service"] = str(arm_service).strip()

    if sponsor_directorate and str(sponsor_directorate).strip():
        filter_clauses.append("UPPER(TRIM(spon.unique_code)) = UPPER(TRIM(:sponsor_directorate))")
        params["sponsor_directorate"] = str(sponsor_directorate).strip()

    if filter_clauses:
        join_op = " OR " if (search_operator or "").upper() == "OR" else " AND "
        query += f" AND ({join_op.join(filter_clauses)})"

    query += " ORDER BY c.id DESC FETCH FIRST 50 ROWS ONLY"

    cursor.execute(query, params)
    columns = [col[0].lower() for col in cursor.description]
    rows = cursor.fetchall()
    return [dict(zip(columns, row)) for row in rows]


def insert_vetting(cursor, miso_wepe_no: str, document_type: str, vetting_type: str, vetted_by: str) -> int:
    new_id_var = cursor.var(int)
    cursor.execute(
        """
        INSERT INTO cue_we_pe_vetting (
            miso_wepe_no,
            document_type,
            vetted_by,
            type
        ) VALUES (
            :miso_wepe_no,
            :document_type,
            :vetted_by,
            :vetting_type
        )
        RETURNING id INTO :new_id
        """,
        miso_wepe_no=miso_wepe_no,
        document_type=document_type,
        vetted_by=vetted_by,
        vetting_type=vetting_type,
        new_id=new_id_var,
    )
    return new_id_var.getvalue()[0]
