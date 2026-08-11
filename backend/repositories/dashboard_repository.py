"""
Aggregation queries for the app-wide Dashboard. Every query here reuses the
exact same table/column names and join patterns already confirmed and used
throughout the other repositories (status resolved via
`cue_tms_lookup.unique_code` where `domainid = 'STATUS'`) - nothing new is
assumed about the schema.

Deliberately NOT queried: any "created_at"/timestamp column on
cue_tms_standard_auth_transport, cue_tms_modification, cue_tms_footnotes,
cue_tms_inlieu, or cue_we_pe_vetting - none of those have a confirmed
timestamp column (same reasoning as vetting_repository's "Vetted On" being
left as "-"). Recency is only ever shown where a real timestamp exists
(cue_tms_link_delink.created_at) or approximated via `id DESC`, which is
labelled as such wherever it's used.
"""

# (table, status-count function name) pairs share this exact shape, so a
# single helper builds the query for all of them instead of repeating it.
_STATUS_COUNT_TABLES = {
    "capture_title": "cue_tms_capture_title_wepe",
    "standard_auth": "cue_tms_standard_auth_transport",
    "transport_modification": "cue_tms_modification",
    "inc_dec_notes": "cue_tms_footnotes",
    "in_lieu": "cue_tms_inlieu",
    "link_delink": "cue_tms_link_delink",
}


def get_status_counts(cursor, module_key: str):
    """
    Returns [{"status": "Pending", "count": 4}, ...] for one module table,
    grouped by its resolved STATUS label. A row whose status id doesn't
    resolve to any cue_tms_lookup entry (shouldn't happen, but the join is
    a LEFT JOIN so it's possible) is grouped under a literal "Unknown"
    label rather than silently dropped from the total.
    """
    table = _STATUS_COUNT_TABLES[module_key]
    cursor.execute(
        f"""
        SELECT NVL(st.unique_code, 'Unknown') AS status_label, COUNT(*) AS cnt
        FROM {table} t
        LEFT JOIN cue_tms_lookup st ON t.status = st.id AND st.domainid = 'STATUS'
        GROUP BY st.unique_code
        """
    )
    return [{"status": row[0], "count": row[1]} for row in cursor.fetchall()]


def get_all_module_status_counts(cursor):
    return {key: get_status_counts(cursor, key) for key in _STATUS_COUNT_TABLES}


def get_type_of_doc_breakdown(cursor):
    """How many captured WE/PE Titles exist per Type of Document (WE/PE/FE/GSL)."""
    cursor.execute(
        """
        SELECT NVL(type_of_doc, 'Unspecified') AS doc_type, COUNT(*) AS cnt
        FROM cue_tms_capture_title_wepe
        GROUP BY type_of_doc
        ORDER BY cnt DESC
        """
    )
    return [{"type_of_doc": row[0], "count": row[1]} for row in cursor.fetchall()]


def get_vetting_totals(cursor):
    """
    cue_we_pe_vetting has no status workflow (it's a simple log of vetting
    actions, confirmed columns: id, miso_wepe_no, document_type, vetted_by,
    type) - so "vetted" here means "has at least one vetting record",
    distinct from the count of vetting actions themselves (a title can be
    vetted more than once, e.g. once for Standard and once for In Lieu).
    """
    cursor.execute("SELECT COUNT(DISTINCT miso_wepe_no) FROM cue_we_pe_vetting")
    titles_vetted = cursor.fetchone()[0]
    cursor.execute("SELECT COUNT(*) FROM cue_we_pe_vetting")
    total_actions = cursor.fetchone()[0]
    return {"titles_vetted": titles_vetted, "total_vetting_actions": total_actions}


def get_recent_capture_titles(cursor, limit: int = 6):
    """
    Most recently *created* WE/PE Titles. cue_tms_capture_title_wepe has no
    confirmed created_at column, so `id DESC` is used as the recency proxy
    (ids are assigned sequentially on insert) - callers should treat this
    as "most recently added", not an exact timestamp ordering.
    """
    cursor.execute(
        f"""
        SELECT c.id, c.type_of_doc, c.miso_we_pe, c.we_pe_title, NVL(st.unique_code, 'Unknown') AS status
        FROM cue_tms_capture_title_wepe c
        LEFT JOIN cue_tms_lookup st ON c.status = st.id AND st.domainid = 'STATUS'
        ORDER BY c.id DESC
        FETCH FIRST {int(limit)} ROWS ONLY
        """
    )
    columns = ["id", "type_of_doc", "miso_we_pe_no", "we_pe_title", "status"]
    return [dict(zip(columns, row)) for row in cursor.fetchall()]


def get_recent_links(cursor, limit: int = 6):
    """
    cue_tms_link_delink DOES have a confirmed created_at column, so this
    one is genuinely chronological (not an id-based approximation).
    """
    cursor.execute(
        f"""
        SELECT l.id, l.sus_no, l.miso_wepe_no AS miso_we_pe_no, c.we_pe_title,
               NVL(st.unique_code, 'Unknown') AS status, l.created_at
        FROM cue_tms_link_delink l
        LEFT JOIN cue_tms_capture_title_wepe c ON c.miso_we_pe = l.miso_wepe_no
        LEFT JOIN cue_tms_lookup st ON l.status = st.id AND st.domainid = 'STATUS'
        ORDER BY l.created_at DESC
        FETCH FIRST {int(limit)} ROWS ONLY
        """
    )
    columns = ["id", "sus_no", "miso_we_pe_no", "we_pe_title", "status", "created_at"]
    rows = []
    for row in cursor.fetchall():
        record = dict(zip(columns, row))
        # oracledb returns a datetime - isoformat() so it's a plain
        # JSON-safe string by the time it reaches the response model.
        if record["created_at"] is not None:
            record["created_at"] = record["created_at"].isoformat()
        rows.append(record)
    return rows
