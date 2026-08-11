import { useState } from "react";
import { Link } from "react-router-dom";
import "./CustomQuery.css";
import "./CaptureTitle.css";
import { List, Hash, FileText, Calendar, MessageSquare, Search, Save, Printer, XCircle, CheckCircle2, X, Pencil, Eye, Trash2 } from "lucide-react";

const MOCK_TABLE_DATA = [
  { id: 1, code: "3012", nomenclature: "9P 148 COMBAT VEH STRIKERS BRDM", ue: "1" },
];

const PAGE_SIZE_OPTIONS = [10, 25, 50];

export default function CustomQuery() {
  const [searched,    setSearched]    = useState(false);
  const [tableData,   setTableData]   = useState([]);
  const [tableSearch, setTableSearch] = useState("");
  const [pageSize,    setPageSize]    = useState(10);
  const [page,        setPage]        = useState(1);

  const handleClear = () => {
    setSearched(false);
    setTableData([]);
    setTableSearch("");
    setPage(1);
  };

  const handleSearch = () => {
    // Wire to real API — currently returns mock data
    setTableData(MOCK_TABLE_DATA);
    setSearched(true);
    setPage(1);
  };

  /* ── pagination ── */
  const filtered    = tableData.filter(r =>
    Object.values(r).join(" ").toLowerCase().includes(tableSearch.toLowerCase())
  );
  const totalPages  = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage    = Math.min(page, totalPages);
  const pageRows    = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <div className="capture-title-page cq-page">
      <Link to="/reports" className="back-to-dashboard-btn">← Back to Reports Central</Link>

      {/* ── Main Form Card ── */}
      <div className="cq-form-card">
        <div className="cq-card-header">CUSTOM QUERY</div>

        <div className="cq-grid">
          {/* Row 1 */}
          <div className="cq-field cq-span-2">
            <label><span className="required">*</span> TYPE</label>
            <select><option>TPT</option></select>
          </div>
          <div className="cq-field"></div>

          {/* Row 2 */}
          <div className="cq-field">
            <label><span className="required">*</span> VEH CAT</label>
            <select><option value="">A VEHICLES</option></select>
          </div>
          <div className="cq-field">
            <label><span className="required">*</span> VEH TYPE</label>
            <select><option value="">APC</option></select>
          </div>
          <div className="cq-field">
            <label>SUB CAT</label>
            <select><option value="">9P 148 COMBAT VEH STRIKERS BRDM</option></select>
          </div>

          {/* Row 3 */}
          <div className="cq-field cq-span-2">
            <label>Line Dte</label>
            <select><option value="">SELECT</option></select>
          </div>
          <div className="cq-field"></div>

          {/* Row 4 */}
          <div className="cq-field cq-span-2">
            <label>Command</label>
            <select><option value="">-- SELECT ALL --</option></select>
          </div>
          <div className="cq-field">
            <label>Corps</label>
            <select><option value="">-- SELECT --</option></select>
          </div>

          {/* Row 5 */}
          <div className="cq-field cq-span-2">
            <label>Division</label>
            <select><option value="">-- SELECT --</option></select>
          </div>
          <div className="cq-field">
            <label>Brigade</label>
            <select><option value="">-- SELECT --</option></select>
          </div>

          {/* Row 6 */}
          <div className="cq-field cq-span-2">
            <label>Unit Name</label>
            <input type="text" placeholder="select Unit Name" />
          </div>
          <div className="cq-field">
            <label>SUS No</label>
            <select><option value="">SELECT SUS NO</option></select>
          </div>
        </div>

        <div className="cq-actions">
          <button className="btn btn-outline" type="button" onClick={handleClear}>Clear</button>
          <button className="btn btn-outline" type="button" onClick={handleSearch}>Search</button>
        </div>
      </div>

      {/* ── Data Table — only visible after Search is clicked ── */}
      {searched && (
        <div className="cq-table-container">
          <div className="cq-table-controls">
            <div>
              Show&nbsp;
              <select value={pageSize} onChange={e => { setPageSize(Number(e.target.value)); setPage(1); }}>
                {PAGE_SIZE_OPTIONS.map(n => <option key={n} value={n}>{n}</option>)}
              </select>
              &nbsp;entries
            </div>
          </div>

          <div className="cq-table-wrapper">
            <table className="cq-table">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Nomenclature</th>
                  <th>UE</th>
                </tr>
              </thead>
              <tbody>
                {pageRows.length > 0 ? pageRows.map(row => (
                  <tr key={row.id}>
                    <td>{row.code}</td>
                    <td>{row.nomenclature}</td>
                    <td>{row.ue}</td>
                  </tr>
                )) : (
                  <tr>
                    <td colSpan={3} style={{ textAlign: "center", padding: "24px", color: "#94a3b8" }}>
                      No matching records found
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="cq-table-footer">
            <div>
              {filtered.length === 0
                ? "Showing 0 to 0 of 0 entries"
                : `Showing ${(safePage - 1) * pageSize + 1} to ${Math.min(safePage * pageSize, filtered.length)} of ${filtered.length} entries`}
            </div>
            <div className="cq-pagination">
              <span onClick={() => setPage(1)}                          className={safePage === 1          ? "disabled" : ""}>First</span>
              <span onClick={() => setPage(p => Math.max(1, p - 1))}   className={safePage === 1          ? "disabled" : ""}>Previous</span>
              <span onClick={() => setPage(p => Math.min(totalPages, p + 1))} className={safePage === totalPages ? "disabled" : ""}>Next</span>
              <span onClick={() => setPage(totalPages)}                 className={safePage === totalPages ? "disabled" : ""}>Last</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
