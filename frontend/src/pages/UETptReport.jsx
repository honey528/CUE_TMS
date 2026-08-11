import { useState } from "react";
import { Link } from "react-router-dom";
import { Search, List, Hash, FileText, Calendar, MessageSquare, Save, Printer, XCircle, CheckCircle2, X, Pencil, Eye, Trash2 } from "lucide-react";
import "./UETptReport.css";
import "./CaptureTitle.css"; // Reuse standard button classes

const MOCK_TABLE_DATA = [
  {
    id: 1,
    command: "ARTRAC",
    corps: "-",
    division: "-",
    brigade: "-",
    unitName: "1001 ARTY REGT",
    mctNomenclature: "HMV 6X6 GS",
    wePeGslType: "WE",
    wePeGslNo: "1234/A",
    mod: "Y",
    baseAuth: "4",
    modification: "2",
  }
];

const MOCK_SUMMARY_DATA = [
  {
    id: 1,
    mct: "1001",
    vehNomenclature: "HMV 6X6 GS",
    ff: "4",
    nff: "0",
    reserve: "0",
    totalUe: "4",
  }
];

export default function UETptReport() {
  const [tableData, setTableData] = useState([]);
  const [summaryData, setSummaryData] = useState([]);
  const [activeTable, setActiveTable] = useState(null); // 'list' or 'summary'

  const handleListData = () => {
    setTableData(MOCK_TABLE_DATA);
    setActiveTable('list');
  };

  const handleSummary = () => {
    setSummaryData(MOCK_SUMMARY_DATA);
    setActiveTable('summary');
  };

  const handleClear = () => {
    setTableData([]);
    setSummaryData([]);
    setActiveTable(null);
  };

  return (
    <div className="capture-title-page ue-page">
      <Link to="/reports" className="back-to-dashboard-btn">← Back to Reports Central</Link>
      
      {/* ── Main Form Card ── */}
      <div className="ue-form-card">
        
        <div className="ue-card-header">
          UE TPT REPORT
        </div>

        <div className="ue-grid">
          {/* Row 1 */}
          <div className="ue-label">PRF Group</div>
          <div className="ue-search-group">
            <input type="text" className="ue-input-field" placeholder="Search..." />
            <button className="ue-search-btn-small" type="button" aria-label="Search PRF">
              <Search size={16} />
            </button>
          </div>
          {/* The PRF Group dropdown spans across the right side */}
          <div className="ue-span-2">
            <select className="ue-input-field">
              <option value="">SELECT</option>
            </select>
          </div>

          {/* Row 2 */}
          <div className="ue-label">Veh Nomenclature</div>
          <div>
            <select className="ue-input-field">
              <option value="">SELECT</option>
            </select>
          </div>
          <div className="ue-label">Line Dte</div>
          <div>
            <select className="ue-input-field">
              <option value="">SELECT</option>
            </select>
          </div>

          {/* Row 3 */}
          <div className="ue-label">Command</div>
          <div>
            <select className="ue-input-field">
              <option value="">SELECT</option>
            </select>
          </div>
          <div className="ue-label">Corps</div>
          <div>
            <select className="ue-input-field">
              <option value="">SELECT</option>
            </select>
          </div>

          {/* Row 4 */}
          <div className="ue-label">Division</div>
          <div>
            <select className="ue-input-field">
              <option value="">SELECT</option>
            </select>
          </div>
          <div className="ue-label">Brigade</div>
          <div>
            <select className="ue-input-field">
              <option value="">SELECT</option>
            </select>
          </div>

          {/* Row 5 */}
          <div className="ue-label">Unit Name</div>
          <div>
            <input type="text" className="ue-input-field" />
          </div>
          <div className="ue-label">SUS No</div>
          <div>
            <select className="ue-input-field">
              <option value="">SELECT</option>
            </select>
          </div>

          {/* Row 6 */}
          <div className="ue-label">MISO WE/PE No</div>
          <div className="ue-search-group">
            <input type="text" className="ue-input-field" placeholder="Q Search" />
          </div>
          <div className="ue-label">Force Type</div>
          <div>
            <select className="ue-input-field">
              <option value="">SELECT</option>
            </select>
          </div>
        </div>

        <div className="ue-actions">
          <button className="btn btn-outline" type="button" onClick={handleClear}>Clear</button>
          <button className="btn btn-outline" type="button" onClick={handleListData} style={{ color: 'var(--success, #1b806a)', borderColor: 'var(--success, #1b806a)' }}>
            List Data
          </button>
          <button className="btn btn-outline" type="button" onClick={handleSummary} style={{ color: 'var(--success, #1b806a)', borderColor: 'var(--success, #1b806a)' }}>
            Summary
          </button>
          <button className="btn btn-outline" type="button" style={{ color: '#94a3b8', borderColor: '#cbd5e1' }}>
            Export List
          </button>
          <button className="btn btn-outline" type="button" style={{ color: 'var(--success, #1b806a)', borderColor: 'var(--success, #1b806a)' }}>
            Export Summary
          </button>
        </div>
      </div>

      {/* ── Data Table Area (Shows either List or Summary based on activeTable) ── */}
      {activeTable && (
        <div className="ue-table-container rise-in">
          <div className="ue-table-controls">
            <div>
              Show 
              <select defaultValue="10">
                <option value="10">10</option>
                <option value="25">25</option>
                <option value="50">50</option>
              </select>
              entries
            </div>
            
            {activeTable === 'summary' && (
              <div className="ue-search-box">
                Search: <input type="text" className="ue-input-field" style={{ width: 'auto', display: 'inline-block', padding: '4px 8px' }} />
              </div>
            )}
          </div>

          <div className="ue-table-wrapper">
            {activeTable === 'list' ? (
              <table className="ue-table">
                <thead>
                  <tr>
                    <th>Command</th>
                    <th>Corps</th>
                    <th>Division</th>
                    <th>Brigade</th>
                    <th>Unit Name</th>
                    <th>MCT Nomenclature</th>
                    <th>WE/PE/GSL Type</th>
                    <th>WE/PE/GSL No</th>
                    <th>Mod</th>
                    <th>Base Auth</th>
                    <th>Modification</th>
                  </tr>
                </thead>
                <tbody>
                  {tableData.map(row => (
                    <tr key={row.id}>
                      <td>{row.command}</td>
                      <td>{row.corps}</td>
                      <td>{row.division}</td>
                      <td>{row.brigade}</td>
                      <td>{row.unitName}</td>
                      <td>{row.mctNomenclature}</td>
                      <td>{row.wePeGslType}</td>
                      <td>{row.wePeGslNo}</td>
                      <td>{row.mod}</td>
                      <td>{row.baseAuth}</td>
                      <td>{row.modification}</td>
                    </tr>
                  ))}
                  {tableData.length === 0 && (
                    <tr>
                      <td colSpan={11} style={{ textAlign: 'center', padding: '24px', color: '#94a3b8' }}>
                        No matching records found
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            ) : (
              <table className="ue-table ue-summary-table">
                <thead>
                  <tr>
                    <th>MCT <span className="sort-icons">▴▾</span></th>
                    <th>Veh Nomenclature <span className="sort-icons">▴▾</span></th>
                    <th>FF <span className="sort-icons">▴▾</span></th>
                    <th>NFF <span className="sort-icons">▴▾</span></th>
                    <th>Reserve <span className="sort-icons">▴▾</span></th>
                    <th>Total UE <span className="sort-icons">▴▾</span></th>
                  </tr>
                </thead>
                <tbody>
                  {summaryData.map(row => (
                    <tr key={row.id}>
                      <td>{row.mct}</td>
                      <td>{row.vehNomenclature}</td>
                      <td>{row.ff}</td>
                      <td>{row.nff}</td>
                      <td>{row.reserve}</td>
                      <td>{row.totalUe}</td>
                    </tr>
                  ))}
                  {summaryData.length === 0 && (
                    <tr>
                      <td colSpan={6} style={{ textAlign: 'center', padding: '24px', color: '#94a3b8' }}>
                        No matching records found
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            )}
          </div>

          <div className="ue-table-footer">
            <div>
              Showing {activeTable === 'list' ? (tableData.length > 0 ? 1 : 0) : (summaryData.length > 0 ? 1 : 0)} to {activeTable === 'list' ? tableData.length : summaryData.length} of {activeTable === 'list' ? tableData.length : summaryData.length} entries
            </div>
            <div className="ue-pagination">
              <span>First</span>
              <span>Previous</span>
              <span>Next</span>
              <span>Last</span>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
