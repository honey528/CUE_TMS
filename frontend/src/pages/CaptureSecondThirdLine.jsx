import { useState, useMemo } from "react";
import { Link } from "react-router-dom";
import { Trash2, List, Hash, FileText, Calendar, MessageSquare, Search, Save, Printer, XCircle, CheckCircle2, X, Pencil, Eye } from "lucide-react";
import "./CaptureSecondThirdLine.css";
import CustomSelect from "../components/CustomSelect";

/* ── Mock vehicle list ──────────────────────────────────────────────── */
const ALL_VEHICLES = [
  { id: 1001, name: "1001 - DATA DISSEMINATION SYSTEM TERMINAL [DDST]" },
  { id: 1002, name: "1002 - HMV 10X10 CARRIAGE & HANDLING OF SMERCH AMN WITH CRANE" },
  { id: 1003, name: "1003 - TRUCK 2 TON FORK LIFT FOR ROUGH TERRAIN [2ND LINE]" },
  { id: 1004, name: "1004 - MOTOR CYCLE SOLO 350 CC" },
  { id: 1005, name: "1005 - MOTOR CYCLE 500 CC" },
  { id: 1006, name: "1006 - TRUCK 2 TON FORK LIFT FOR ROUGH TERRAIN [3RD LINE]" },
  { id: 1007, name: "1007 - TRUCK 2.5 TON WATER BOWSER 2KL [2ND LINE]" },
  { id: 1008, name: "1008 - TRUCK 2.5 TON WATER BOWSER [3RD LINE]" },
  { id: 1009, name: "1009 - AIR CRAFT REFUELLER 4KL [2ND LINE]" },
  { id: 1010, name: "1010 - AIR CRAFT REFUELLER 4KL [3RD LINE]" },
  { id: 1011, name: "1011 - LORRY 3/5 TON 4X4 REFRIGERATED [2ND LINE]" },
  { id: 1012, name: "1012 - LORRY 3/5 TON 4X4 REFRIGERATED [3RD LINE]" },
  { id: 1013, name: "1013 - AMBULANCE HEAVY [2ND LINE]" },
  { id: 1014, name: "1014 - AMBULANCE HEAVY [3RD LINE]" },
  { id: 1015, name: "1015 - CRANE HEAVY 10 TON [2ND LINE]" },
];

const INITIAL_TABLE = [
  { id: 1, type: "second_line", code: "9001", nomenclature: "HMV 6X6 GS [2ND LINE]" },
  { id: 2, type: "II",          code: "1001", nomenclature: "DATA DISSEMINATION SYSTEM TERMINAL [DDST]" },
  { id: 3, type: "II",          code: "1002", nomenclature: "HMV 10X10 CARRIAGE" },
];

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100];

export default function CaptureSecondThirdLine() {
  const [type,        setType]        = useState("");
  const [search,      setSearch]      = useState("");
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [tableData,   setTableData]   = useState([]);
  const [tableSearch, setTableSearch] = useState("");
  const [pageSize,    setPageSize]    = useState(10);
  const [page,        setPage]        = useState(1);
  const [saved,       setSaved]       = useState(false);

  /* ── filtered left-panel list ── */
  const filteredVehicles = useMemo(() =>
    ALL_VEHICLES.filter(v =>
      v.name.toLowerCase().includes(search.toLowerCase())
    ), [search]);

  const totalCount = ALL_VEHICLES.length;
  const isAllSelected =
    filteredVehicles.length > 0 &&
    filteredVehicles.every(v => selectedIds.has(v.id));

  const handleSelectAll = (e) => {
    const newSet = new Set(selectedIds);
    if (e.target.checked) filteredVehicles.forEach(v => newSet.add(v.id));
    else                   filteredVehicles.forEach(v => newSet.delete(v.id));
    setSelectedIds(newSet);
  };

  const handleToggle = (id) => {
    const newSet = new Set(selectedIds);
    newSet.has(id) ? newSet.delete(id) : newSet.add(id);
    setSelectedIds(newSet);
  };

  const handleClear = () => {
    setSelectedIds(new Set());
    setType("");
    setSearch("");
    setSaved(false);
    setTableData([]);
    setTableSearch("");
    setPage(1);
  };

  const handleSave = () => {
    if (selectedIds.size === 0) {
      alert("Please select at least one vehicle.");
      return;
    }
    // Build new rows from selected vehicles
    const newRows = Array.from(selectedIds).map(id => {
      const v = ALL_VEHICLES.find(x => x.id === id);
      return { id, type: type || "II", code: String(id), nomenclature: v ? v.name.split(" - ")[1] : "" };
    });
    setTableData(newRows);
    setSaved(true);
    setPage(1);
  };

  /* ── table pagination & search ── */
  const filteredTable = useMemo(() =>
    tableData.filter(r =>
      Object.values(r).join(" ").toLowerCase().includes(tableSearch.toLowerCase())
    ), [tableData, tableSearch]);

  const totalPages = Math.max(1, Math.ceil(filteredTable.length / pageSize));
  const safePage   = Math.min(page, totalPages);
  const pageRows   = filteredTable.slice((safePage - 1) * pageSize, safePage * pageSize);

  const handleDelete = (id) => setTableData(prev => prev.filter(r => r.id !== id));

  return (
    <div className="cstl-page">
      <Link to="/reports" className="cstl-back-link">← Back to Reports Central</Link>

      {/* ── Form Card ── */}
      <div className="cstl-form-card">

        <div className="cstl-card-header">CAPTURE SECOND/THIRD LINE TPT</div>

        {/* Type row */}
        <div className="cstl-top-field">
          <label><span className="cstl-req">*</span> Type</label>
          <CustomSelect value={type} onChange={e => setType(e.target.value)}>
            <option value="">SELECT</option>
            <option value="second_line">SECOND LINE</option>
            <option value="third_line">THIRD LINE</option>
          </CustomSelect>
        </div>

        {/* Dual-panel header row */}
        <div className="cstl-dual-header">
          <div className="cstl-dual-header-left">
            <label className="cstl-select-all-label">
              <input
                type="checkbox"
                checked={isAllSelected}
                onChange={handleSelectAll}
              />
              Select all ({totalCount})
            </label>
            <input
              type="text"
              className="cstl-panel-search"
              placeholder="Search Vehicle name .."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
          <div className="cstl-dual-header-right">
            <strong>Selected Vehicles - {selectedIds.size}</strong>
          </div>
        </div>

        {/* Dual-panel body */}
        <div className="cstl-dual-body">
          {/* Left — vehicle list */}
          <div className="cstl-panel-left">
            {filteredVehicles.map(v => (
              <label key={v.id} className="cstl-vehicle-item">
                <input
                  type="checkbox"
                  checked={selectedIds.has(v.id)}
                  onChange={() => handleToggle(v.id)}
                />
                <span>{v.name}</span>
              </label>
            ))}
            {filteredVehicles.length === 0 && (
              <div className="cstl-empty-list">No vehicles found.</div>
            )}
          </div>

          {/* Right — selected vehicles */}
          <div className="cstl-panel-right">
            {Array.from(selectedIds).map(id => {
              const v = ALL_VEHICLES.find(x => x.id === id);
              return v ? (
                <div key={id} className="cstl-vehicle-item">
                  <span>{v.name}</span>
                </div>
              ) : null;
            })}
          </div>
        </div>

        {/* Buttons */}
        <div className="cstl-actions">
          <button className="cstl-btn cstl-btn-clear" type="button" onClick={handleClear}>Clear</button>
          <button className="cstl-btn cstl-btn-save"  type="button" onClick={handleSave}>Save</button>
        </div>
      </div>

      {/* ── Data Table — only visible after Save is clicked ── */}
      {saved && (<div className="cstl-table-container">
        <div className="cstl-table-controls">
          <div className="cstl-show-entries">
            Show&nbsp;
            <select value={pageSize} onChange={e => { setPageSize(Number(e.target.value)); setPage(1); }}>
              {PAGE_SIZE_OPTIONS.map(n => <option key={n} value={n}>{n}</option>)}
            </select>
            &nbsp;entries
          </div>
          <div className="cstl-table-search">
            Search:&nbsp;
            <input
              type="text"
              value={tableSearch}
              onChange={e => { setTableSearch(e.target.value); setPage(1); }}
            />
          </div>
        </div>

        <div className="cstl-table-wrapper">
          <table className="cstl-table">
            <thead>
              <tr>
                <th>Type</th>
                <th>Code</th>
                <th>Nomenclature</th>
                <th className="cstl-th-action">Action</th>
              </tr>
            </thead>
            <tbody>
              {pageRows.length > 0 ? pageRows.map(row => (
                <tr key={row.id}>
                  <td>{row.type}</td>
                  <td>{row.code}</td>
                  <td>{row.nomenclature}</td>
                  <td className="cstl-td-action">
                    <button
                      className="cstl-delete-btn"
                      onClick={() => handleDelete(row.id)}
                      title="Delete"
                    >
                      <Trash2 size={15} />
                    </button>
                  </td>
                </tr>
              )) : (
                <tr>
                  <td colSpan={4} className="cstl-no-data">No matching records found</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="cstl-table-footer">
          <div>
            {filteredTable.length === 0
              ? "Showing 0 to 0 of 0 entries"
              : `Showing ${(safePage - 1) * pageSize + 1} to ${Math.min(safePage * pageSize, filteredTable.length)} of ${filteredTable.length} entries`}
          </div>
          <div className="cstl-pagination">
            <span onClick={() => setPage(1)}            className={safePage === 1           ? "cstl-pg-disabled" : ""}>First</span>
            <span onClick={() => setPage(p => Math.max(1, p - 1))} className={safePage === 1 ? "cstl-pg-disabled" : ""}>Previous</span>
            <span onClick={() => setPage(p => Math.min(totalPages, p + 1))} className={safePage === totalPages ? "cstl-pg-disabled" : ""}>Next</span>
            <span onClick={() => setPage(totalPages)}   className={safePage === totalPages  ? "cstl-pg-disabled" : ""}>Last</span>
          </div>
        </div>
      </div>
      )}
    </div>
  );
}
