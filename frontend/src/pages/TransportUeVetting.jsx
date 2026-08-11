import { useState, useEffect, useRef } from "react";
import { Eye, Link2, X } from "lucide-react";
import Toast from "../components/Toast";
import SearchResultsTable from "../components/SearchResultsTable";
import AsyncAutocompleteField from "../components/AsyncAutocompleteField";
import CustomSelect from "../components/CustomSelect";
import { searchVetting } from "../services/vettingService";
import {
  getLookupOptions,
  getCaptureTitleById,
  searchMisoWePeNoDetailed,
  searchWePeTitleDetailed,
} from "../services/captureTitleService";
import { searchLinkDelink } from "../services/linkDelinkService";
import { searchStandardAuth } from "../services/standardAuthService";
import { searchTransportModification } from "../services/transportModificationService";
import { searchIncDecNotes } from "../services/incDecNotesService";
import { searchInLieu } from "../services/inlieuService";
import "./CaptureTitle.css";
import "./ViewUnitEntitlement.css";

const mockUnits = [
  { id: 1, susNo: "SUS00001", unitName: "1 Infantry Battalion", command: "Northern Command", corps: "XV Corps", division: "19 Infantry Division", brigade: "1 Infantry Brigade", location: "Srinagar", arm: "Infantry" },
  { id: 2, susNo: "SUS00002", unitName: "2 Armoured Regiment", command: "Western Command", corps: "X Corps", division: "2 Armoured Division", brigade: "2 Armoured Brigade", location: "Jalandhar", arm: "Armoured Corps" },
  { id: 3, susNo: "SUS00003", unitName: "3 Artillery Brigade", command: "Eastern Command", corps: "III Corps", division: "3 Infantry Division", brigade: "3 Artillery Brigade", location: "Dimapur", arm: "Artillery" },
  { id: 4, susNo: "SUS00004", unitName: "4 Signal Company", command: "Southern Command", corps: "XXI Corps", division: "4 Infantry Division", brigade: "4 Signal Brigade", location: "Pune", arm: "Signals" },
  { id: 5, susNo: "SUS00005", unitName: "5 Engineer Battalion", command: "Central Command", corps: "V Corps", division: "5 Infantry Division", brigade: "5 Engineer Brigade", location: "Lucknow", arm: "Corps of Engineers" },
  { id: 6, susNo: "SUS00006", unitName: "6 Infantry Battalion", command: "Northern Command", corps: "XIV Corps", division: "3 Infantry Division", brigade: "70 Infantry Brigade", location: "Leh", arm: "Infantry" },
  { id: 7, susNo: "SUS00007", unitName: "7 Armoured Regiment", command: "South Western Command", corps: "I Corps", division: "4 Armoured Division", brigade: "12 Armoured Brigade", location: "Hisar", arm: "Armoured Corps" },
  { id: 8, susNo: "SUS00008", unitName: "8 Artillery Regiment", command: "Western Command", corps: "XI Corps", division: "7 Infantry Division", brigade: "8 Artillery Brigade", location: "Ferozepur", arm: "Artillery" },
  { id: 9, susNo: "SUS00009", unitName: "9 Signal Company", command: "Northern Command", corps: "XVI Corps", division: "10 Infantry Division", brigade: "9 Signal Brigade", location: "Udhampur", arm: "Signals" },
  { id: 10, susNo: "SUS00010", unitName: "10 Engineer Regiment", command: "Eastern Command", corps: "IV Corps", division: "5 Infantry Division", brigade: "10 Engineer Brigade", location: "Tezpur", arm: "Corps of Engineers" },
  { id: 11, susNo: "SUS00011", unitName: "11 Mechanised Infantry", command: "Southern Command", corps: "XII Corps", division: "11 Infantry Division", brigade: "11 Mech Brigade", location: "Jodhpur", arm: "Mechanised Infantry" },
  { id: 12, susNo: "SUS00012", unitName: "12 Air Defence Regiment", command: "Western Command", corps: "II Corps", division: "1 Armoured Division", brigade: "12 AD Brigade", location: "Ambala", arm: "Army Air Defence" },
  { id: 13, susNo: "SUS00013", unitName: "13 ASC Battalion", command: "Northern Command", corps: "XIV Corps", division: "8 Mountain Division", brigade: "13 ASC Brigade", location: "Kargil", arm: "Army Service Corps" },
  { id: 14, susNo: "SUS00014", unitName: "14 EME Battalion", command: "Eastern Command", corps: "XXXIII Corps", division: "17 Mountain Division", brigade: "14 EME Brigade", location: "Gangtok", arm: "EME" },
  { id: 15, susNo: "SUS00015", unitName: "15 Field Hospital", command: "Central Command", corps: "I Corps", division: "14 Infantry Division", brigade: "15 Medical Brigade", location: "Agra", arm: "Army Medical Corps" },
  { id: 16, susNo: "SUS00016", unitName: "16 Infantry Battalion", command: "Northern Command", corps: "XV Corps", division: "28 Infantry Division", brigade: "53 Infantry Brigade", location: "Kupwara", arm: "Infantry" },
  { id: 17, susNo: "SUS00017", unitName: "17 Artillery Regiment", command: "South Western Command", corps: "X Corps", division: "18 Rapid Division", brigade: "17 Artillery Brigade", location: "Bikaner", arm: "Artillery" },
  { id: 18, susNo: "SUS00018", unitName: "18 Armoured Regiment", command: "Western Command", corps: "II Corps", division: "1 Armoured Division", brigade: "18 Armoured Brigade", location: "Patiala", arm: "Armoured Corps" },
  { id: 19, susNo: "SUS00019", unitName: "19 Signal Regiment", command: "Eastern Command", corps: "IV Corps", division: "21 Mountain Division", brigade: "19 Signal Brigade", location: "Guwahati", arm: "Signals" },
  { id: 20, susNo: "SUS00020", unitName: "20 Engineer Regiment", command: "Southern Command", corps: "XXI Corps", division: "36 Infantry Division", brigade: "20 Engineer Brigade", location: "Bhopal", arm: "Corps of Engineers" },
  { id: 21, susNo: "SUS00021", unitName: "21 Mechanised Infantry", command: "Western Command", corps: "XI Corps", division: "15 Infantry Division", brigade: "21 Mech Brigade", location: "Amritsar", arm: "Mechanised Infantry" },
  { id: 22, susNo: "SUS00022", unitName: "22 ASC Battalion", command: "Northern Command", corps: "XVI Corps", division: "25 Infantry Division", brigade: "22 ASC Brigade", location: "Rajouri", arm: "Army Service Corps" },
  { id: 23, susNo: "SUS00023", unitName: "23 EME Battalion", command: "South Western Command", corps: "I Corps", division: "33 Armoured Division", brigade: "23 EME Brigade", location: "Jaipur", arm: "EME" },
  { id: 24, susNo: "SUS00024", unitName: "24 Artillery Regiment", command: "Eastern Command", corps: "III Corps", division: "57 Mountain Division", brigade: "24 Artillery Brigade", location: "Leimakhong", arm: "Artillery" },
  { id: 25, susNo: "SUS00025", unitName: "25 Infantry Battalion", command: "Southern Command", corps: "XII Corps", division: "12 Infantry Division", brigade: "25 Infantry Brigade", location: "Jaisalmer", arm: "Infantry" },
  { id: 26, susNo: "SUS00026", unitName: "26 Signal Regiment", command: "Central Command", corps: "V Corps", division: "6 Mountain Division", brigade: "26 Signal Brigade", location: "Bareilly", arm: "Signals" },
  { id: 27, susNo: "SUS00027", unitName: "27 Engineer Regiment", command: "Western Command", corps: "X Corps", division: "16 Infantry Division", brigade: "27 Engineer Brigade", location: "Pathankot", arm: "Corps of Engineers" },
  { id: 28, susNo: "SUS00028", unitName: "28 Armoured Regiment", command: "South Western Command", corps: "I Corps", division: "4 Armoured Division", brigade: "28 Armoured Brigade", location: "Bhatinda", arm: "Armoured Corps" },
  { id: 29, susNo: "SUS00029", unitName: "29 ASC Battalion", command: "Northern Command", corps: "XV Corps", division: "19 Infantry Division", brigade: "29 ASC Brigade", location: "Baramulla", arm: "Army Service Corps" },
  { id: 30, susNo: "SUS00030", unitName: "30 EME Battalion", command: "Eastern Command", corps: "XXXIII Corps", division: "27 Mountain Division", brigade: "30 EME Brigade", location: "Kalimpong", arm: "EME" },
];

function findUnitBySusNo(susNo) {
  if (!susNo) return null;
  const target = String(susNo).trim().toUpperCase();
  const found = mockUnits.find((u) => u.susNo.toUpperCase() === target);
  if (found) return found;

  const numMatch = target.match(/\d+/);
  const num = numMatch ? parseInt(numMatch[0], 10) : 1;
  const commands = ["Northern Command", "Western Command", "Eastern Command", "Southern Command", "Central Command"];
  const corpsList = ["XV Corps", "X Corps", "III Corps", "XXI Corps", "V Corps"];
  const arms = ["Infantry", "Armoured Corps", "Artillery", "Signals", "Corps of Engineers"];
  const locations = ["Srinagar", "Jalandhar", "Dimapur", "Pune", "Lucknow"];
  const idx = Math.abs(num - 1) % 5;

  return {
    id: num,
    susNo: target,
    unitName: `${num} Infantry Battalion`,
    command: commands[idx],
    corps: corpsList[idx],
    division: `${num} Division`,
    brigade: `${num} Brigade`,
    location: locations[idx],
    arm: arms[idx],
  };
}

const initialFormState = {
  typeOfDoc: "WE",
  misoWePeNo: "",
  wePeTitle: "",
  armService: "",
  sponsorDirectorate: "",
  searchOperator: "AND",
};

const SUMMARY_COLUMNS = [
  { key: "serNo", label: "Ser No" },
  { key: "mctNo", label: "MCT No" },
  { key: "nomenclature", label: "Vehicle Nomenclature" },
  { key: "baseAuth", label: "Base Authorization" },
  { key: "modIncDec", label: "Modification Inc/Dec" },
  { key: "genNotesIncDec", label: "General Notes Inc/Dec" },
  { key: "inLieuIncDec", label: "In Lieu Notes Inc/Dec" },
  { key: "reducedAmount", label: "Reduced Amount (Due to In-Lieu)" },
  { key: "total", label: "Total Calculated Auth" },
];

const VIEW_STANDARD_AUTH_COLUMNS = [
  ["Ser No", (row, index) => index + 1],
  ["MISO WE/PE No", (row) => row.miso_we_pe_no || "NA"],
  ["MCT No", (row) => row.mct_no || "NA"],
  ["Veh Nomenclature", (row) => row.veh_nomenclature || "NA"],
  ["Authorization", (row) => row.authorisation ?? "NA"],
  ["Status", (row) => row.status || "NA"],
];

const VIEW_AUTH_TYPE_DISPLAY = { INC: "Increase", DEC: "Decrease" };

const VIEW_TRANSPORT_MOD_COLUMNS = [
  ["Ser No", (row, index) => index + 1],
  ["MISO WE/PE No", (row) => row.miso_we_pe_no || "NA"],
  ["MCT No", (row) => row.mct_no || "NA"],
  ["Veh Nomenclature", (row) => row.veh_nomenclature || "NA"],
  ["Modification", (row) => row.modification || "NA"],
  ["Base Authorization", (row) => row.base_authorisation ?? "NA"],
  [
    "Amt of Incr/Decr",
    (row) =>
      row.mod_auth_amount == null
        ? "NA"
        : `${VIEW_AUTH_TYPE_DISPLAY[row.mod_auth_operation_type] || ""} ${row.mod_auth_amount}`.trim(),
  ],
  ["Status", (row) => row.status || "NA"],
];

const VIEW_INC_DEC_COLUMNS = [
  ["Ser No", (row, index) => index + 1],
  ["MISO WE/PE No", (row) => row.miso_we_pe_no || "NA"],
  ["MCT No", (row) => row.mct_no || "NA"],
  ["Veh Nomenclature", (row) => row.veh_nomenclature || "NA"],
  ["Gen Notes Condition", (row) => row.gen_notes_cond || "NA"],
  ["Base Authorization", (row) => row.base_authorisation ?? "NA"],
  [
    "Amt of Incr/Dec",
    (row) =>
      row.notes_auth_value == null
        ? "NA"
        : `${VIEW_AUTH_TYPE_DISPLAY[row.notes_auth_type] || ""} ${row.notes_auth_value}`.trim(),
  ],
  ["Status", (row) => row.status || "NA"],
];

const VIEW_INLIEU_COLUMNS = [
  ["Ser No", (row, index) => index + 1],
  ["MISO WE/PE No", (row) => row.miso_we_pe_no || "NA"],
  ["Standard Vehicle", (row) => row.std_veh_nomenclature || "NA"],
  ["In-Lieu Vehicle", (row) => row.inlieu_veh_nomenclature || "NA"],
  ["Condition", (row) => row.condition || "NA"],
  ["In Lieu Authorization", (row) => row.inlieu_auth_value ?? "NA"],
  ["Status", (row) => row.status || "NA"],
];

const VIEW_RELATED_SECTIONS = [
  { key: "standardAuth", title: "Standard Authorization Of Transport", columns: VIEW_STANDARD_AUTH_COLUMNS },
  { key: "transportMod", title: "Authorization of Transport Under Modification", columns: VIEW_TRANSPORT_MOD_COLUMNS },
  { key: "incDec", title: "Incr/Decr General Notes Of Transport", columns: VIEW_INC_DEC_COLUMNS },
  { key: "inLieu", title: "In Lieu Authorization", columns: VIEW_INLIEU_COLUMNS },
];

const LINKED_SUS_COLUMNS = [
  ["Ser No", (row, index) => index + 1],
  ["SUS No", (row) => row.sus_no || "NA"],
  ["Unit Name", (row) => row.unit_name || "NA"],
  ["Command", (row) => row.command || "NA"],
  ["Corps", (row) => row.corps || "NA"],
  ["Division", (row) => row.division || "NA"],
  ["Brigade", (row) => row.brigade || "NA"],
  ["Location", (row) => row.location || "NA"],
  ["Arm", (row) => row.arm || "NA"],
];

function buildSummaryRows(standardAuth = [], transportMod = [], incDec = [], inLieu = []) {
  const mctMap = {};

  standardAuth.forEach((sa) => {
    const key = sa.veh_nomenclature || sa.mct_no || "NA";
    if (!mctMap[key]) {
      mctMap[key] = {
        mctNo: sa.mct_no || "NA",
        nomenclature: sa.veh_nomenclature || "NA",
        baseAuth: 0,
        modIncDec: 0,
        genNotesIncDec: 0,
        inLieuIncDec: 0,
        reducedAmount: 0,
      };
    }
    mctMap[key].baseAuth += Number(sa.authorisation) || 0;
  });

  transportMod.forEach((m) => {
    const key = m.veh_nomenclature || m.mct_no || "NA";
    if (!mctMap[key]) {
      mctMap[key] = {
        mctNo: m.mct_no || "NA",
        nomenclature: m.veh_nomenclature || "NA",
        baseAuth: 0,
        modIncDec: 0,
        genNotesIncDec: 0,
        inLieuIncDec: 0,
        reducedAmount: 0,
      };
    }
    const amt = Number(m.mod_auth_amount) || 0;
    const op = (m.mod_auth_operation_type || "").toUpperCase();
    const val = op === "INC" ? amt : op === "DEC" ? -amt : amt;
    mctMap[key].modIncDec += val;
  });

  incDec.forEach((n) => {
    const key = n.veh_nomenclature || n.mct_no || "NA";
    if (!mctMap[key]) {
      mctMap[key] = {
        mctNo: n.mct_no || "NA",
        nomenclature: n.veh_nomenclature || "NA",
        baseAuth: 0,
        modIncDec: 0,
        genNotesIncDec: 0,
        inLieuIncDec: 0,
        reducedAmount: 0,
      };
    }
    const amt = Number(n.notes_auth_value) || 0;
    const op = (n.notes_auth_type || "").toUpperCase();
    const val = op === "INC" ? amt : op === "DEC" ? -amt : amt;
    mctMap[key].genNotesIncDec += val;
  });

  inLieu.forEach((il) => {
    const stdKey = il.std_veh_nomenclature || il.std_mct_no || "NA";
    const inLieuKey = il.inlieu_veh_nomenclature || il.inlieu_mct_no || "NA";
    const val = Number(il.inlieu_auth_value) || 0;

    if (mctMap[stdKey]) {
      mctMap[stdKey].reducedAmount += val;
    }

    if (!mctMap[inLieuKey]) {
      mctMap[inLieuKey] = {
        mctNo: il.inlieu_mct_no || "NA",
        nomenclature: il.inlieu_veh_nomenclature || "NA",
        baseAuth: 0,
        modIncDec: 0,
        genNotesIncDec: 0,
        inLieuIncDec: 0,
        reducedAmount: 0,
      };
    }
    mctMap[inLieuKey].inLieuIncDec += val;
  });

  return Object.values(mctMap).map((item, index) => {
    const total = item.baseAuth + item.modIncDec + item.genNotesIncDec + item.inLieuIncDec - item.reducedAmount;
    return {
      serNo: index + 1,
      ...item,
      total,
    };
  });
}

function ResultsTable({ results, onViewData, onViewLinkedSus }) {
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 5;

  useEffect(() => {
    setCurrentPage(1);
  }, [results]);

  if (results.length === 0) return null;

  const totalCount = results.length;
  const totalPages = Math.ceil(totalCount / pageSize);
  const safePage = Math.min(Math.max(currentPage, 1), totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, totalCount);
  const paginatedResults = results.slice(startIndex, endIndex);

  return (
    <div className="results-table-wrapper">
      <div className="results-table-scroll">
        <table className="results-table">
          <thead>
            <tr>
              <th>Ser No</th>
              <th>Type of Document</th>
              <th>MISO WE/PE No</th>
              <th>WE/PE Title</th>
              <th>Vetted By</th>
              <th>Vetted In</th>
              <th>Status</th>
              <th>Arm/Service</th>
              <th>Sponsor Dte</th>
              <th>View Data</th>
              <th>View Linked SUS</th>
            </tr>
          </thead>
          <tbody>
            {paginatedResults.map((row, index) => (
              <tr key={row.id}>
                <td>{startIndex + index + 1}</td>
                <td>{row.type_of_doc || "NA"}</td>
                <td>{row.miso_we_pe_no || "NA"}</td>
                <td>{row.we_pe_title || "NA"}</td>
                <td>{row.vetted_by || row.created_by || "NA"}</td>
                <td>{row.vetted_in || row.arm_service || "NA"}</td>
                <td>
                  <span className="badge badge-success" style={{ background: "#dcfce7", color: "#166534", padding: "4px 10px", borderRadius: "12px", fontSize: "12px", fontWeight: "600" }}>
                    Approved
                  </span>
                </td>
                <td>{row.arm_service || "NA"}</td>
                <td>{row.sponsor_directorate || "NA"}</td>
                <td>
                  <button className="action-btn" onClick={() => onViewData(row)}>
                    <Eye size={14} />
                    View Data
                  </button>
                </td>
                <td>
                  <button className="action-btn" onClick={() => onViewLinkedSus(row)}>
                    <Link2 size={14} />
                    View Linked SUS
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {totalPages > 1 && (
        <div className="pagination-bar" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "12px 16px", borderTop: "1px solid #e2e8f0", background: "#ffffff" }}>
          <div style={{ fontSize: "13px", color: "#64748b" }}>
            Showing {startIndex + 1} to {endIndex} of {totalCount} records
          </div>
          <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
            <button
              className="btn btn-outline"
              disabled={safePage === 1}
              onClick={() => setCurrentPage((p) => p - 1)}
              style={{ padding: "4px 12px", fontSize: "12px" }}
            >
              Previous
            </button>
            <span style={{ fontSize: "13px", color: "#334155", fontWeight: "600" }}>
              Page {safePage} of {totalPages}
            </span>
            <button
              className="btn btn-outline"
              disabled={safePage === totalPages}
              onClick={() => setCurrentPage((p) => p + 1)}
              style={{ padding: "4px 12px", fontSize: "12px" }}
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function ViewDataModal({ row, onClose }) {
  const misoWePeNo = row.miso_we_pe_no;
  const [loading, setLoading] = useState(true);
  const [relatedResults, setRelatedResults] = useState({
    standardAuth: [],
    transportMod: [],
    incDec: [],
    inLieu: [],
  });

  useEffect(() => {
    let cancelled = false;

    async function loadRelatedRecords() {
      if (!misoWePeNo) {
        if (!cancelled) setLoading(false);
        return;
      }
      setLoading(true);
      const [standardAuth, transportMod, incDec, inLieu] = await Promise.allSettled([
        searchStandardAuth({ misoWePeNo, status: "Approved" }),
        searchTransportModification({ misoWePeNo, status: "Approved" }),
        searchIncDecNotes({ misoWePeNo, status: "Approved" }),
        searchInLieu({ misoWePeNo, status: "Approved" }),
      ]);
      if (cancelled) return;

      setRelatedResults({
        standardAuth: standardAuth.status === "fulfilled" ? standardAuth.value : [],
        transportMod: transportMod.status === "fulfilled" ? transportMod.value : [],
        incDec: incDec.status === "fulfilled" ? incDec.value : [],
        inLieu: inLieu.status === "fulfilled" ? inLieu.value : [],
      });
      setLoading(false);
    }

    loadRelatedRecords();
    return () => {
      cancelled = true;
    };
  }, [misoWePeNo]);

  const summaryRows = buildSummaryRows(
    relatedResults.standardAuth,
    relatedResults.transportMod,
    relatedResults.incDec,
    relatedResults.inLieu
  );

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-card view-transport-modal-card" style={{ width: "85%", maxWidth: "1200px" }} onClick={(e) => e.stopPropagation()}>
        <button className="modal-close-icon" title="Close" onClick={onClose}>
          <X size={18} />
        </button>

        <h2 className="page-title">AUTHORISATION DETAILS (VIEW DATA)</h2>
        <p className="page-subtitle">{`MISO WE/PE/FE/GSL NO: ${misoWePeNo || "NA"}`}</p>

        <div className="form-grid" style={{ marginBottom: "20px" }}>
          <div className="form-field">
            <label>Type of Document</label>
            <input type="text" disabled readOnly value={row.type_of_doc || "NA"} />
          </div>
          <div className="form-field">
            <label>MISO WE/PE No</label>
            <input type="text" disabled readOnly value={row.miso_we_pe_no || "NA"} />
          </div>
          <div className="form-field">
            <label>WE/PE Title</label>
            <input type="text" disabled readOnly value={row.we_pe_title || "NA"} />
          </div>
        </div>

        <div className="view-transport-related-sections">
          {loading ? (
            <p className="field-hint">Loading related Transport records...</p>
          ) : (
            <>
              {/* Calculated Summary Table (Key Summary Report) */}
              <div className="entitlement-section entitlement-section-highlighted" style={{ marginBottom: "24px" }}>
                <h3 className="entitlement-section-title">
                  <span>Calculated Authorisation Summary</span>
                  <span className="entitlement-highlight-badge">⭐ Key Summary Report</span>
                </h3>
                {summaryRows.length === 0 ? (
                  <div className="results-placeholder">Data Not Available</div>
                ) : (
                  <div className="results-table-wrapper">
                    <div className="results-table-scroll">
                      <table className="results-table">
                        <thead>
                          <tr>
                            {SUMMARY_COLUMNS.map((col) => (
                              <th key={col.key}>{col.label}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {summaryRows.map((sRow) => (
                            <tr key={sRow.serNo}>
                              {SUMMARY_COLUMNS.map((col) => (
                                <td key={col.key}>{sRow[col.key]}</td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>

              {/* 4 Detail Breakdown Sections */}
              {VIEW_RELATED_SECTIONS.map((section) => (
                <div className="view-transport-related-section" key={section.key} style={{ marginBottom: "20px" }}>
                  <h3 className="section-heading">{section.title}</h3>
                  <SearchResultsTable
                    results={relatedResults[section.key]}
                    columns={section.columns}
                    hideActionColumn
                    searched
                  />
                </div>
              ))}
            </>
          )}
        </div>

        <div className="form-actions" style={{ marginTop: "20px" }}>
          <button className="btn btn-outline" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}

function LinkedSusModal({ row, onClose }) {
  const misoWePeNo = row.miso_we_pe_no;
  const [loading, setLoading] = useState(true);
  const [links, setLinks] = useState([]);

  useEffect(() => {
    let cancelled = false;

    async function loadLinks() {
      if (!misoWePeNo) {
        if (!cancelled) setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const results = await searchLinkDelink({ misoWePeNo, status: "All" });
        if (cancelled) return;
        const activeLinks = results.filter(
          (link) => !link.delink_at && (link.status || "").toUpperCase() !== "REJECTED"
        );
        setLinks(
          activeLinks.map((link) => {
            const unitInfo = findUnitBySusNo(link.sus_no);
            return {
              ...link,
              miso_we_pe_no: misoWePeNo,
              unit_name: unitInfo?.unitName || "NA",
              command: unitInfo?.command || "NA",
              corps: unitInfo?.corps || "NA",
              division: unitInfo?.division || "NA",
              brigade: unitInfo?.brigade || "NA",
              location: unitInfo?.location || "NA",
              arm: unitInfo?.arm || "NA",
            };
          })
        );
      } catch (error) {
        console.error("Failed to load linked SUS:", error);
        if (!cancelled) setLinks([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadLinks();
    return () => {
      cancelled = true;
    };
  }, [misoWePeNo]);

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-card" style={{ width: "80%", maxWidth: "1100px" }} onClick={(e) => e.stopPropagation()}>
        <button className="modal-close-icon" title="Close" onClick={onClose}>
          <X size={18} />
        </button>

        <h2 className="page-title">LINKED UNITS / SUS WITH MISO</h2>
        <p className="page-subtitle">{`MISO WE/PE/FE/GSL NO: ${misoWePeNo || "NA"}`}</p>

        {loading ? (
          <p className="field-hint">Loading linked SUS...</p>
        ) : links.length === 0 ? (
          <div className="results-placeholder">No Data Available</div>
        ) : (
          <div className="results-table-wrapper">
            <div className="results-table-scroll">
              <table className="results-table">
                <thead>
                  <tr>
                    {LINKED_SUS_COLUMNS.map(([label]) => (
                      <th key={label}>{label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {links.map((link, index) => (
                    <tr key={link.id || index}>
                      {LINKED_SUS_COLUMNS.map(([label, getValue]) => (
                        <td key={label}>{getValue(link, index)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div className="form-actions" style={{ marginTop: "20px" }}>
          <button className="btn btn-outline" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}

function TransportUeVetting() {
  const [formData, setFormData] = useState(initialFormState);
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [toastMessage, setToastMessage] = useState("");
  const [toastVisible, setToastVisible] = useState(false);
  const [viewDataRow, setViewDataRow] = useState(null);
  const [linkedSusRow, setLinkedSusRow] = useState(null);

  const [armServiceOptions, setArmServiceOptions] = useState([]);
  const [sponsorDirectorateOptions, setSponsorDirectorateOptions] = useState([]);

  const FALLBACK_OPTIONS = {
    ARM_SERVICE: ["Army", "Navy", "Air Force"],
    SPONSOR_DIRECTORATE: ["Directorate A", "Directorate B", "Directorate C"],
  };
  const toOptionShape = (codes) => codes.map((code, index) => ({ id: `fallback-${index}`, unique_code: code }));

  const executeSearch = async (formState) => {
    setLoading(true);
    try {
      const data = await searchVetting({
        typeOfDoc: formState.typeOfDoc,
        misoWePeNo: formState.misoWePeNo,
        wePeTitle: formState.wePeTitle,
        armService: formState.armService,
        sponsorDirectorate: formState.sponsorDirectorate,
        searchOperator: formState.searchOperator,
      });
      setResults(data);
    } catch (error) {
      console.error("Vetting search failed:", error);
      showToast("Search failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };



  useEffect(() => {
    let cancelled = false;

    async function loadLookup(domainId, setter) {
      try {
        const options = await getLookupOptions(domainId);
        if (cancelled) return;
        if (options && options.length > 0) {
          setter(options);
        } else {
          setter(toOptionShape(FALLBACK_OPTIONS[domainId]));
        }
      } catch (error) {
        console.error(`Failed to load lookup options for domain '${domainId}':`, error);
        if (!cancelled) setter(toOptionShape(FALLBACK_OPTIONS[domainId]));
      }
    }

    loadLookup("ARM_SERVICE", setArmServiceOptions);
    loadLookup("SPONSOR_DIRECTORATE", setSponsorDirectorateOptions);

    return () => {
      cancelled = true;
    };
  }, []);

  const showToast = (message) => {
    setToastMessage(message);
    setToastVisible(true);
    setTimeout(() => setToastVisible(false), 3000);
  };

  const handleChange = (field, value) => {
    setFormData((prev) => {
      const next = { ...prev, [field]: value };
      if (field === "misoWePeNo" && !value) {
        next.wePeTitle = "";
        next.armService = "";
        next.sponsorDirectorate = "";
      }
      if (field === "wePeTitle" && !value) {
        next.misoWePeNo = "";
        next.armService = "";
        next.sponsorDirectorate = "";
      }
      return next;
    });
  };

  const applyDocumentSelection = async (opt) => {
    setFormData((prev) => ({
      ...prev,
      misoWePeNo: opt.miso_we_pe || "",
      wePeTitle: opt.we_pe_title || "",
    }));
    if (!opt.id) return;
    try {
      const full = await getCaptureTitleById(opt.id);
      setFormData((prev) => ({
        ...prev,
        armService: full.arm_service || "",
        sponsorDirectorate: full.sponsor_directorate || "",
      }));
    } catch (error) {
      console.error("Failed to auto-fetch Arm/Service and Sponsor Directorate:", error);
    }
  };

  const handleClear = () => {
    setFormData(initialFormState);
    setResults([]);
    setSearched(false);
  };

  const handleSearch = () => {
    setSearched(true);
    executeSearch(formData);
  };

  return (
    <div className="capture-title-page">
      <Toast message={toastMessage} visible={toastVisible} />

      <div className="panel-head">
        <div className="panel-head__text">
          <h2 className="page-title">VETTING — MISO WE/PE/FE/GSL AUTHORISATION & LINKAGE</h2>
          <p className="page-subtitle">Read-only verification module for Approved & Linked MISO documents</p>
        </div>
      </div>

      <div className="capture-form-card">
        <div className="form-grid">

          <div className="form-field full-width">
            <label>Type of Document <span className="required">*</span></label>
            <div className="radio-group">
              {["WE", "PE", "FE", "GSL"].map((option) => (
                <label key={option} className="radio-option">
                  <input
                    type="radio"
                    name="typeOfDoc"
                    checked={formData.typeOfDoc === option}
                    onChange={() => handleChange("typeOfDoc", option)}
                  />
                  <span>{option}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="form-field">
            <label>MISO WE/PE No</label>
            <AsyncAutocompleteField
              placeholder="Search"
              value={formData.misoWePeNo}
              onChange={(text) => handleChange("misoWePeNo", text)}
              fetchOptions={searchMisoWePeNoDetailed}
              optionLabelKey="miso_we_pe"
              showAllOnFocus
              onSelect={(opt) => applyDocumentSelection(opt)}
            />
          </div>

          <div className="form-field">
            <label>WE/PE Title</label>
            <AsyncAutocompleteField
              placeholder="Search"
              value={formData.wePeTitle}
              onChange={(text) => handleChange("wePeTitle", text)}
              fetchOptions={searchWePeTitleDetailed}
              optionLabelKey="we_pe_title"
              onSelect={(opt) => applyDocumentSelection(opt)}
            />
          </div>

          <div className="form-field">
            <label>Arm/Service</label>
            <CustomSelect
              value={formData.armService}
              onChange={(e) => handleChange("armService", e.target.value)}
            >
              <option value="">SELECT</option>
              {armServiceOptions.map((option) => (
                <option key={option.id} value={option.unique_code}>
                  {option.unique_code}
                </option>
              ))}
            </CustomSelect>
          </div>

          <div className="form-field">
            <label>Sponsor Directorate</label>
            <CustomSelect
              value={formData.sponsorDirectorate}
              onChange={(e) => handleChange("sponsorDirectorate", e.target.value)}
            >
              <option value="">SELECT</option>
              {sponsorDirectorateOptions.map((option) => (
                <option key={option.id} value={option.unique_code}>
                  {option.unique_code}
                </option>
              ))}
            </CustomSelect>
          </div>

        </div>

        <div className="form-actions">
          <button className="btn btn-outline" onClick={handleClear}>Clear</button>
          <button className="btn btn-primary" onClick={handleSearch}>Search</button>
        </div>
      </div>

      {searched && (
        <div className="capture-search-results" style={{ marginTop: "24px" }}>
          {loading ? (
            <p className="field-hint" style={{ padding: "16px" }}>Loading eligible MISO documents...</p>
          ) : results.length === 0 ? (
            <div className="results-placeholder" style={{ padding: "20px" }}>
              No Approved & Linked MISO documents found matching search criteria.
            </div>
          ) : (
            <ResultsTable
              results={results}
              onViewData={setViewDataRow}
              onViewLinkedSus={setLinkedSusRow}
            />
          )}
        </div>
      )}

      {viewDataRow && <ViewDataModal row={viewDataRow} onClose={() => setViewDataRow(null)} />}
      {linkedSusRow && <LinkedSusModal row={linkedSusRow} onClose={() => setLinkedSusRow(null)} />}
    </div>
  );
}

export default TransportUeVetting;
