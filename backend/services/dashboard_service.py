from database.connection import get_connection
from repositories.dashboard_repository import (
    get_all_module_status_counts,
    get_type_of_doc_breakdown,
    get_vetting_totals,
    get_recent_capture_titles,
    get_recent_links,
)

MODULE_LABELS = {
    "capture_title": "Capture WE/PE Title",
    "standard_auth": "Standard Authorization",
    "transport_modification": "Authorization Under Modification",
    "inc_dec_notes": "Incr/Decr General Notes",
    "in_lieu": "In Lieu General Notes",
    "link_delink": "Link/De-Link SUS No",
}


def _normalise(status_rows):
    """
    Turns [{"status": "Pending", "count": 4}, ...] into a fixed shape with
    pending/approved/rejected always present (defaulting to 0) plus a
    catch-all "other" bucket for anything that isn't one of those three
    (e.g. a status label this dashboard doesn't know about yet) - so a
    stat card never silently drops a record from its total.
    """
    bucket = {"pending": 0, "approved": 0, "rejected": 0, "other": 0}
    for row in status_rows:
        label = (row["status"] or "").strip().lower()
        if label in bucket:
            bucket[label] += row["count"]
        else:
            bucket["other"] += row["count"]
    bucket["total"] = sum(bucket.values())
    return bucket


def get_dashboard_summary():
    connection = get_connection()
    try:
        cursor = connection.cursor()

        raw_module_counts = get_all_module_status_counts(cursor)
        modules = [
            {
                "key": key,
                "label": MODULE_LABELS[key],
                **_normalise(rows),
            }
            for key, rows in raw_module_counts.items()
        ]

        type_of_doc_breakdown = get_type_of_doc_breakdown(cursor)
        vetting = get_vetting_totals(cursor)
        recent_titles = get_recent_capture_titles(cursor, limit=6)
        recent_links = get_recent_links(cursor, limit=6)

        cursor.close()

        # A couple of headline numbers the dashboard's hero cards read
        # directly, computed from the same per-module totals so they can
        # never drift out of sync with what the cards below show.
        total_titles = next((m["total"] for m in modules if m["key"] == "capture_title"), 0)
        total_pending_all = sum(m["pending"] for m in modules)
        total_approved_all = sum(m["approved"] for m in modules)
        total_rejected_all = sum(m["rejected"] for m in modules)

        return {
            "headline": {
                "total_titles": total_titles,
                "total_pending": total_pending_all,
                "total_approved": total_approved_all,
                "total_rejected": total_rejected_all,
                "titles_vetted": vetting["titles_vetted"],
            },
            "modules": modules,
            "type_of_doc_breakdown": type_of_doc_breakdown,
            "vetting": vetting,
            "recent_titles": recent_titles,
            "recent_links": recent_links,
        }
    finally:
        connection.close()
