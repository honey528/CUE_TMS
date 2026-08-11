import React, { useState, useEffect, useRef, useCallback, useMemo, Fragment } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Lock, Pencil, Trash2, XCircle, CheckCircle2, Unlink2, ChevronLeft, ChevronRight, RotateCcw, Search } from "lucide-react";


import Toast from "../components/Toast";
import AutocompleteField from "../components/AutocompleteField";
import AsyncAutocompleteField from "../components/AsyncAutocompleteField";
import SearchResultsTable from "../components/SearchResultsTable";
import ConfirmModal from "../components/ConfirmModal";
import ApproveConfirmModal from "../components/ApproveConfirmModal";
import CustomSelect from "../components/CustomSelect";
import { searchMisoWePeNoDetailed } from "../services/captureTitleService";
import {
  saveLinkDelink,
  updateLinkDelink,
  searchLinkDelink,
  approveLinkDelink,
  rejectLinkDelink,
  delinkLinkDelink,
  deleteLinkDelinkRecord,
  saveLinkDelinkDetails,
  getLinkDelinkById,
  getLinkDelinkDetails,
} from "../services/linkDelinkService";

import { printHtml } from "../utils/printHtml";
import { validateUpdateData } from "../utils/editValidation";
// "Show Records" on the Link tab reuses the same 4-module related-records
// fetch pattern as ViewWePeModal in captureTitle.jsx (Promise.allSettled
// across each module's own search endpoint, filtered to this MISO WE/PE No
// + status Approved) rather than a new combined backend endpoint.
import { searchStandardAuth } from "../services/standardAuthService";
import { searchTransportModification } from "../services/transportModificationService";
import { searchIncDecNotes } from "../services/incDecNotesService";
import { searchInLieu } from "../services/inlieuService";
import "./CaptureTitle.css";

// SUS No <-> Unit Name — TEMPORARY mock data, per confirmed business
// constraint: no SUS/Unit master table exists in the real DB yet
// (introspection confirmed no %SUS%/%UNIT% tables). cue_tms_link_delink
// only stores sus_no as free text (VARCHAR2(8), no FK) - unit_name is
// resolved client-side from this list purely for display/autocomplete
// convenience, same convention as the mock vehicle/MCT arrays used
// elsewhere (Inc/Dec Notes, Transport Modification, In-Lieu).
// Extended with the ORBAT fields shown in the "ORBAT DETAILS" reference
// screenshot (Command/Corps/Division/Brigade/Location/Arm) - same mock-data
// justification as above, since no real ORBAT master table exists either.
const mockUnits = Array.from({ length: 30 }, (_, i) => {
  const num = i + 1;
  const susNo = `SUS${String(num).padStart(5, "0")}`;
  const commands = ["Northern Command", "Western Command", "Eastern Command", "Southern Command", "Central Command"];
  const corpsList = ["XV Corps", "X Corps", "III Corps", "XXI Corps", "V Corps"];
  const arms = ["Infantry", "Armoured Corps", "Artillery", "Signals", "Corps of Engineers"];
  const locations = ["Srinagar", "Jalandhar", "Dimapur", "Pune", "Lucknow"];
  const types = ["Infantry Battalion", "Armoured Regiment", "Artillery Brigade", "Signal Company", "Engineer Battalion"];
  const idx = i % 5;

  return {
    id: num,
    susNo,
    unitName: `${num} ${types[idx]}`,
    command: commands[idx],
    corps: corpsList[idx],
    division: `${num} Division`,
    brigade: `${num} Brigade`,
    location: locations[idx],
    arm: arms[idx],
  };
});

function findUnitBySusNo(susNo) {
  const normalized = (susNo || "").trim().toUpperCase();
  if (!normalized) return null;
  const match = mockUnits.find((u) => u.susNo.trim().toUpperCase() === normalized);
  if (match) return match;

  const numMatch = normalized.match(/\d+/);
  const num = numMatch ? parseInt(numMatch[0], 10) : 1;
  const commands = ["Northern Command", "Western Command", "Eastern Command", "Southern Command", "Central Command"];
  const corpsList = ["XV Corps", "X Corps", "III Corps", "XXI Corps", "V Corps"];
  const arms = ["Infantry", "Armoured Corps", "Artillery", "Signals", "Corps of Engineers"];
  const locations = ["Srinagar", "Jalandhar", "Dimapur", "Pune", "Lucknow"];
  const idx = Math.abs(num - 1) % 5;

  return {
    id: num,
    susNo: normalized,
    unitName: `${num} Infantry Battalion`,
    command: commands[idx],
    corps: corpsList[idx],
    division: `${num} Division`,
    brigade: `${num} Brigade`,
    location: locations[idx],
    arm: arms[idx],
  };
}

function findUnitByUnitName(unitName) {
  const normalized = (unitName || "").trim().toUpperCase();
  if (!normalized) return null;
  return mockUnits.find((u) => u.unitName.trim().toUpperCase() === normalized) || null;
}


// "ORBAT DETAILS" table shown on the Link tab's Search result, before the
// Standard Auth / Modification / Inc-Dec / In-Lieu "Show Records" sections
// - column set matches the reference screenshot exactly.
const ORBAT_COLUMNS = [
  ["Ser No", (row, index) => index + 1],
  ["SUS No", (row) => row.susNo || "NA"],
  ["Unit Name", (row) => row.unitName || "NA"],
  ["Command", (row) => row.command || "NA"],
  ["Corps", (row) => row.corps || "NA"],
  ["Division", (row) => row.division || "NA"],
  ["Brigade", (row) => row.brigade || "NA"],
  ["Location", (row) => row.location || "NA"],
  ["Arm", (row) => row.arm || "NA"],
];

const initialLinkState = {
  susNo: "",
  unitName: "",
  typeOfDoc: "",
  misoWePeNo: "",
  wePeTitle: "",
};

const initialDelinkState = {
  susNo: "",
  unitName: "",
  misoWePeNo: "",
  tableTitle: "",
  remarks: "",
  linkId: null,
};

const initialSearchState = {
  susNo: "",
  unitName: "",
  typeOfDoc: "",
  misoWePeNo: "",
  status: "",
};

const emptyRelatedResults = { standardAuth: [], transportMod: [], incDec: [], inLieu: [] };

// Link tab's own required-field validation. Save still needs all 3 - you
// can't create a meaningful link without knowing which document it's for -
// but Search only needs SUS No: with just that, it shows ORBAT unit
// details; only once Type of Document + MISO WE/PE No are also filled does
// it additionally pull in the "Show Records" section for that MISO WE/PE
// No (see handleLinkSearch).
const LINK_REQUIRED_FIELDS = ["susNo", "typeOfDoc", "misoWePeNo"];
const LINK_SEARCH_REQUIRED_FIELDS = ["susNo"];
const LINK_FIELD_LABELS = {
  susNo: "SUS No",
  typeOfDoc: "Type of Document",
  misoWePeNo: "MISO WE/PE No",
};

function getMissingLinkFields(linkData) {
  return LINK_REQUIRED_FIELDS.filter((field) => !linkData[field]);
}

function getMissingLinkSearchFields(linkData) {
  return LINK_SEARCH_REQUIRED_FIELDS.filter((field) => !linkData[field]);
}

// Read-only column sets for the Link tab's "Show Records" section - one per
// related module, mirroring the same field-for-field shape used by
// ViewWePeModal's "View for Transport" section in captureTitle.jsx.
const STANDARD_AUTH_COLUMNS = [
  ["MISO WE/PE No", (row) => row.miso_we_pe_no || "NA"],
  ["MCT No", (row) => row.mct_no || "NA"],
  ["Veh Nomenclature", (row) => row.veh_nomenclature || "NA"],
  ["Authorisation", (row) => row.authorisation ?? "NA"],
];

const TRANSPORT_MOD_AUTH_TYPE_DISPLAY = { INC: "Increase", DEC: "Decrease" };
const TRANSPORT_MOD_COLUMNS = [
  ["MISO WE/PE No", (row) => row.miso_we_pe_no || "NA"],
  ["MCT No", (row) => row.mct_no || "NA"],
  ["Veh Nomenclature", (row) => row.veh_nomenclature || "NA"],
  ["Modification", (row) => row.modification || "NA"],
  ["Base Authorisation", (row) => row.base_authorisation ?? "NA"],
  [
    "Amt of Incr/Decr",
    (row) =>
      row.mod_auth_amount == null
        ? "NA"
        : `${TRANSPORT_MOD_AUTH_TYPE_DISPLAY[row.mod_auth_operation_type] || ""} ${row.mod_auth_amount}`.trim(),
  ],
];

const INC_DEC_AUTH_TYPE_DISPLAY = { INC: "Increase", DEC: "Decrease" };
const INC_DEC_COLUMNS = [
  ["MISO WE/PE No", (row) => row.miso_we_pe_no || "NA"],
  ["MCT No", (row) => row.mct_no || "NA"],
  ["Veh Nomenclature", (row) => row.veh_nomenclature || "NA"],
  ["Gen Notes Condition", (row) => row.gen_notes_cond || "NA"],
  ["Base Authorisation", (row) => row.base_authorisation ?? "NA"],
  [
    "Amt of Incr/Dec",
    (row) =>
      row.notes_auth_value == null
        ? "NA"
        : `${INC_DEC_AUTH_TYPE_DISPLAY[row.notes_auth_type] || ""} ${row.notes_auth_value}`.trim(),
  ],
];

const INLIEU_COLUMNS = [
  ["MISO WE/PE No", (row) => row.miso_we_pe_no || "NA"],
  ["Standard Vehicle", (row) => row.std_veh_nomenclature || "NA"],
  ["In-Lieu Vehicle", (row) => row.inlieu_veh_nomenclature || "NA"],
  ["Condition", (row) => row.condition || "NA"],
  ["In Lieu Authorisation", (row) => row.inlieu_auth_value ?? "NA"],
];

const LINK_RELATED_SECTIONS = [
  { key: "standardAuth", title: "Standard Authorisation", columns: STANDARD_AUTH_COLUMNS },
  { key: "transportMod", title: "Authorisation of Transport Under Modification", columns: TRANSPORT_MOD_COLUMNS },
  { key: "incDec", title: "Incr/Decr General Notes Of Transport", columns: INC_DEC_COLUMNS },
  { key: "inLieu", title: "In Lieu Authorisation", columns: INLIEU_COLUMNS },
];// Search Link tab's results grid with single View column
const getSearchColumns = (onOpenDetail) => [
  ["Ser No", (row, index) => index + 1],
  ["SUS No", (row) => row.sus_no || "NA"],
  ["Unit Name", (row) => findUnitBySusNo(row.sus_no)?.unitName || "NA"],
  ["Type", (row) => row.type_of_doc || "NA"],
  ["MISO WE/PE No", (row) => row.miso_we_pe_no || "NA"],
  ["WE/PE Title", (row) => row.we_pe_title || "NA"],
  [
    "View",
    (row) => (
      <button
        type="button"
        className="mod-view-more-btn"
        style={{ padding: "3px 10px", fontSize: "12px", width: "auto" }}
        onClick={() => onOpenDetail && onOpenDetail(row, "all")}
      >
        View
      </button>
    ),
  ],
  ["Status", (row) => row.status || "NA"],
];

const SEARCH_COLUMNS = getSearchColumns(() => {});


function LinkedDetailsModal({ isOpen, onClose, record, sectionKey, details, loading }) {
  if (!isOpen) return null;

  const titleMap = {
    standardAuth: "Linked Standard Authorisations",
    transportMod: "Linked Modifications",
    incDec: "Linked General Notes (Footnotes)",
    inLieu: "Linked In-Lieu Authorisations",
    all: "Linked Transaction Details",
  };

  const formatMctDisplay = (mctNo, vehNom) => {
    const hasMct = mctNo && mctNo !== "NA";
    const hasVeh = vehNom && vehNom !== "NA" && vehNom !== "In-Lieu Vehicle";
    if (!hasMct && !hasVeh) return "NA";
    const strMct = hasMct ? String(mctNo).trim() : "";
    const isGuid = strMct && /^[0-9a-fA-F]{32}$/.test(strMct);
    if (isGuid) {
      return hasVeh ? vehNom : "NA";
    }
    if (hasMct && hasVeh) {
      return `${strMct} (${vehNom})`;
    }
    return strMct || vehNom || "NA";
  };

  const stdList = details?.standard_auth || [];
  const modList = details?.modifications || [];
  const footList = details?.footnotes || [];
  const inLieuList = details?.inlieu || [];

  const hasAnyRecords = stdList.length > 0 || modList.length > 0 || footList.length > 0 || inLieuList.length > 0;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-card"
        style={{
          width: "70%",
          maxWidth: "70%",
          padding: "24px 28px",
          borderRadius: "14px",
          boxShadow: "0 12px 32px rgba(15, 23, 42, 0.18)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px" }}>
          <h3 className="section-heading" style={{ margin: 0, fontSize: "16px", fontWeight: 700, letterSpacing: "0.04em", borderBottom: "none" }}>
            {titleMap[sectionKey] || "Linked Transaction Details"}
          </h3>
          <button
            type="button"
            className="action-icon-btn"
            style={{ width: "30px", height: "30px", borderRadius: "50%" }}
            onClick={onClose}
            title="Close"
          >
            ✕
          </button>
        </div>

        {record && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "24px",
              background: "#f8fafc",
              padding: "10px 16px",
              borderRadius: "8px",
              border: "1px solid #e2e8f0",
              marginBottom: "18px",
              fontSize: "13px",
              color: "#334155",
            }}
          >
            <div>
              <span style={{ color: "#64748b", fontWeight: 500 }}>SUS No:</span>{" "}
              <strong style={{ color: "#0f172a" }}>{record.sus_no}</strong>
            </div>
            <div style={{ width: "1px", height: "14px", backgroundColor: "#cbd5e1" }} />
            <div>
              <span style={{ color: "#64748b", fontWeight: 500 }}>Unit Name:</span>{" "}
              <strong style={{ color: "#0f172a" }}>{findUnitBySusNo(record.sus_no)?.unitName || "NA"}</strong>
            </div>
            <div style={{ width: "1px", height: "14px", backgroundColor: "#cbd5e1" }} />
            <div>
              <span style={{ color: "#64748b", fontWeight: 500 }}>MISO WE/PE No:</span>{" "}
              <strong style={{ color: "#0f172a" }}>{record.miso_we_pe_no}</strong>
            </div>
          </div>
        )}

        {loading ? (
          <div className="results-placeholder" style={{ padding: "36px", textAlign: "center", color: "#64748b" }}>
            Loading details...
          </div>
        ) : !hasAnyRecords ? (
          <div className="results-placeholder" style={{ padding: "36px", textAlign: "center", color: "#64748b" }}>
            No records linked for this transaction.
          </div>
        ) : (
          <div className="results-table-scroll" style={{ maxHeight: "420px", overflowY: "auto", paddingRight: "4px" }}>
            {stdList.length > 0 && (
              <div style={{ marginBottom: "20px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "8px" }}>
                  <div style={{ width: "3px", height: "14px", backgroundColor: "var(--accent, #14568c)", borderRadius: "2px" }} />
                  <h4 style={{ fontSize: "13px", fontWeight: 700, color: "var(--accent, #14568c)", margin: 0, textTransform: "uppercase", letterSpacing: "0.03em" }}>
                    Standard Authorisations
                  </h4>
                </div>
                <div className="results-table-wrapper" style={{ marginTop: 0 }}>
                  <table className="results-table">
                    <thead>
                      <tr>
                        <th style={{ textAlign: "left", width: "45%" }}>MCT No / Vehicle</th>
                        <th style={{ textAlign: "center", width: "30%" }}>Base Authorisation</th>
                        <th style={{ textAlign: "center", width: "25%" }}>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {stdList.map((item, idx) => (
                        <tr key={item.detail_id || idx}>
                          <td style={{ textAlign: "left" }}>{formatMctDisplay(item.mct_no, item.veh_nomenclature)}</td>
                          <td style={{ textAlign: "center" }}>{item.authorisation ?? "NA"}</td>
                          <td style={{ textAlign: "center" }}>
                            <span className={`status-badge status-${(item.status || "").toLowerCase()}`}>{item.status}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {modList.length > 0 && (
              <div style={{ marginBottom: "20px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "8px" }}>
                  <div style={{ width: "3px", height: "14px", backgroundColor: "var(--accent, #14568c)", borderRadius: "2px" }} />
                  <h4 style={{ fontSize: "13px", fontWeight: 700, color: "var(--accent, #14568c)", margin: 0, textTransform: "uppercase", letterSpacing: "0.03em" }}>
                    Authorisation of Transport Under Modification
                  </h4>
                </div>
                <div className="results-table-wrapper" style={{ marginTop: 0 }}>
                  <table className="results-table">
                    <thead>
                      <tr>
                        <th style={{ textAlign: "left" }}>MCT No / Vehicle</th>
                        <th style={{ textAlign: "left" }}>Modification</th>
                        <th style={{ textAlign: "left" }}>Scenario</th>
                        <th style={{ textAlign: "center" }}>Base Auth</th>
                        <th style={{ textAlign: "center" }}>Amount</th>
                        <th style={{ textAlign: "center" }}>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {modList.map((item, idx) => (
                        <tr key={item.detail_id || idx}>
                          <td style={{ textAlign: "left" }}>{formatMctDisplay(item.mct_no, item.veh_nomenclature)}</td>
                          <td style={{ textAlign: "left" }}>{item.modification || "NA"}</td>
                          <td style={{ textAlign: "left" }}>{item.mod_scenario || "NA"}</td>
                          <td style={{ textAlign: "center" }}>{item.base_authorisation ?? 0}</td>
                          <td style={{ textAlign: "center" }}>{item.mod_auth_operation_type} {item.mod_auth_amount}</td>
                          <td style={{ textAlign: "center" }}>
                            <span className={`status-badge status-${(item.status || "").toLowerCase()}`}>{item.status}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {footList.length > 0 && (
              <div style={{ marginBottom: "20px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "8px" }}>
                  <div style={{ width: "3px", height: "14px", backgroundColor: "var(--accent, #14568c)", borderRadius: "2px" }} />
                  <h4 style={{ fontSize: "13px", fontWeight: 700, color: "var(--accent, #14568c)", margin: 0, textTransform: "uppercase", letterSpacing: "0.03em" }}>
                    Incr/Decr General Notes Of Transport
                  </h4>
                </div>
                <div className="results-table-wrapper" style={{ marginTop: 0 }}>
                  <table className="results-table">
                    <thead>
                      <tr>
                        <th style={{ textAlign: "left" }}>MCT No / Vehicle</th>
                        <th style={{ textAlign: "left" }}>Scenario</th>
                        <th style={{ textAlign: "center" }}>Base Auth</th>
                        <th style={{ textAlign: "center" }}>Amount</th>
                        <th style={{ textAlign: "left" }}>Condition</th>
                        <th style={{ textAlign: "center" }}>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {footList.map((item, idx) => (
                        <tr key={item.detail_id || idx}>
                          <td style={{ textAlign: "left" }}>{formatMctDisplay(item.mct_no, item.veh_nomenclature)}</td>
                          <td style={{ textAlign: "left" }}>{item.notes_scenario || "NA"}</td>
                          <td style={{ textAlign: "center" }}>{item.base_authorisation ?? 0}</td>
                          <td style={{ textAlign: "center" }}>{item.notes_auth_type} {item.notes_auth_value}</td>
                          <td style={{ textAlign: "left" }}>{item.gen_notes_cond || "NA"}</td>
                          <td style={{ textAlign: "center" }}>
                            <span className={`status-badge status-${(item.status || "").toLowerCase()}`}>{item.status}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {inLieuList.length > 0 && (
              <div style={{ marginBottom: "20px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "8px" }}>
                  <div style={{ width: "3px", height: "14px", backgroundColor: "var(--accent, #14568c)", borderRadius: "2px" }} />
                  <h4 style={{ fontSize: "13px", fontWeight: 700, color: "var(--accent, #14568c)", margin: 0, textTransform: "uppercase", letterSpacing: "0.03em" }}>
                    In-Lieu Authorisations
                  </h4>
                </div>
                <div className="results-table-wrapper" style={{ marginTop: 0 }}>
                  <table className="results-table">
                    <thead>
                      <tr>
                        <th style={{ textAlign: "left" }}>Standard MCT / Vehicle</th>
                        <th style={{ textAlign: "left" }}>In-Lieu MCT / Vehicle</th>
                        <th style={{ textAlign: "center" }}>In-Lieu Auth</th>
                        <th style={{ textAlign: "left" }}>Condition</th>
                        <th style={{ textAlign: "center" }}>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {inLieuList.map((item, idx) => (
                        <tr key={item.detail_id || idx}>
                          <td style={{ textAlign: "left" }}>{formatMctDisplay(item.std_mct_no, item.std_veh_nomenclature)}</td>
                          <td style={{ textAlign: "left" }}>{formatMctDisplay(item.inlieu_mct_no, item.inlieu_veh_nomenclature)}</td>
                          <td style={{ textAlign: "center" }}>{item.inlieu_auth_value ?? "NA"}</td>
                          <td style={{ textAlign: "left" }}>{item.condition || "NA"}</td>
                          <td style={{ textAlign: "center" }}>
                            <span className={`status-badge status-${(item.status || "").toLowerCase()}`}>{item.status}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        <div style={{ marginTop: "18px", paddingTop: "12px", borderTop: "1px solid #f1f5f9", textAlign: "right" }}>
          <button type="button" className="btn btn-outline" style={{ padding: "6px 22px", borderRadius: "6px", fontSize: "13px", fontWeight: 600 }} onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

// Renders one "Show Records" section on the Link tab. Supports hideCheckbox
// to omit checkbox column and pagination + quick search for each section.
function CheckboxRecordsSection({ title, results, columns, sectionKey, selectedKeys, onToggle, hideCheckbox }) {
  const [currentPage, setCurrentPage] = useState(1);
  const [quickSearch, setQuickSearch] = useState("");

  useEffect(() => {
    setCurrentPage(1);
  }, [results, quickSearch]);

  const filteredResults = useMemo(() => {
    if (!quickSearch.trim()) return results;
    const term = quickSearch.trim().toLowerCase();
    return results.filter((row) =>
      Object.values(row).some(
        (val) => val != null && String(val).toLowerCase().includes(term)
      )
    );
  }, [results, quickSearch]);

  const totalCount = filteredResults.length;
  const isPaginated = totalCount > 5;
  const totalPages = isPaginated ? Math.ceil(totalCount / 5) : 1;
  const safePage = Math.min(Math.max(currentPage, 1), totalPages);
  const startIndex = (safePage - 1) * 5;
  const endIndex = Math.min(startIndex + 5, totalCount);
  const displayResults = isPaginated ? filteredResults.slice(startIndex, endIndex) : filteredResults;

  return (
    <div className="view-transport-related-section">
      <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "12px" }}>
        {results.length > 0 && (
          <div className="quick-search-wrapper" style={{ width: "220px" }}>
            <Search size={14} className="quick-search-icon" />
            <input
              type="text"
              className="quick-search-input"
              placeholder="Quick search..."
              value={quickSearch}
              onChange={(e) => setQuickSearch(e.target.value)}
            />
          </div>
        )}
        <h3 className="section-heading" style={{ margin: 0 }}>{title}</h3>
      </div>

      {results.length === 0 ? (
        <div className="results-placeholder">Data Not Available</div>
      ) : filteredResults.length === 0 ? (
        <div className="results-placeholder">No matching records found for "{quickSearch}"</div>
      ) : (
        <div className="results-table-wrapper">
          <div className="results-table-scroll">
            <table className="results-table">
              <thead>
                <tr>
                  {!hideCheckbox && <th className="col-checkbox"></th>}
                  {columns.map(([label, , className]) => (
                    <th key={label} className={className}>{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {displayResults.map((row) => {
                  const rowKey = `${sectionKey}-${row.id}`;
                  return (
                    <tr key={row.id}>
                      {!hideCheckbox && (
                        <td className="col-checkbox">
                          <input
                            type="checkbox"
                            checked={selectedKeys.has(rowKey)}
                            onChange={() => onToggle(rowKey)}
                          />
                        </td>
                      )}
                      {columns.map(([label, getValue, className]) => {
                        const value = getValue(row);
                        return (
                          <td key={label} className={className} title={typeof value === "string" ? value : undefined}>
                            {value}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {isPaginated && (
            <div className="pagination-bar">
              <div className="pagination-info">
                Showing {startIndex + 1}-{endIndex} of {totalCount} records (Page {safePage} of {totalPages})
              </div>
              <div className="pagination-controls">
                <button
                  type="button"
                  className="pagination-btn pagination-btn-back"
                  disabled={safePage === 1}
                  onClick={() => setCurrentPage(1)}
                  title="Go to First Page"
                >
                  <RotateCcw size={13} /> Back
                </button>

                <button
                  type="button"
                  className="pagination-btn pagination-btn-prev"
                  disabled={safePage === 1}
                  onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))}
                  title="Previous Page"
                >
                  <ChevronLeft size={14} /> Prev
                </button>

                <div className="pagination-numbers">
                  {Array.from({ length: totalPages }, (_, i) => i + 1).map((num) => (
                    <button
                      key={num}
                      type="button"
                      className={`pagination-number-btn ${num === safePage ? "active" : ""}`}
                      onClick={() => setCurrentPage(num)}
                    >
                      {num}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  className="pagination-btn pagination-btn-next"
                  disabled={safePage === totalPages}
                  onClick={() => setCurrentPage((prev) => Math.min(prev + 1, totalPages))}
                  title="Next Page"
                >
                  Next <ChevronRight size={14} />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// Expandable Modification section with quick search and pagination.
function ModificationDetails({ title, results, sectionKey, selectedKeys, onToggle }) {
  const [expandedIds, setExpandedIds] = useState(new Set());
  const [currentPage, setCurrentPage] = useState(1);
  const [quickSearch, setQuickSearch] = useState("");

  useEffect(() => {
    setCurrentPage(1);
  }, [results, quickSearch]);

  const toggleExpand = (id) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const filteredResults = useMemo(() => {
    if (!quickSearch.trim()) return results;
    const term = quickSearch.trim().toLowerCase();
    return results.filter((row) =>
      Object.values(row).some((val) => val != null && String(val).toLowerCase().includes(term)) ||
      (row.details || []).some((d) =>
        Object.values(d).some((val) => val != null && String(val).toLowerCase().includes(term))
      )
    );
  }, [results, quickSearch]);

  const totalCount = filteredResults.length;
  const isPaginated = totalCount > 5;
  const totalPages = isPaginated ? Math.ceil(totalCount / 5) : 1;
  const safePage = Math.min(Math.max(currentPage, 1), totalPages);
  const startIndex = (safePage - 1) * 5;
  const endIndex = Math.min(startIndex + 5, totalCount);
  const displayResults = isPaginated ? filteredResults.slice(startIndex, endIndex) : filteredResults;

  return (
    <div className="view-transport-related-section">
      <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "12px" }}>
        {results.length > 0 && (
          <div className="quick-search-wrapper" style={{ width: "220px" }}>
            <Search size={14} className="quick-search-icon" />
            <input
              type="text"
              className="quick-search-input"
              placeholder="Quick search..."
              value={quickSearch}
              onChange={(e) => setQuickSearch(e.target.value)}
            />
          </div>
        )}
        <h3 className="section-heading" style={{ margin: 0 }}>{title}</h3>
      </div>

      {results.length === 0 ? (
        <div className="results-placeholder">Data Not Available</div>
      ) : filteredResults.length === 0 ? (
        <div className="results-placeholder">No matching records found for "{quickSearch}"</div>
      ) : (
        <div className="results-table-wrapper">
          <div className="results-table-scroll">
            <table className="results-table">
              <thead>
                <tr>
                  <th className="col-checkbox"></th>
                  <th>Ser No</th>
                  <th>Modification</th>
                  <th>View</th>
                </tr>
              </thead>
              <tbody>
                {displayResults.map((row, idx) => {
                  const rowKey = `${sectionKey}-${row.id}`;
                  const isExpanded = expandedIds.has(row.id);
                  return (
                    <React.Fragment key={row.id}>
                      <tr>
                        <td className="col-checkbox">
                          <input
                            type="checkbox"
                            checked={selectedKeys.has(rowKey)}
                            onChange={() => onToggle(rowKey)}
                          />
                        </td>
                        <td>{startIndex + idx + 1}</td>
                        <td>{row.modification || "NA"}</td>
                        <td>
                          <button
                            type="button"
                            className="mod-view-more-btn"
                            onClick={() => toggleExpand(row.id)}
                          >
                            {isExpanded ? "Hide Details" : "View More Details"}
                          </button>
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="mod-expanded-row">
                          <td colSpan={4}>
                            <div className="mod-nested-table-wrapper">
                              <table className="mod-nested-table">
                                <thead>
                                  <tr>
                                    <th>MCT No</th>
                                    <th>Veh Nomenclature</th>
                                    <th>Base Authorisation</th>
                                    <th>Amt of Incr/Decr</th>
                                    <th>Scenario</th>
                                    <th>Loc/Fmn/Unit</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {(row.details || [row]).map((d, dIdx) => (
                                    <tr key={d.id || dIdx}>
                                      <td>{d.mct_no || "NA"}</td>
                                      <td>{d.veh_nomenclature || "NA"}</td>
                                      <td>{d.base_authorisation ?? 0}</td>
                                      <td>
                                        {d.mod_auth_operation_type == null
                                          ? "NA"
                                          : `${TRANSPORT_MOD_AUTH_TYPE_DISPLAY[d.mod_auth_operation_type] || ""} ${d.mod_auth_amount}`.trim()}
                                      </td>
                                      <td>{d.mod_scenario || "NA"}</td>
                                      <td>{d.mod_scenario_value || "NA"}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>

          {isPaginated && (
            <div className="pagination-bar">
              <div className="pagination-info">
                Showing {startIndex + 1}-{endIndex} of {totalCount} records (Page {safePage} of {totalPages})
              </div>
              <div className="pagination-controls">
                <button
                  type="button"
                  className="pagination-btn pagination-btn-back"
                  disabled={safePage === 1}
                  onClick={() => setCurrentPage(1)}
                  title="Go to First Page"
                >
                  <RotateCcw size={13} /> Back
                </button>

                <button
                  type="button"
                  className="pagination-btn pagination-btn-prev"
                  disabled={safePage === 1}
                  onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))}
                  title="Previous Page"
                >
                  <ChevronLeft size={14} /> Prev
                </button>

                <div className="pagination-numbers">
                  {Array.from({ length: totalPages }, (_, i) => i + 1).map((num) => (
                    <button
                      key={num}
                      type="button"
                      className={`pagination-number-btn ${num === safePage ? "active" : ""}`}
                      onClick={() => setCurrentPage(num)}
                    >
                      {num}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  className="pagination-btn pagination-btn-next"
                  disabled={safePage === totalPages}
                  onClick={() => setCurrentPage((prev) => Math.min(prev + 1, totalPages))}
                  title="Next Page"
                >
                  Next <ChevronRight size={14} />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function EditLinkModal({ isOpen, onClose, record, onUpdated, showToast }) {
  if (!isOpen || !record) return null;

  const [formData, setFormData] = useState({
    susNo: record.sus_no || "",
    unitName: findUnitBySusNo(record.sus_no)?.unitName || "",
    typeOfDoc: record.type_of_doc || "WE",
    misoWePeNo: record.miso_we_pe_no || "",
    wePeTitle: record.we_pe_title || "",
    remarks: record.remarks || "",
  });

  const [relatedResults, setRelatedResults] = useState({
    standardAuth: [],
    transportMod: [],
    incDec: [],
    inLieu: [],
  });
  const [selectedRecordKeys, setSelectedRecordKeys] = useState(new Set());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let isMounted = true;
    async function loadData() {
      setLoading(true);
      try {
        const [sa, tm, id, il] = await Promise.allSettled([
          searchStandardAuth({ misoWePeNo: record.miso_we_pe_no, status: "Approved" }),
          searchTransportModification({ misoWePeNo: record.miso_we_pe_no, status: "Approved" }),
          searchIncDecNotes({ misoWePeNo: record.miso_we_pe_no, status: "Approved" }),
          searchInLieu({ misoWePeNo: record.miso_we_pe_no, status: "Approved" }),
        ]);

        if (!isMounted) return;

        setRelatedResults({
          standardAuth: sa.status === "fulfilled" ? sa.value : [],
          transportMod: tm.status === "fulfilled" ? tm.value : [],
          incDec: id.status === "fulfilled" ? id.value : [],
          inLieu: il.status === "fulfilled" ? il.value : [],
        });

        const details = await getLinkDelinkDetails(record.id);
        if (!isMounted) return;

        const preSelected = new Set();
        if (details.standard_auth) {
          details.standard_auth.forEach((item) => preSelected.add(`standardAuth-${item.standard_auth_id || item.id}`));
        }
        if (details.modifications) {
          details.modifications.forEach((item) => preSelected.add(`transportMod-${item.modification_id || item.id}`));
        }
        if (details.footnotes) {
          details.footnotes.forEach((item) => preSelected.add(`incDec-${item.footnote_id || item.id}`));
        }
        if (details.inlieu) {
          details.inlieu.forEach((item) => preSelected.add(`inLieu-${item.inlieu_id || item.id}`));
        }
        setSelectedRecordKeys(preSelected);
      } catch (err) {
        console.error("Error loading edit modal details:", err);
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    loadData();
    return () => {
      isMounted = false;
    };
  }, [record]);

  const handleToggleRecord = (key) => {
    setSelectedRecordKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handleSaveUpdate = async () => {
    setSaving(true);
    try {
      await updateLinkDelink(record.id, formData);

      const footnoteIds = [];
      const modificationIds = [];
      const inLieuIds = [];

      selectedRecordKeys.forEach((key) => {
        const [prefix, idStr] = key.split("-");
        const numericId = Number(idStr);
        if (!Number.isNaN(numericId)) {
          if (prefix === "incDec") footnoteIds.push(numericId);
          else if (prefix === "transportMod") modificationIds.push(numericId);
          else if (prefix === "inLieu") inLieuIds.push(numericId);
        }
      });

      await saveLinkDelinkDetails(record.id, {
        footnote_ids: footnoteIds,
        modification_ids: modificationIds,
        inlieu_ids: inLieuIds,
      });

      showToast("Link record updated successfully");
      onUpdated();
      onClose();
    } catch (err) {
      console.error("Edit update failed:", err);
      showToast("Failed to update link record. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-card"
        style={{
          width: "75%",
          maxWidth: "75%",
          maxHeight: "90vh",
          overflowY: "auto",
          padding: "28px",
          borderRadius: "16px",
          boxShadow: "0 20px 40px rgba(0, 0, 0, 0.25)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
          <h2 className="page-title" style={{ margin: 0, fontSize: "18px" }}>EDIT LINK SUS NO WITH WE/PE NO</h2>
          <button
            type="button"
            className="btn btn-outline"
            style={{
              padding: "4px 10px",
              minWidth: "auto",
              borderRadius: "50%",
              width: "32px",
              height: "32px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
            onClick={onClose}
          >
            ✕
          </button>
        </div>

        <p className="page-subtitle" style={{ marginBottom: "16px" }}>{`EDITING RECORD #${record.id}`}</p>

        <div className="form-grid" style={{ marginBottom: "20px" }}>
          <div className="form-field">
            <label>SUS No</label>
            <input type="text" value={formData.susNo} disabled readOnly />
          </div>

          <div className="form-field">
            <label>Unit Name</label>
            <input type="text" value={formData.unitName} disabled readOnly />
          </div>

          <div className="form-field">
            <label>Type of Document</label>
            <input type="text" value={formData.typeOfDoc} disabled readOnly />
          </div>

          <div className="form-field">
            <label>MISO WE/PE No</label>
            <input type="text" value={formData.misoWePeNo} disabled readOnly />
          </div>
        </div>

        <h3 className="section-heading" style={{ marginBottom: "16px" }}>
          Associated Records (Select / Deselect)
        </h3>

        {loading ? (
          <div className="results-placeholder" style={{ padding: "32px" }}>
            Loading records and selections...
          </div>
        ) : (
          LINK_RELATED_SECTIONS.map((section) =>
            section.key === "transportMod" ? (
              <ModificationDetails
                key={section.key}
                title={section.title}
                results={relatedResults[section.key]}
                sectionKey={section.key}
                selectedKeys={selectedRecordKeys}
                onToggle={handleToggleRecord}
              />
            ) : (
              <CheckboxRecordsSection
                key={section.key}
                title={section.title}
                results={relatedResults[section.key]}
                columns={section.columns}
                sectionKey={section.key}
                selectedKeys={selectedRecordKeys}
                onToggle={handleToggleRecord}
                hideCheckbox={section.key === "standardAuth"}
              />
            )
          )
        )}

        <div className="form-actions" style={{ marginTop: "24px" }}>
          <button className="btn btn-outline" onClick={onClose}>
            Cancel
          </button>
          <button className="btn btn-primary" onClick={handleSaveUpdate} disabled={saving}>
            {saving ? "Updating..." : "Update"}
          </button>
        </div>
      </div>
    </div>
  );
}

function LinkDelink() {
  // Tab is driven by the URL (/link-delink/:tab) instead of plain local
  // state - see captureTitle.jsx for the full rationale.
  const LINK_DELINK_TABS = ["link", "delink", "search"];
  const { tab } = useParams();
  const navigate = useNavigate();
  const activeTab = LINK_DELINK_TABS.includes(tab) ? tab : "link";
  const setActiveTab = (nextTab) => navigate(`/link-delink/${nextTab}`);

  useEffect(() => {
    if (tab !== activeTab) {
      navigate(`/link-delink/${activeTab}`, { replace: true });
    }
  }, [tab, activeTab, navigate]);

  // ---- Link tab ----
  const [linkData, setLinkData] = useState(initialLinkState);
  const [orbatResults, setOrbatResults] = useState([]);
  const [relatedLoading, setRelatedLoading] = useState(false);
  const [relatedResults, setRelatedResults] = useState(emptyRelatedResults);
  const [linkSearched, setLinkSearched] = useState(false);
  const [selectedRecordKeys, setSelectedRecordKeys] = useState(new Set());
  const [linking, setLinking] = useState(false);
  const [linkFormMode, setLinkFormMode] = useState("create"); // "create" | "edit"
  const [editingLinkId, setEditingLinkId] = useState(null);
  const [initialEditLinkData, setInitialEditLinkData] = useState(null);

  // ---- Edit Link Modal State ----
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editModalRow, setEditModalRow] = useState(null);


  // ---- Delink tab ----
  const [delinkData, setDelinkData] = useState(initialDelinkState);
  const [delinkLookupLoading, setDelinkLookupLoading] = useState(false);
  const [delinkLookupChecked, setDelinkLookupChecked] = useState(false);
  const [delinking, setDelinking] = useState(false);

  // ---- Search Link tab ----
  const [searchData, setSearchData] = useState(initialSearchState);
  const [searchAppliedStatus, setSearchAppliedStatus] = useState(initialSearchState.status);
  const [searchResults, setSearchResults] = useState([]);
  const [searchSearched, setSearchSearched] = useState(false);

  const [approveModalRecord, setApproveModalRecord] = useState(null);
  const [approving, setApproving] = useState(false);
  const [rejectModalRecordId, setRejectModalRecordId] = useState(null);
  const [rejecting, setRejecting] = useState(false);
  const [delinkModalRow, setDelinkModalRow] = useState(null);
  const [delinkingRow, setDelinkingRow] = useState(false);
  const [deleteModalRow, setDeleteModalRow] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [detailModalRow, setDetailModalRow] = useState(null);
  const [detailModalSection, setDetailModalSection] = useState(null);
  const [detailModalData, setDetailModalData] = useState(null);
  const [detailModalLoading, setDetailModalLoading] = useState(false);

  const handleOpenDetailModal = async (row, sectionKey) => {
    setDetailModalRow(row);
    setDetailModalSection(sectionKey);
    setDetailModalOpen(true);
    setDetailModalLoading(true);
    try {
      const data = await getLinkDelinkDetails(row.id);
      setDetailModalData(data);
    } catch (err) {
      console.error("Failed to load details:", err);
      setDetailModalData(null);
    } finally {
      setDetailModalLoading(false);
    }
  };


  const [toastMessage, setToastMessage] = useState("");
  const [toastVisible, setToastVisible] = useState(false);

  const showToast = (message) => {
    setToastMessage(message);
    setToastVisible(true);
    setTimeout(() => setToastVisible(false), 4000);
  };

  // ------------------------------------------------------------------
  // Link tab
  // ------------------------------------------------------------------

  const handleLinkChange = (field, value) => {
    setLinkData((prev) => {
      const next = { ...prev, [field]: value };
      if (field === "susNo") {
        if (!value) {
          next.unitName = "";
        } else {
          const match = findUnitBySusNo(value);
          if (match) next.unitName = match.unitName;
        }
      }
      if (field === "unitName") {
        if (!value) {
          next.susNo = "";
        } else {
          const match = findUnitByUnitName(value);
          if (match) next.susNo = match.susNo;
        }
      }
      if (field === "misoWePeNo" && !value) next.wePeTitle = "";
      return next;
    });
  };

  const resetLinkTab = () => {
    setLinkData(initialLinkState);
    setOrbatResults([]);
    setRelatedResults(emptyRelatedResults);
    setSelectedRecordKeys(new Set());
    setLinkSearched(false);
    setLinkFormMode("create");
    setEditingLinkId(null);
    setInitialEditLinkData(null);
  };

  // Loads a Pending/Rejected Search Link row into the Link tab's own form
  // for editing - same "Update" action pattern as every sibling module's
  // Search tab (Pencil icon -> autofill -> Save button becomes Update).
  // Unit Name isn't stored on the record itself, so it's resolved from the
  // same mock SUS/Unit list the rest of this module uses.
  const handleEditSearchRow = (row) => {
    setEditModalRow(row);
    setEditModalOpen(true);
  };


  // ---- Link tab auto-search helpers ----------------------------------------
  //
  // refreshOrbat  : re-resolves ORBAT row from the mock unit list whenever
  //                 SUS No or Unit Name changes while results are visible.
  // refreshRelated: re-fetches the 4 "Show Records" sections whenever Type
  //                 of Document or MISO WE/PE No changes while results are
  //                 visible and both fields are filled.
  //
  // Both are used by handleLinkSearch (manual Search button) and by the
  // two debounced useEffects below (auto-search after first manual search).
  // useCallback keeps the effect dependency arrays stable so React never
  // re-creates an infinite loop.

  const refreshOrbat = useCallback((susNo, unitName) => {
    const match = mockUnits.find(
      (u) => u.susNo === susNo || (unitName && u.unitName === unitName)
    );
    setOrbatResults(match ? [match] : []);
  }, []);

  const refreshRelated = useCallback(async (typeOfDoc, misoWePeNo) => {
    if (!typeOfDoc || !misoWePeNo) {
      setRelatedResults(emptyRelatedResults);
      setSelectedRecordKeys(new Set());
      return;
    }
    setRelatedLoading(true);
    const [standardAuth, transportMod, incDec, inLieu] = await Promise.allSettled([
      searchStandardAuth({ misoWePeNo, status: "Approved" }),
      searchTransportModification({ misoWePeNo, status: "Approved" }),
      searchIncDecNotes({ misoWePeNo, status: "Approved" }),
      searchInLieu({ misoWePeNo, status: "Approved" }),
    ]);
    setRelatedResults({
      standardAuth: standardAuth.status === "fulfilled" ? standardAuth.value : [],
      transportMod: transportMod.status === "fulfilled" ? transportMod.value : [],
      incDec: incDec.status === "fulfilled" ? incDec.value : [],
      inLieu: inLieu.status === "fulfilled" ? inLieu.value : [],
    });
    setSelectedRecordKeys(new Set());
    setRelatedLoading(false);
  }, []);

  // Search button only requires SUS No; always looks up ORBAT and - when
  // both Type of Document and MISO WE/PE No are filled - also pulls in the
  // "Show Records" sections.  Sets linkSearched=true so the auto-effects
  // below kick in for subsequent field changes.
  const handleLinkSearch = async () => {
    const missingFields = getMissingLinkSearchFields(linkData);
    if (missingFields.length > 0) {
      const missingLabels = missingFields.map((field) => LINK_FIELD_LABELS[field] || field).join(", ");
      showToast(`Please fill all required fields before searching: ${missingLabels}`);
      return;
    }
    refreshOrbat(linkData.susNo, linkData.unitName);
    await refreshRelated(linkData.typeOfDoc, linkData.misoWePeNo);
    setLinkSearched(true);
  };

  // Auto-refresh ORBAT when SUS No or Unit Name changes (after first search).
  // 300 ms debounce — short enough to feel instant, long enough not to
  // thrash the mock lookup on every keystroke.
  useEffect(() => {
    if (!linkSearched) return undefined;
    const timer = setTimeout(() => {
      refreshOrbat(linkData.susNo, linkData.unitName);
    }, 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkData.susNo, linkData.unitName, linkSearched, refreshOrbat]);

  // Auto-refresh Show Records when Type of Document or MISO WE/PE No
  // changes (after first search).  450 ms debounce gives the async API
  // calls slightly more settling time.
  useEffect(() => {
    if (!linkSearched) return undefined;
    const timer = setTimeout(() => {
      refreshRelated(linkData.typeOfDoc, linkData.misoWePeNo);
    }, 450);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkData.typeOfDoc, linkData.misoWePeNo, linkSearched, refreshRelated]);

  const handleToggleRecord = (rowKey) => {
    setSelectedRecordKeys((prev) => {
      const next = new Set(prev);
      if (next.has(rowKey)) {
        next.delete(rowKey);
      } else {
        next.add(rowKey);
      }
      return next;
    });
  };

  const isLinkSaveEnabled =
    Boolean(linkData.susNo && linkData.typeOfDoc && linkData.misoWePeNo) && selectedRecordKeys.size > 0;

  const handleLinkSave = async () => {
    const missingFields = getMissingLinkFields(linkData);
    if (missingFields.length > 0) {
      const missingLabels = missingFields.map((field) => LINK_FIELD_LABELS[field] || field).join(", ");
      showToast(`Please fill all required fields before saving: ${missingLabels}`);
      return;
    }
    if (selectedRecordKeys.size === 0) {
      showToast("Select at least one record to link before clicking Save.");
      return;
    }

    const isEdit = linkFormMode === "edit" && editingLinkId;
    if (isEdit) {
      const validation = validateUpdateData(linkData, initialEditLinkData);
      if (!validation.isValid) {
        showToast(validation.message);
        return;
      }
    }

    // Build per-type ID arrays from the selected checkbox keys.
    // Key format: "{sectionKey}-{record.id}"  e.g. "transportMod-49"
    // Section → detail table column mapping:
    //   standardAuth  → footnote_ids   (Standard Auth records are stored as footnotes in the detail table)
    //   transportMod  → modification_ids
    //   incDec        → footnote_ids
    //   inLieu        → inlieu_ids
    const footnoteIds = [];
    const modificationIds = [];
    const inlieuIds = [];

    for (const key of selectedRecordKeys) {
      const [sectionKey, idStr] = key.split("-");
      const id = parseInt(idStr, 10);
      if (isNaN(id)) continue;
      if (sectionKey === "standardAuth" || sectionKey === "incDec") {
        footnoteIds.push(id);
      } else if (sectionKey === "transportMod") {
        modificationIds.push(id);
      } else if (sectionKey === "inLieu") {
        inlieuIds.push(id);
      }
    }

    setLinking(true);
    try {
      if (isEdit) {
        await updateLinkDelink(editingLinkId, linkData);
        setSearchResults((prev) =>
          prev.map((r) =>
            r.id === editingLinkId
              ? { ...r, sus_no: linkData.susNo, type_of_doc: linkData.typeOfDoc, miso_we_pe_no: linkData.misoWePeNo }
              : r
          )
        );
      } else {
        // Step 1 – create the parent header
        const result = await saveLinkDelink({
          susNo: linkData.susNo,
          unitName: linkData.unitName,
          typeOfDoc: linkData.typeOfDoc,
          misoWePeNo: linkData.misoWePeNo,
          remarks: linkData.remarks,
        });
        const savedId = result.id;

        // Step 2 – post the selected detail records
        try {
          await saveLinkDelinkDetails(savedId, {
            footnote_ids: footnoteIds,
            modification_ids: modificationIds,
            inlieu_ids: inlieuIds,
          });
        } catch (detailError) {
          console.error("Failed to save link details:", detailError);
          const detailMsg = detailError.response?.data?.detail;
          // Parent was already committed — show a warning but don't block
          showToast(
            `Header saved (ID: ${savedId}) but some details could not be linked: ${
              detailMsg || "Please check selected records and try again."
            }`
          );
          setLinking(false);
          return;
        }

        let savedRecord = {
          id: savedId,
          sus_no: linkData.susNo,
          type_of_doc: linkData.typeOfDoc,
          miso_we_pe_no: linkData.misoWePeNo,
          we_pe_title: linkData.wePeTitle,
          remarks: linkData.remarks,
          status: "Pending",
        };
        try {
          savedRecord = await getLinkDelinkById(savedId);
        } catch (fetchError) {
          console.error("Failed to refresh saved link record:", fetchError);
        }
        setSearchResults((prev) => [savedRecord, ...prev.filter((r) => r.id !== savedRecord.id)]);
      }
      showToast(isEdit ? "Record updated successfully" : "Data saved successfully");
      resetLinkTab();
    } catch (error) {
      console.error("Link save failed:", error);
      const backendMessage = error.response?.data?.detail;
      showToast(backendMessage || "Failed to link record. Please try again.");
    } finally {
      setLinking(false);
    }
  };

  // ------------------------------------------------------------------
  // Delink tab
  // ------------------------------------------------------------------

  const handleDelinkChange = (field, value) => {
    setDelinkData((prev) => {
      const next = { ...prev, [field]: value };
      if (field === "susNo") {
        if (!value) {
          next.unitName = "";
        } else {
          const match = findUnitBySusNo(value);
          if (match) next.unitName = match.unitName;
        }
      }
      if (field === "unitName") {
        if (!value) {
          next.susNo = "";
        } else {
          const match = findUnitByUnitName(value);
          if (match) next.susNo = match.susNo;
        }
      }
      return next;
    });
  };

  const resetDelinkTab = () => {
    setDelinkData(initialDelinkState);
    setDelinkLookupChecked(false);
  };

  // Looks up this SUS No's current Approved link (if any), auto-filling
  // the read-only MISO WE/PE No / Table Title fields - "Show the existing
  // linked record(s)" per spec. Delink stays disabled until a link is
  // actually found.
  useEffect(() => {
    const susNo = delinkData.susNo;
    let cancelled = false;

    const timer = setTimeout(async () => {
      if (!susNo) {
        setDelinkLookupChecked(false);
        setDelinkData((prev) =>
          prev.misoWePeNo || prev.tableTitle || prev.linkId
            ? { ...prev, misoWePeNo: "", tableTitle: "", linkId: null }
            : prev
        );
        return;
      }

      setDelinkLookupLoading(true);
      try {
        const results = await searchLinkDelink({ susNo });
        if (cancelled) return;
        const activeLink = results.find((r) => !r.delink_at) || results[0];
        setDelinkData((prev) => ({
          ...prev,
          misoWePeNo: activeLink ? activeLink.miso_we_pe_no : "",
          tableTitle: activeLink ? activeLink.we_pe_title || "" : "",
          linkId: activeLink ? activeLink.id : null,
        }));
      } catch (error) {
        console.error("Failed to look up existing link:", error);
        if (!cancelled) {
          setDelinkData((prev) => ({ ...prev, misoWePeNo: "", tableTitle: "", linkId: null }));
        }
      } finally {

        if (!cancelled) {
          setDelinkLookupLoading(false);
          setDelinkLookupChecked(true);
        }
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [delinkData.susNo]);

  const handleDelinkSubmit = async () => {
    if (!delinkData.linkId) {
      showToast("No active link found for this SUS No.");
      return;
    }
    setDelinking(true);
    try {
      await delinkLinkDelink(delinkData.linkId);
      // Reflect the reset-to-Pending immediately on the Search Link grid
      // too, without requiring another search.
      applyStatusChangeToSearchResults(delinkData.linkId, { status: "Pending" });
      showToast("Unit de-linked successfully");
      resetDelinkTab();
    } catch (error) {
      console.error("De-Link failed:", error);
      const backendMessage = error.response?.data?.detail;
      showToast(backendMessage || "Failed to de-link record. Please try again.");
    } finally {
      setDelinking(false);
    }
  };

  // ------------------------------------------------------------------
  // Search Link tab
  // ------------------------------------------------------------------

  const handleSearchChange = (field, value) => {
    setSearchData((prev) => {
      const next = { ...prev, [field]: value };
      if (field === "susNo") {
        if (!value) {
          next.unitName = "";
        } else {
          const match = findUnitBySusNo(value);
          if (match) next.unitName = match.unitName;
        }
      }
      if (field === "unitName") {
        if (!value) {
          next.susNo = "";
        } else {
          const match = findUnitByUnitName(value);
          if (match) next.susNo = match.susNo;
        }
      }
      return next;
    });
  };

  const handleSearchClear = () => {
    setSearchData(initialSearchState);
    setSearchAppliedStatus(initialSearchState.status);
    setSearchResults([]);
    setSearchSearched(false);
  };

  const searchRequestSeq = useRef(0);

  const runSearch = async (filters) => {
    const mySeq = ++searchRequestSeq.current;
    try {
      const results = await searchLinkDelink(filters);
      if (searchRequestSeq.current !== mySeq) return;
      setSearchResults(results);
      setSearchSearched(true);
    } catch (error) {
      if (searchRequestSeq.current !== mySeq) return;
      console.error("Search failed:", error);
      const backendMessage = error.response?.data?.detail;
      showToast(backendMessage || "Search failed. Please try again.");
    }
  };

  const handleSearchSubmit = () => {
    setSearchAppliedStatus(searchData.status);
    runSearch(searchData);
  };

  // Locked by default: Status defaults to "Pending" (always truthy), so
  // gating on "any field filled" would never actually lock anything -
  // this only counts the real filter fields, same fix as the Link tab's
  // own required-field validation above.
  const isSearchTabSearchEnabled = Boolean(
    searchData.susNo || searchData.unitName || searchData.typeOfDoc || searchData.misoWePeNo
  );

  // Same rule as every sibling module's Search tab: once searched once,
  // further field changes re-run the search automatically - except
  // Status, which always requires clicking Search again manually.
  useEffect(() => {
    if (!searchSearched) return undefined;
    const timer = setTimeout(() => {
      setSearchAppliedStatus(searchData.status);
      runSearch(searchData);
    }, 400);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchData.susNo, searchData.unitName, searchData.typeOfDoc, searchData.misoWePeNo, searchData.status]);

  const applyStatusChangeToSearchResults = (id, updatedFields) => {
    setSearchResults((prev) => {
      const existing = prev.find((r) => r.id === id);
      const newStatus = updatedFields.status;
      const stillMatchesFilter = searchAppliedStatus === "All" || searchAppliedStatus === newStatus;
      if (stillMatchesFilter) {
        const updatedRecord = existing ? { ...existing, ...updatedFields } : updatedFields;
        return [updatedRecord, ...prev.filter((r) => r.id !== id)];
      }
      return prev.filter((r) => r.id !== id);
    });
  };

  // Same print pattern as every sibling module's Search tab - opens a
  // clean, styled print view of exactly what's currently in the results
  // grid, using the same SEARCH_COLUMNS set the grid itself renders with.
  const handlePrint = () => {
    if (searchResults.length === 0) return;

    const printCols = getSearchColumns(handleOpenDetailModal);
    const headerHtml = printCols.map(([label]) => `<th>${label}</th>`).join("");
    const rowsHtml = searchResults
      .map(
        (row, index) =>
          `<tr>${printCols.map(([, getValue]) => `<td>${getValue(row, index)}</td>`).join("")}</tr>`
      )
      .join("");


    printHtml(`
      <html>
        <head>
          <title>Search Link SUS No With WE/PE No</title>
          <style>
            body { font-family: Arial, sans-serif; padding: 20px; }
            h1 { font-size: 18px; color: #14568c; text-align: center; margin-bottom: 16px; }
            table { width: 100%; border-collapse: collapse; }
            th, td { border: 1px solid #cbd5e1; padding: 6px 8px; font-size: 11px; text-align: left; }
            th { background-color: #f1f5f9; text-transform: uppercase; }
          </style>
        </head>
        <body>
          <h1>Search Link SUS No With WE/PE No</h1>
          <table>
            <thead><tr>${headerHtml}</tr></thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </body>
      </html>
    `);
  };

  const handleOpenApprove = (row) => setApproveModalRecord(row);

  const handleConfirmApprove = async () => {
    const row = approveModalRecord;
    if (!row?.id) return;
    setApproving(true);
    try {
      await approveLinkDelink(row.id);
      applyStatusChangeToSearchResults(row.id, { status: "Approved" });
      showToast("Record approved successfully");
      setApproveModalRecord(null);
    } catch (error) {
      console.error("Approve failed:", error);
      const backendMessage = error.response?.data?.detail;
      showToast(backendMessage || "Failed to approve record. Please try again.");
    } finally {
      setApproving(false);
    }
  };

  const handleOpenReject = (row) => setRejectModalRecordId(row.id);
  const handleConfirmReject = async () => {
    const id = rejectModalRecordId;
    if (!id) return;
    setRejecting(true);
    try {
      await rejectLinkDelink(id);
      applyStatusChangeToSearchResults(id, { status: "Rejected" });
      showToast("Record rejected");
      setRejectModalRecordId(null);
    } catch (error) {
      console.error("Reject failed:", error);
      const backendMessage = error.response?.data?.detail;
      showToast(backendMessage || "Failed to reject record. Please try again.");
    } finally {
      setRejecting(false);
    }
  };

  const handleOpenDelinkModal = (row) => setDelinkModalRow(row);
  const handleConfirmDelinkModal = async () => {
    const row = delinkModalRow;
    if (!row) return;
    setDelinkingRow(true);
    try {
      await delinkLinkDelink(row.id);
      applyStatusChangeToSearchResults(row.id, { status: "Pending" });
      showToast("Unit de-linked successfully");
      setDelinkModalRow(null);
    } catch (error) {
      console.error("De-Link failed:", error);
      const backendMessage = error.response?.data?.detail;
      showToast(backendMessage || "Failed to de-link record. Please try again.");
    } finally {
      setDelinkingRow(false);
    }
  };

  const handleOpenDelete = (row) => setDeleteModalRow(row);
  const handleConfirmDelete = async () => {
    const row = deleteModalRow;
    if (!row) return;
    setDeleting(true);
    try {
      await deleteLinkDelinkRecord(row.id);
      setSearchResults((prev) => prev.filter((r) => r.id !== row.id));
      showToast("Record deleted successfully");
      setDeleteModalRow(null);
    } catch (error) {
      console.error("Delete failed:", error);
      const backendMessage = error.response?.data?.detail;
      showToast(backendMessage || "Failed to delete record. Please try again.");
    } finally {
      setDeleting(false);
    }
  };

  // Search tab grid: driven by which Status the Search filter was last
  // actually searched with (searchAppliedStatus):
  //   Pending  -> Approve + Reject + Delete + Update
  //   Approved -> De-Link only
  //   Rejected -> Approve + Delete + Update
  //   All      -> no Action column
  const renderSearchStatusActions = (row) => {
    const filterStatus = searchAppliedStatus;
    if (filterStatus === "Pending") {
      return (
        <div className="action-icons">
          <button className="action-icon-btn action-approve" title="Approve" onClick={() => handleOpenApprove(row)}>
            <CheckCircle2 size={15} />
          </button>
          <button className="action-icon-btn action-reject" title="Reject" onClick={() => handleOpenReject(row)}>
            <XCircle size={15} />
          </button>
          <button className="action-icon-btn action-edit" title="Update" onClick={() => handleEditSearchRow(row)}>
            <Pencil size={15} />
          </button>
          <button className="action-icon-btn action-delete" title="Delete" onClick={() => handleOpenDelete(row)}>
            <Trash2 size={15} />
          </button>
        </div>
      );
    }
    if (filterStatus === "Approved") {
      return (
        <div className="action-icons">
          <button className="action-icon-btn action-reject" title="De-Link" onClick={() => handleOpenDelinkModal(row)}>
            <Unlink2 size={15} />
          </button>
        </div>
      );
    }
    if (filterStatus === "Rejected") {
      return (
        <div className="action-icons">
          <button className="action-icon-btn action-approve" title="Approve" onClick={() => handleOpenApprove(row)}>
            <CheckCircle2 size={15} />
          </button>
          <button className="action-icon-btn action-edit" title="Update" onClick={() => handleEditSearchRow(row)}>
            <Pencil size={15} />
          </button>
          <button className="action-icon-btn action-delete" title="Delete" onClick={() => handleOpenDelete(row)}>
            <Trash2 size={15} />
          </button>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="capture-title-page">
      <Toast message={toastMessage} visible={toastVisible} />

      <div className="panel-head">
        <div className="panel-head__text">
          {activeTab === "link" && (
            <>
              <h2 className="page-title">
                {linkFormMode === "edit" ? "EDIT LINK SUS NO WITH WE/PE NO" : "LINK SUS NO WITH WE/PE NO"}
              </h2>
              {linkFormMode === "edit" && editingLinkId && (
                <p className="page-subtitle">{`EDITING RECORD #${editingLinkId}`}</p>
              )}
            </>
          )}
          {activeTab === "delink" && (
            <>
              <h2 className="page-title">DELINK SUS NO WITH WE/PE PERSONNEL</h2>
            </>
          )}
          {activeTab === "search" && (
            <>
              <h2 className="page-title">SEARCH LINK SUS NO WITH WE/PE NO PERSONNEL</h2>
            </>
          )}
        </div>
        <div className="tab-toggle">
          <button
            className={"tab-toggle-btn" + (activeTab === "link" ? " active" : "")}
            onClick={() => setActiveTab("link")}
          >
            Link
          </button>
          <button
            className={"tab-toggle-btn" + (activeTab === "delink" ? " active" : "")}
            onClick={() => setActiveTab("delink")}
          >
            De-Link
          </button>
          <button
            className={"tab-toggle-btn" + (activeTab === "search" ? " active" : "")}
            onClick={() => setActiveTab("search")}
          >
            Search
          </button>
        </div>
      </div>

      {activeTab === "link" && (
        <>
          <div className="capture-form-card">
            <div className="form-grid">

              <div className="form-field">
                <label>SUS No <span className="required">*</span></label>
                <AutocompleteField
                  placeholder="Search"
                  value={linkData.susNo}
                  onChange={(text) => handleLinkChange("susNo", text)}
                  options={mockUnits}
                  optionLabelKey="susNo"
                  onSelect={(opt) => {
                    handleLinkChange("susNo", opt.susNo);
                    handleLinkChange("unitName", opt.unitName);
                  }}
                />
              </div>

              <div className="form-field">
                <label>Unit Name</label>
                <AutocompleteField
                  placeholder="Search"
                  value={linkData.unitName}
                  onChange={(text) => handleLinkChange("unitName", text)}
                  options={mockUnits}
                  optionLabelKey="unitName"
                  onSelect={(opt) => {
                    handleLinkChange("unitName", opt.unitName);
                    handleLinkChange("susNo", opt.susNo);
                  }}
                />
              </div>

              <div className="form-field">
                <label>Type of Document <span className="required">*</span></label>
                <div className="radio-group">
                  {["WE", "PE", "FE", "GSL"].map((option) => (
                    <label key={option} className="radio-option">
                      <input
                        type="radio"
                        name="linkTypeOfDoc"
                        checked={linkData.typeOfDoc === option}
                        onChange={() => handleLinkChange("typeOfDoc", option)}
                      />
                      <span>{option}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="form-field">
                <label>MISO WE/PE No <span className="required">*</span></label>
                <AsyncAutocompleteField
                  placeholder="Search"
                  value={linkData.misoWePeNo}
                  onChange={(text) => handleLinkChange("misoWePeNo", text)}
                  fetchOptions={(q) => searchMisoWePeNoDetailed(q, linkData.typeOfDoc)}

                  optionLabelKey="miso_we_pe"
                  showAllOnFocus
                  onSelect={(opt) => {
                    handleLinkChange("misoWePeNo", opt.miso_we_pe);
                    handleLinkChange("wePeTitle", opt.we_pe_title || "");
                  }}
                />
              </div>

            </div>

            <div className="form-actions">
              <button className="btn btn-outline" onClick={resetLinkTab}>
                {linkFormMode === "edit" ? "Cancel" : "Clear"}
              </button>
              <button className="btn btn-primary" disabled={!isLinkSaveEnabled || linking} onClick={handleLinkSave}>
                {linking ? "Saving..." : linkFormMode === "edit" ? "Update" : "Save"}
              </button>
              <button className="btn btn-outline" onClick={handleLinkSearch}>Search</button>
            </div>

          </div>

          {linkSearched && (
            <div className="view-transport-related-sections" style={{ marginTop: "24px" }}>
              <div className="capture-form-card">
                <h3 className="section-heading">ORBAT Details</h3>
                <SearchResultsTable
                  results={orbatResults}
                  columns={ORBAT_COLUMNS}
                  hideActionColumn
                  hideQuickSearch
                  searched
                />
              </div>

              <div className="capture-form-card" style={{ marginTop: "24px" }}>
                <h3 className="section-heading">Show Records</h3>
                {!linkData.typeOfDoc || !linkData.misoWePeNo ? (
                  <p className="field-hint">Enter Type of Document and MISO WE/PE No, then search, to show its associated records.</p>
                ) : relatedLoading ? (
                  <p className="field-hint">Loading related records...</p>
                ) : (
                  LINK_RELATED_SECTIONS.map((section) =>
                    section.key === "transportMod" ? (
                      <ModificationDetails
                        key={section.key}
                        title={section.title}
                        results={relatedResults[section.key]}
                        sectionKey={section.key}
                        selectedKeys={selectedRecordKeys}
                        onToggle={handleToggleRecord}
                      />
                    ) : (
                      <CheckboxRecordsSection
                        key={section.key}
                        title={section.title}
                        results={relatedResults[section.key]}
                        columns={section.columns}
                        sectionKey={section.key}
                        selectedKeys={selectedRecordKeys}
                        onToggle={handleToggleRecord}
                        hideCheckbox={section.key === "standardAuth"}
                      />
                    )
                  )
                )}
              </div>
            </div>
          )}

          {searchResults.length > 0 && (
            <div className="capture-form-card" style={{ marginTop: "24px" }}>
              <h3 className="section-heading">Link Search Results</h3>
              <SearchResultsTable
                results={searchResults}
                columns={getSearchColumns(handleOpenDetailModal)}
                renderActions={(row) => (
                  <div className="action-icons">
                    <button
                      type="button"
                      className="action-icon-btn action-edit"
                      title="Edit Link"
                      onClick={() => handleEditSearchRow(row)}
                    >
                      <Pencil size={15} />
                    </button>
                  </div>
                )}
                searched
              />
            </div>
          )}
        </>
      )}


      {activeTab === "delink" && (
        <>
          <div className="capture-form-card">
            <div className="form-grid">

              <div className="form-field">
                <label>SUS No <span className="required">*</span></label>
                <AutocompleteField
                  placeholder="Search"
                  value={delinkData.susNo}
                  onChange={(text) => handleDelinkChange("susNo", text)}
                  options={mockUnits}
                  optionLabelKey="susNo"
                  onSelect={(opt) => {
                    handleDelinkChange("susNo", opt.susNo);
                    handleDelinkChange("unitName", opt.unitName);
                  }}
                />
              </div>

              <div className="form-field">
                <label>Unit Name</label>
                <AutocompleteField
                  placeholder="Search"
                  value={delinkData.unitName}
                  onChange={(text) => handleDelinkChange("unitName", text)}
                  options={mockUnits}
                  optionLabelKey="unitName"
                  onSelect={(opt) => {
                    handleDelinkChange("unitName", opt.unitName);
                    handleDelinkChange("susNo", opt.susNo);
                  }}
                />
              </div>

              <div className="form-field">
                <label>
                  MISO WE/PE No
                  <Lock size={12} className="lock-icon" />
                </label>
                <input type="text" placeholder="Auto-filled" disabled value={delinkData.misoWePeNo} readOnly />
              </div>

              <div className="form-field">
                <label>
                  Table Title
                  <Lock size={12} className="lock-icon" />
                </label>
                <input type="text" placeholder="Auto-filled" disabled value={delinkData.tableTitle} readOnly />
              </div>

              <div className="form-field">
                <label>Remarks</label>
                <textarea
                  placeholder="Enter remarks"
                  rows={3}
                  value={delinkData.remarks}
                  onChange={(e) => handleDelinkChange("remarks", e.target.value)}
                />
              </div>

            </div>

            {delinkData.susNo && (
              <p className="field-hint">
                {delinkLookupLoading
                  ? "Checking for an active link..."
                  : delinkData.linkId
                    ? `Currently linked to ${delinkData.misoWePeNo}.`
                    : delinkLookupChecked
                      ? "No active link found for this SUS No."
                      : ""}
              </p>
            )}

            <div className="form-actions">
              <button className="btn btn-outline" onClick={resetDelinkTab}>Clear</button>
              <button
                className="btn btn-primary"
                disabled={!delinkData.linkId || delinking}
                onClick={handleDelinkSubmit}
              >
                {delinking ? "De-Linking..." : "De-Link"}
              </button>
            </div>
          </div>
        </>
      )}

      {activeTab === "search" && (
        <>
          <div className="capture-form-card">
            <div className="form-grid">

              <div className="form-field">
                <label>Unit SUS No</label>
                <AutocompleteField
                  placeholder="Search"
                  value={searchData.susNo}
                  onChange={(text) => handleSearchChange("susNo", text)}
                  options={mockUnits}
                  optionLabelKey="susNo"
                  onSelect={(opt) => {
                    handleSearchChange("susNo", opt.susNo);
                    handleSearchChange("unitName", opt.unitName);
                  }}
                />
              </div>

              <div className="form-field">
                <label>Unit Name</label>
                <AutocompleteField
                  placeholder="Search"
                  value={searchData.unitName}
                  onChange={(text) => handleSearchChange("unitName", text)}
                  options={mockUnits}
                  optionLabelKey="unitName"
                  onSelect={(opt) => {
                    handleSearchChange("unitName", opt.unitName);
                    handleSearchChange("susNo", opt.susNo);
                  }}
                />
              </div>

              <div className="form-field">
                <label>Type of Document</label>
                <div className="radio-group">
                  {["WE", "PE", "FE", "GSL"].map((option) => (
                    <label key={option} className="radio-option">
                      <input
                        type="radio"
                        name="searchTypeOfDoc"
                        checked={searchData.typeOfDoc === option}
                        onChange={() => handleSearchChange("typeOfDoc", option)}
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
                  value={searchData.misoWePeNo}
                  onChange={(text) => handleSearchChange("misoWePeNo", text)}
                  fetchOptions={(q) => searchMisoWePeNoDetailed(q, searchData.typeOfDoc)}

                  optionLabelKey="miso_we_pe"
                  showAllOnFocus
                  onSelect={(opt) => handleSearchChange("misoWePeNo", opt.miso_we_pe)}
                />
              </div>

              <div className="form-field">
                <label>Status of Records</label>
                <CustomSelect
                  value={searchData.status}
                  onChange={(e) => handleSearchChange("status", e.target.value)}
                >
                  <option value="">SELECT</option>
                  <option value="Approved">APPROVED</option>
                  <option value="Pending">PENDING</option>
                  <option value="Rejected">REJECTED</option>
                </CustomSelect>
              </div>

            </div>

            <div className="form-actions">
              <button className="btn btn-outline" onClick={handleSearchClear}>Clear</button>
              <button
                className="btn btn-primary"
                disabled={!isSearchTabSearchEnabled}
                onClick={handleSearchSubmit}
              >
                Search
              </button>
              <button className="btn btn-outline" disabled={searchResults.length === 0} onClick={handlePrint}>
                Print
              </button>
            </div>
          </div>

          {searchSearched && (
            <div className="capture-form-card" style={{ marginTop: "24px" }}>
              <h3 className="section-heading">Search Results</h3>
              <SearchResultsTable
                results={searchResults}
                columns={getSearchColumns(handleOpenDetailModal)}
                renderActions={renderSearchStatusActions}
                hideActionColumn={searchAppliedStatus === "All"}
                searched={searchSearched}
              />
            </div>
          )}
        </>
      )}

      {approveModalRecord && (
        <ApproveConfirmModal
          module="linkDelink"
          record={approveModalRecord}
          saving={approving}
          onConfirm={handleConfirmApprove}
          onClose={() => setApproveModalRecord(null)}
        />
      )}

      {rejectModalRecordId && (
        <ConfirmModal
          title="Reject Record"
          message="Are you sure you want to reject this link record?"
          confirmLabel="Reject"
          saving={rejecting}
          onConfirm={handleConfirmReject}
          onClose={() => setRejectModalRecordId(null)}
        />
      )}

      {delinkModalRow && (
        <ConfirmModal
          title="De-Link Record"
          message="This removes only the Unit <-> MISO WE/PE link and resets its status to Pending. The MISO WE/PE No and its Standard Auth / Inc-Dec / Modification / In-Lieu records are not affected. Continue?"
          confirmLabel="De-Link"
          saving={delinkingRow}
          onConfirm={handleConfirmDelinkModal}
          onClose={() => setDelinkModalRow(null)}
        />
      )}

      {deleteModalRow && (
        <ConfirmModal
          title="Delete Record"
          message="Are you sure you want to delete this link record? This cannot be undone."
          confirmLabel="Delete"
          saving={deleting}
          onConfirm={handleConfirmDelete}
          onClose={() => setDeleteModalRow(null)}
        />
      )}

      {detailModalOpen && (
        <LinkedDetailsModal
          isOpen={detailModalOpen}
          onClose={() => {
            setDetailModalOpen(false);
            setDetailModalRow(null);
            setDetailModalData(null);
          }}
          record={detailModalRow}
          sectionKey={detailModalSection}
          details={detailModalData}
          loading={detailModalLoading}
        />
      )}

      {editModalOpen && (
        <EditLinkModal
          isOpen={editModalOpen}
          onClose={() => {
            setEditModalOpen(false);
            setEditModalRow(null);
          }}
          record={editModalRow}
          onUpdated={() => runSearch(searchData)}
          showToast={showToast}
        />
      )}
    </div>
  );
}



export default LinkDelink;
