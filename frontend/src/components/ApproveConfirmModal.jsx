import React, { useState, useEffect } from "react";
import { X, AlertCircle, CheckCircle2 } from "lucide-react";
import SearchResultsTable from "./SearchResultsTable";
import { searchStandardAuth } from "../services/standardAuthService";
import { searchTransportModification } from "../services/transportModificationService";
import { searchIncDecNotes } from "../services/incDecNotesService";
import { searchInLieu } from "../services/inlieuService";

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

function renderDetailItem(label, value) {
  return (
    <div key={label} style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
      <span style={{ fontSize: "13.5px", fontWeight: "700", color: "#64748b", textTransform: "uppercase", letterSpacing: "0.5px" }}>{label}</span>
      <span style={{ fontSize: "15.5px", fontWeight: "600", color: "#0f172a", wordBreak: "break-word" }}>{value != null && value !== "" ? String(value) : "NA"}</span>
    </div>
  );
}

function renderModuleFields(module, record) {
  if (module === "captureTitle") {
    return [
      renderDetailItem("MISO WE/PE No", record.miso_we_pe_no || record.miso_we_pe),
      renderDetailItem("Document Type", record.type_of_doc),
      renderDetailItem("WE/PE Title", record.we_pe_title),
      renderDetailItem("Uploaded WE/PE No", record.uploaded_we_pe_no),
      renderDetailItem("Superseded WE/PE No", record.superseded_we_pe_no),
      renderDetailItem("Effective From", record.effective_from),
      renderDetailItem("Effective To", record.effective_to),
      renderDetailItem("Security Classification", record.security_classification),
      renderDetailItem("Arm / Service", record.arm_service),
      renderDetailItem("Sponsor Directorate", record.sponsor_directorate),
      renderDetailItem("Remarks", record.remarks),
    ];
  }

  if (module === "standardAuth") {
    return [
      renderDetailItem("MISO WE/PE No", record.miso_we_pe_no),
      renderDetailItem("Type of Document", record.type_of_doc),
      renderDetailItem("MCT No", record.mct_no),
      renderDetailItem("Vehicle Nomenclature", record.veh_nomenclature),
      renderDetailItem("Authorization Amount", record.authorisation),
      renderDetailItem("Current Status", record.status),
      renderDetailItem("Remarks", record.remarks),
    ];
  }

  if (module === "incDecNotes") {
    const op = record.notes_auth_type === "INC" ? "Increase" : record.notes_auth_type === "DEC" ? "Decrease" : record.notes_auth_type;
    return [
      renderDetailItem("MISO WE/PE No", record.miso_we_pe_no),
      renderDetailItem("Type of Document", record.type_of_doc),
      renderDetailItem("Notes Scenario", record.notes_scenario),
      renderDetailItem("Scenario Value", record.notes_scenario_value),
      renderDetailItem("MCT No", record.mct_no),
      renderDetailItem("Vehicle Nomenclature", record.veh_nomenclature),
      renderDetailItem("Operation Type", op),
      renderDetailItem("Authorization Value", record.notes_auth_value),
      renderDetailItem("Gen Notes Condition", record.gen_notes_cond),
      renderDetailItem("Remarks", record.remarks),
    ];
  }

  if (module === "transportModification") {
    const op = record.mod_auth_operation_type === "INC" ? "Increase" : record.mod_auth_operation_type === "DEC" ? "Decrease" : record.mod_auth_operation_type;
    return [
      renderDetailItem("MISO WE/PE No", record.miso_we_pe_no),
      renderDetailItem("Type of Document", record.type_of_doc),
      renderDetailItem("Mod Scenario", record.mod_scenario),
      renderDetailItem("Scenario Value", record.mod_scenario_value),
      renderDetailItem("Modification", record.modification),
      renderDetailItem("MCT No", record.mct_no),
      renderDetailItem("Vehicle Nomenclature", record.veh_nomenclature),
      renderDetailItem("Operation Type", op),
      renderDetailItem("Modification Auth Amount", record.mod_auth_amount),
      renderDetailItem("Remarks", record.remarks),
    ];
  }

  if (module === "inLieu") {
    return [
      renderDetailItem("MISO WE/PE No", record.miso_we_pe_no),
      renderDetailItem("Type of Document", record.type_of_doc),
      renderDetailItem("Standard MCT", record.std_mct_no),
      renderDetailItem("Standard Vehicle", record.std_veh_nomenclature),
      renderDetailItem("In-Lieu MCT", record.inlieu_mct_no),
      renderDetailItem("In-Lieu Vehicle", record.inlieu_veh_nomenclature),
      renderDetailItem("In-Lieu Auth Value", record.inlieu_auth_value),
      renderDetailItem("Condition", record.condition),
      renderDetailItem("Remarks", record.remarks),
    ];
  }

  if (module === "linkDelink") {
    return [
      renderDetailItem("SUS No", record.sus_no),
      renderDetailItem("Unit Name", record.unit_name),
      renderDetailItem("Type of Document", record.type_of_doc),
      renderDetailItem("MISO WE/PE No", record.miso_we_pe_no),
      renderDetailItem("WE/PE Title", record.we_pe_title),
      renderDetailItem("Remarks", record.remarks),
    ];
  }

  return [];
}

// Keys must match the backend's COPY_MODULE_FUNCS in capture_title_service.py.
const CAPTURE_COPY_MODULES = [
  { key: "standard_auth", label: "Standard Authorisation", dataKey: "standardAuth" },
  { key: "inc_dec", label: "Incr/Decr General Notes", dataKey: "incDec" },
  { key: "modification", label: "Authorization Under Modification", dataKey: "transportMod" },
  { key: "in_lieu", label: "In Lieu Authorization", dataKey: "inLieu" },
];

function ApproveConfirmModal({
  module,
  record,
  onConfirm,
  onClose,
  saving = false,
}) {
  const [loading, setLoading] = useState(false);
  const [relatedData, setRelatedData] = useState({
    standardAuth: [],
    transportMod: [],
    incDec: [],
    inLieu: [],
  });

  const misoWePeNo = record?.miso_we_pe_no || record?.miso_we_pe;

  useEffect(() => {
    if (module === "captureTitle" && misoWePeNo) {
      let cancelled = false;
      async function loadRelated() {
        setLoading(true);
        const [standardAuth, transportMod, incDec, inLieu] = await Promise.allSettled([
          searchStandardAuth({ misoWePeNo, status: "All" }),
          searchTransportModification({ misoWePeNo, status: "All" }),
          searchIncDecNotes({ misoWePeNo, status: "All" }),
          searchInLieu({ misoWePeNo, status: "All" }),
        ]);
        if (cancelled) return;
        setRelatedData({
          standardAuth: standardAuth.status === "fulfilled" && Array.isArray(standardAuth.value) ? standardAuth.value : [],
          transportMod: transportMod.status === "fulfilled" && Array.isArray(transportMod.value) ? transportMod.value : [],
          incDec: incDec.status === "fulfilled" && Array.isArray(incDec.value) ? incDec.value : [],
          inLieu: inLieu.status === "fulfilled" && Array.isArray(inLieu.value) ? inLieu.value : [],
        });
        setLoading(false);
      }
      loadRelated();
      return () => {
        cancelled = true;
      };
    }
  }, [module, misoWePeNo]);

  const isSupersede = module === "captureTitle" && record?.superseded_we_pe_no && record.superseded_we_pe_no !== "NA";

  // "Do you want to copy data?" - only relevant for a superseding MISO.
  // null = undecided (Approve stays disabled), "yes"/"no" once the user picks.
  const [copyDecision, setCopyDecision] = useState(null);
  const [selectedModules, setSelectedModules] = useState([]);
  const [oldDataLoading, setOldDataLoading] = useState(false);
  const [oldRecordData, setOldRecordData] = useState({
    standardAuth: [],
    transportMod: [],
    incDec: [],
    inLieu: [],
  });

  const oldMisoWePeNo = isSupersede ? record.superseded_we_pe_no : null;

  // Only fetched once the user says "Yes" to copying, and only shows what's
  // available on the OLD (superseded) record - this is what can actually be
  // copied, as opposed to `relatedData` above which is this NEW record's own
  // (normally still-empty, pre-approval) authorization data.
  useEffect(() => {
    if (!isSupersede || copyDecision !== "yes" || !oldMisoWePeNo) return;
    let cancelled = false;
    async function loadOldData() {
      setOldDataLoading(true);
      const [standardAuth, transportMod, incDec, inLieu] = await Promise.allSettled([
        searchStandardAuth({ misoWePeNo: oldMisoWePeNo, status: "Approved" }),
        searchTransportModification({ misoWePeNo: oldMisoWePeNo, status: "Approved" }),
        searchIncDecNotes({ misoWePeNo: oldMisoWePeNo, status: "Approved" }),
        searchInLieu({ misoWePeNo: oldMisoWePeNo, status: "Approved" }),
      ]);
      if (cancelled) return;
      setOldRecordData({
        standardAuth: standardAuth.status === "fulfilled" && Array.isArray(standardAuth.value) ? standardAuth.value : [],
        transportMod: transportMod.status === "fulfilled" && Array.isArray(transportMod.value) ? transportMod.value : [],
        incDec: incDec.status === "fulfilled" && Array.isArray(incDec.value) ? incDec.value : [],
        inLieu: inLieu.status === "fulfilled" && Array.isArray(inLieu.value) ? inLieu.value : [],
      });
      setOldDataLoading(false);
    }
    loadOldData();
    return () => {
      cancelled = true;
    };
  }, [isSupersede, copyDecision, oldMisoWePeNo]);

  if (!record) return null;

  const handleChooseCopyDecision = (decision) => {
    setCopyDecision(decision);
    if (decision === "no") setSelectedModules([]);
  };

  const toggleModule = (key) => {
    setSelectedModules((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  };

  const handleConfirmClick = () => {
    if (isSupersede) {
      onConfirm(copyDecision === "yes", copyDecision === "yes" ? selectedModules : []);
    } else {
      onConfirm(false, []);
    }
  };

  const approveDisabled = saving || (isSupersede && copyDecision === null);

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-card"
        style={{
          width: "70%",
          maxWidth: "70%",
          maxHeight: "88vh",
          overflowY: "auto",
          padding: "24px",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <button className="modal-close-icon" title="Close" onClick={onClose}>
          <X size={18} />
        </button>

        <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "8px" }}>
          <CheckCircle2 size={24} color="#16a34a" />
          <h2 className="page-title" style={{ margin: 0, fontSize: "18px", fontWeight: "700" }}>
            APPROVAL CONFIRMATION
          </h2>
        </div>

        <p style={{ margin: "0 0 18px 0", fontSize: "15px", color: "#64748b" }}>
          Please verify the read-only details below before confirming approval.
        </p>

        {isSupersede && (
          <div
            style={{
              background: "#eff6ff",
              border: "1px solid #bfdbfe",
              borderRadius: "8px",
              padding: "14px 18px",
              marginBottom: "18px",
              display: "flex",
              gap: "12px",
              alignItems: "flex-start",
            }}
          >
            <AlertCircle size={22} color="#1d4ed8" style={{ marginTop: "2px", flexShrink: 0 }} />
            <div>
              <strong style={{ color: "#1e40af", fontSize: "15px", display: "block", marginBottom: "4px" }}>
                SUPERSEDE APPROVAL NOTICE
              </strong>
              <span style={{ color: "#1e3a8a", fontSize: "14.5px", lineHeight: "1.45" }}>
                Approving this record will activate <strong>{record.miso_we_pe_no || record.miso_we_pe}</strong> and mark <strong>{record.superseded_we_pe_no}</strong> as <strong>Superseded</strong>. You choose below whether to copy any authorization data across.
              </span>
            </div>
          </div>
        )}

        {isSupersede && (
          <div
            style={{
              background: "#fffbeb",
              border: "1px solid #fde68a",
              borderRadius: "8px",
              padding: "14px 18px",
              marginBottom: "18px",
            }}
          >
            <strong style={{ color: "#92400e", fontSize: "15px", display: "block", marginBottom: "10px" }}>
              Do you want to copy data from {record.superseded_we_pe_no}?
            </strong>
            <div style={{ display: "flex", gap: "10px", marginBottom: copyDecision === "yes" ? "14px" : 0 }}>
              <button
                type="button"
                className={copyDecision === "yes" ? "btn btn-primary" : "btn btn-outline"}
                onClick={() => handleChooseCopyDecision("yes")}
              >
                Yes
              </button>
              <button
                type="button"
                className={copyDecision === "no" ? "btn btn-primary" : "btn btn-outline"}
                onClick={() => handleChooseCopyDecision("no")}
              >
                No
              </button>
            </div>

            {copyDecision === "yes" && (
              <div>
                <p className="field-hint" style={{ marginBottom: "8px" }}>
                  Select which modules to copy from {record.superseded_we_pe_no} - only the modules you select will be copied.
                </p>
                {oldDataLoading ? (
                  <p className="field-hint">Loading available data...</p>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                    {CAPTURE_COPY_MODULES.map((m) => {
                      const count = oldRecordData[m.dataKey].length;
                      return (
                        <label key={m.key} style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "14px", color: "#334155" }}>
                          <input
                            type="checkbox"
                            checked={selectedModules.includes(m.key)}
                            onChange={() => toggleModule(m.key)}
                          />
                          {m.label} ({count} record{count === 1 ? "" : "s"} available)
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))",
            gap: "14px 20px",
            background: "#f8fafc",
            padding: "16px 20px",
            borderRadius: "8px",
            border: "1px solid #e2e8f0",
            marginBottom: "20px",
          }}
        >
          {renderModuleFields(module, record)}
        </div>

        {module === "captureTitle" && (
          <div style={{ marginTop: "16px" }}>
            <h3 style={{ fontSize: "14px", fontWeight: "700", color: "#334155", marginBottom: "12px" }}>
              Associated Authorization Details
            </h3>
            {loading ? (
              <p className="field-hint">Loading authorization breakdown...</p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                <div>
                  <h4 className="section-heading" style={{ fontSize: "12px", marginBottom: "6px" }}>Standard Authorization</h4>
                  <SearchResultsTable results={relatedData.standardAuth} columns={VIEW_STANDARD_AUTH_COLUMNS} hideActionColumn searched />
                </div>
                <div>
                  <h4 className="section-heading" style={{ fontSize: "12px", marginBottom: "6px" }}>Authorization Under Modification</h4>
                  <SearchResultsTable results={relatedData.transportMod} columns={VIEW_TRANSPORT_MOD_COLUMNS} hideActionColumn searched />
                </div>
                <div>
                  <h4 className="section-heading" style={{ fontSize: "12px", marginBottom: "6px" }}>Incr/Decr General Notes</h4>
                  <SearchResultsTable results={relatedData.incDec} columns={VIEW_INC_DEC_COLUMNS} hideActionColumn searched />
                </div>
                <div>
                  <h4 className="section-heading" style={{ fontSize: "12px", marginBottom: "6px" }}>In Lieu Authorization</h4>
                  <SearchResultsTable results={relatedData.inLieu} columns={VIEW_INLIEU_COLUMNS} hideActionColumn searched />
                </div>
              </div>
            )}
          </div>
        )}

        <div style={{ marginTop: "24px", display: "flex", justifyContent: "flex-end", gap: "12px", borderTop: "1px solid #f1f5f9", paddingTop: "16px" }}>
          <button className="btn btn-outline" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button
            className="btn btn-primary"
            onClick={handleConfirmClick}
            disabled={approveDisabled}
            title={isSupersede && copyDecision === null ? "Choose whether to copy data first" : undefined}
            style={{ minWidth: "120px", backgroundColor: "#16a34a", borderColor: "#16a34a" }}
          >
            {saving ? "Approving..." : "Approve"}
          </button>
        </div>
      </div>
    </div>
  );
}

export default ApproveConfirmModal;
