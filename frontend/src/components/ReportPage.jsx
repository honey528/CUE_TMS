/**
 * ReportPage — Shared template used by ALL report modules.
 * Usage:
 *   <ReportPage title="..." columns={[...]} backPath="/reports">
 *     (optionally pass filterChildren for custom filter rows)
 *   </ReportPage>
 *
 * Props:
 *   title        {string}   — uppercase report title
 *   columns      {Array}    — [{key, label}, ...]
 *   fetchData    {async fn} — (fromDate, toDate) => rows[]
 *   backPath     {string}   — defaults to "/reports"
 */

import { useState, useRef } from "react";
import { Link } from "react-router-dom";
import { Printer } from "lucide-react";
import ArmyEmblem from "./ArmyEmblem";
import "../pages/ReportPage.css";

/* ── helpers ─────────────────────────────────────────────────── */
function todayStr() {
  const d = new Date();
  const day   = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const year  = d.getFullYear();
  return `${day}-${month}-${year}`;
}

/** yyyy-mm-dd for use with <input type="date" max/min> */
function todayISO() {
  return new Date().toISOString().split("T")[0];
}

/* ══════════════════════════════════════════════════════════════ */
export default function ReportPage({
  title,
  columns = [],
  fetchData,
  backPath = "/reports",
}) {
  const [fromDate, setFromDate] = useState("");
  const [toDate,   setToDate]   = useState(() => todayISO());
  const [rows,     setRows]     = useState(null);
  const [loading,  setLoading]  = useState(false);
  const printRef = useRef(null);

  /* ── search ─────────────────────────────────────────────── */
  async function handleSearch() {
    if (!fromDate) { alert("Please enter From Date."); return; }
    setLoading(true);
    try {
      const data = fetchData ? await fetchData(fromDate, toDate) : [];
      setRows(data);
    } catch (e) {
      console.error(e);
      alert("Failed to fetch report.");
    } finally {
      setLoading(false);
    }
  }

  /* ── clear ──────────────────────────────────────────────── */
  function handleClear() {
    setFromDate("");
    setToDate(todayISO());
    setRows(null);
  }

  /* ── print ──────────────────────────────────────────────── */
  function handlePrint() {
    if (!printRef.current) return;
    const w = window.open("", "_blank");
    w.document.write(`
      <html><head>
        <title>${title}</title>
        <style>
          body { font-family: Arial, sans-serif; font-size: 12px; }
          .rp-restricted { text-align:center; font-weight:800; letter-spacing:3px; font-size:14px; margin:8px 0; color:#c0392b; }
          .rp-lh-org { font-weight:900; font-size:16px; text-decoration:underline; }
          table { width:100%; border-collapse:collapse; font-size:11px; margin-top:12px; }
          th, td { border:1px solid #999; padding:5px 7px; text-align:center; }
          th { background:#14406e; color:#fff; font-weight:700; text-transform:uppercase; }
          .rp-no-data { text-align:center; padding:14px; color:#666; font-style:italic; }
          .rp-footer { text-align:right; margin-top:12px; font-size:12px; }
        </style>
      </head><body>${printRef.current.innerHTML}</body></html>
    `);
    w.document.close();
    w.focus();
    w.print();
    w.close();
  }

  /* ── render ──────────────────────────────────────────────── */
  return (
    <div className="rp-page">
      {/* back link */}
      <Link to={backPath} className="rp-back">← Back to Reports Central</Link>

      {/* ── filter card ── */}
      <div className="rp-filter-card">
        <div className="rp-filter-title">{title}</div>

        <div className="rp-filter-inputs">
          <div className="rp-field">
            <label>From Date <span className="req">*</span></label>
            <input
              type="date"
              value={fromDate}
              max={todayISO()}
              onChange={(e) => {
                setFromDate(e.target.value);
                // if toDate is now before fromDate, reset it
                if (toDate && e.target.value > toDate) setToDate(e.target.value);
              }}
            />
          </div>
          <div className="rp-field">
            <label>To Date</label>
            <input
              type="date"
              value={toDate}
              min={fromDate || undefined}
              max={todayISO()}
              onChange={(e) => setToDate(e.target.value)}
            />
          </div>
        </div>

        <div className="rp-filter-btns">
          <button className="rp-btn-clear" onClick={handleClear}>Clear</button>
          <button className="rp-btn-search" onClick={handleSearch} disabled={loading}>
            {loading ? "Searching…" : "Search"}
          </button>
        </div>
      </div>

      {/* ── results card ── */}
      {rows && (
        <div className="rp-results-card">

          {/* print bar (outside printable ref) */}
          <div className="rp-print-bar">
            <button className="rp-btn-print" onClick={handlePrint}>
              <Printer size={15} /> Print Report
            </button>
          </div>

          {/* printable area */}
          <div ref={printRef}>

            {/* RESTRICTED top */}
            <div className="rp-restricted">RESTRICTED</div>

            {/* letterhead */}
            <div className="rp-letterhead">
              <div className="rp-lh-emblem"><ArmyEmblem size={44} /></div>
              <div className="rp-lh-center">
                <p className="rp-lh-org">DTE GENERAL INFO SYS</p>
                <p className="rp-lh-sub">{title}</p>
                <p className="rp-lh-dates">FROM: {fromDate} &nbsp;&nbsp; TO: {toDate || "—"}</p>
              </div>
              <div className="rp-lh-emblem"><ArmyEmblem size={44} /></div>
            </div>

            {/* data table */}
            <div className="rp-table-wrap">
              <table className="rp-table">
                <thead>
                  <tr>
                    {columns.map((c) => <th key={c.key}>{c.label}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {rows.length > 0 ? (
                    rows.map((row, i) => (
                      <tr key={i}>
                        {columns.map((c) => <td key={c.key}>{row[c.key] ?? "—"}</td>)}
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={columns.length} className="rp-no-data">
                        Data Not Available
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* footer */}
            <div className="rp-footer">
              Report Generated On <strong>{todayStr()}</strong>
            </div>

            {/* RESTRICTED bottom */}
            <div className="rp-restricted bottom">RESTRICTED</div>

          </div>{/* /printable */}
        </div>
      )}
    </div>
  );
}
