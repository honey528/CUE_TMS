import { useState, useEffect, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Lock, Pencil, Trash2, XCircle, CheckCircle2, List, Hash, FileText, Calendar, MessageSquare, Search, Save, Printer, X, Eye } from "lucide-react";
import Toast from "../components/Toast";
import AutocompleteField from "../components/AutocompleteField";
import AsyncAutocompleteField from "../components/AsyncAutocompleteField";
import SearchResultsTable from "../components/SearchResultsTable";
import ConfirmModal from "../components/ConfirmModal";
import ApproveConfirmModal from "../components/ApproveConfirmModal";
import RejectModal from "../components/RejectModal";
import CustomSelect from "../components/CustomSelect";
import { searchMisoWePeNoDetailed, searchWePeTitle } from "../services/captureTitleService";
import {
  saveIncDecNotes,
  getIncDecNotesById,
  updateIncDecNotes,
  getBaseAuthorisation,
  getScenarioOptions,
  searchIncDecNotes,
  approveIncDecNotes,
  rejectIncDecNotes,
  deleteIncDecNotes,
} from "../services/incDecNotesService";
import { getVehicleOptions } from "../services/standardAuthService";
import { printHtml } from "../utils/printHtml";
import { validateUpdateData } from "../utils/editValidation";
import { isFieldUnlocked } from "../utils/sequentialForm";
import "./CaptureTitle.css";

// Vehicle/MCT master list and General Notes Condition sub-options are both
// loaded from the backend (single source of truth shared with save/update
// validation - see services/inc_dec_notes_service.py and
// services/standard_auth_service.py's VEHICLE_OPTIONS). These module-level
// variables are kept in sync by the main component's loadOptions effect
// below, purely so the module-level column definitions further down
// (AUTHORISE_TAB_COLUMNS etc., which run outside any component and can't
// read React state directly) can still do the same MCT No reverse lookup
// they always have.
let sharedVehicleOptions = [];
let sharedScenarioOptions = {};

// cue_tms_footnotes has no MCT No column (no vehicle master table yet -
// same limitation as Standard Authorisation). Veh Nomenclature is
// recovered via a scalar subquery from Standard Authorisation server-side,
// and the two are 1:1 in the vehicle list, so MCT No can be recovered by
// reverse lookup instead of always showing "-".
function getMctNoForVehicle(vehNomenclature) {
  if (!vehNomenclature) return "NA";
  const match = sharedVehicleOptions.find(
    (vehicle) => vehicle.vehNomenclature.toLowerCase() === vehNomenclature.toLowerCase()
  );
  return match ? match.mctNo : "NA";
}

// General Notes Condition dropdown - order and wording match the business
// spec exactly (Unit, Formation, Location, Others). Codes (UNIT/CMD/LOC/
// OTH) match what the backend already stores in notes_scenario.
const scenarioOptions = [
  { code: "CMD", label: "FORMATION" },
  { code: "LOC", label: "LOCATION" },
  { code: "OTH", label: "OTHERS" },
  { code: "UNIT", label: "UNIT" },
];
const scenarioLabelByCode = Object.fromEntries(scenarioOptions.map((o) => [o.code, o.label]));

const initialFormState = {
  typeOfDoc: "",
  misoWePeNo: "",
  wePeTitle: "",
  notesScenario: "",
  notesScenarioValue: "",
  mctNo: "",
  vehNomenclature: "",
  incDecType: "",
  baseAuthorisation: "",
  incDecAmount: "",
  condition: "",
  remarks: "",
};

const initialSearchState = {
  typeOfDoc: "",
  misoWePeNo: "",
  mctNo: "",
  wePeTitle: "",
  vehNomenclature: "",
  status: "",
};

const fieldLabels = {
  typeOfDoc: "Type of Document",
  misoWePeNo: "MISO WE/PE No",
  wePeTitle: "WE/PE Title",
  notesScenario: "General Notes Scenario",
  notesScenarioValue: "General Notes Scenario",
  mctNo: "MCT No",
  vehNomenclature: "Veh Nomenclature",
  incDecType: "Increase/Decrease",
  incDecAmount: "Amount of Increase/Decrease",
  condition: "Condition",
  remarks: "Remarks",
};

const AUTH_TYPE_DISPLAY = { INC: "Increase", DEC: "Decrease" };

function formatIncDecAmount(row) {
  if (row.notes_auth_value == null) return "NA";
  const amount = Math.abs(Number(row.notes_auth_value));
  if (Number.isNaN(amount)) return "NA";
  const isDec = row.notes_auth_type === "DEC" || (row.notes_auth_type || "").toLowerCase() === "decrease";
  const prefix = isDec ? "DEC" : "INC";
  return `${prefix} ${amount}`;
}

// Authorise tab's own grid - always the full field list (Status is
// conveyed via the Action column's Approved badge instead of its own
// column, same as Standard Authorisation/Capture WE/PE Title's Capture
// tab). MCT No is recovered via reverse lookup (see getMctNoForVehicle);
function formatLocFmnUnit(row) {
  if (row.notes_scenario === "OTH" || (row.notes_scenario || "").toUpperCase() === "OTH") {
    return "Others";
  }
  return row.notes_scenario_value || "NA";
}

const AUTHORISE_TAB_COLUMNS = [
  ["Ser No", (row, index) => index + 1],
  ["MISO WE/PE No", (row) => row.miso_we_pe_no || "NA"],
  ["MCT No", (row) => row.mct_no || getMctNoForVehicle(row.veh_nomenclature)],
  ["Veh Nomenclature", (row) => row.veh_nomenclature || "NA"],
  ["Base Authorization", (row) => row.base_authorisation != null ? row.base_authorisation : 0],
  ["Amt of Incr/Decr", formatIncDecAmount],
  ["Condition", (row) => row.gen_notes_cond || row.condition || "NA"],
  ["General Notes Scenario", (row) => scenarioLabelByCode[row.notes_scenario] || row.notes_scenario || "NA"],
  ["Loc/ Fmn/ Unit", formatLocFmnUnit],
  ["Remarks", (row) => row.remarks || "NA"],
  ["Status", (row) => row.status || "Pending"],
];

const SEARCH_TAB_BASE_COLUMNS = [
  ["Ser No", (row, index) => index + 1],
  ["MISO WE/PE No", (row) => row.miso_we_pe_no || "NA"],
  ["MCT No", (row) => row.mct_no || getMctNoForVehicle(row.veh_nomenclature)],
  ["Veh Nomenclature", (row) => row.veh_nomenclature || "NA"],
  ["Base Authorization", (row) => row.base_authorisation != null ? row.base_authorisation : 0],
  ["Amt of Incr/Decr", formatIncDecAmount],
  ["Condition", (row) => row.gen_notes_cond || row.condition || "NA"],
  ["General Notes Scenario", (row) => scenarioLabelByCode[row.notes_scenario] || row.notes_scenario || "NA"],
  ["Loc/ Fmn/ Unit", formatLocFmnUnit],
  ["Remarks", (row) => row.remarks || "NA"],
];

const SEARCH_TAB_COLUMNS_WITH_LETTER = [
  ...SEARCH_TAB_BASE_COLUMNS,
  ["Reject Type", (row) => row.reject_type || "NA"],
  ["Reject Remarks", (row) => row.reject_reason || "NA"],
];

function hasAnyValue(obj) {
  return Object.values(obj).some((value) => value !== "" && value !== null && value !== undefined);
}

// Action buttons on the Authorise tab's own grid are driven purely by a
// row's actual status (never by tab/position), compared case-insensitively.
function normalizeStatus(status) {
  return (status || "").trim().toLowerCase();
}

function digitsOnly(value) {
  return value.replace(/[^0-9]/g, "");
}

// Shared field grid used both by the inline Authorise form and the Edit
// popup, mirroring Capture WE/PE Title's WePeFormFields / Standard
// Authorisation's StandardAuthFormFields pattern.
function IncDecNotesFormFields({ formData, onFieldChange, isFieldDisabled, vehicleOptions, scenarioOptionsData }) {
  const scenarioLabel = scenarioLabelByCode[formData.notesScenario] || "";
  const dynamicFieldOptions = formData.notesScenario
    ? (scenarioOptionsData[formData.notesScenario]?.options || []).map((v, i) => ({ id: i, value: v }))
    : [];

  return (
    <div className="form-grid">

      <div className="form-field full-width">
        <label>Type of Document <span className="required">*</span>
          {isFieldDisabled("typeOfDoc") && <Lock size={12} className="lock-icon" />}
        </label>
        <div className="radio-group">
          {["WE", "PE", "FE", "GSL"].map((option) => (
            <label key={option} className="radio-option">
              <input
                type="radio"
                name="typeOfDoc"
                disabled={isFieldDisabled("typeOfDoc")}
                checked={formData.typeOfDoc === option}
                onChange={() => onFieldChange("typeOfDoc", option)}
              />
              <span>{option}</span>
            </label>
          ))}
        </div>
      </div>

      <div className="form-field">
        <label>MISO WE/PE No <span className="required">*</span>
          {isFieldDisabled("misoWePeNo") && <Lock size={12} className="lock-icon" />}
        </label>
        <AsyncAutocompleteField
          placeholder="Search"
          disabled={isFieldDisabled("misoWePeNo")}
          value={formData.misoWePeNo}
          onChange={(text) => onFieldChange("misoWePeNo", text)}
          fetchOptions={(q) => searchMisoWePeNoDetailed(q, formData.typeOfDoc)}

          optionLabelKey="miso_we_pe"
          onSelect={(opt) => {
            onFieldChange("misoWePeNo", opt.miso_we_pe);
            onFieldChange("wePeTitle", opt.we_pe_title || "");
          }}
        />
      </div>

      <div className="form-field">
        <label>WE/PE Title
          <Lock size={12} className="lock-icon" />
        </label>
        <input type="text" placeholder="Auto-filled" disabled value={formData.wePeTitle} readOnly />
      </div>

      <div className="form-field">
        <label>
          General Notes Scenario <span className="required">*</span>
          {isFieldDisabled("notesScenario") && <Lock size={12} className="lock-icon" />}
        </label>
        <CustomSelect
          disabled={isFieldDisabled("notesScenario")}
          value={formData.notesScenario}
          onChange={(e) => {
            onFieldChange("notesScenario", e.target.value);
            onFieldChange("notesScenarioValue", "");
          }}
        >
          <option value="">SELECT</option>
          {scenarioOptions.map((option) => (
            <option key={option.code} value={option.code}>
              {option.label}
            </option>
          ))}
        </CustomSelect>
      </div>

      {formData.notesScenario && formData.notesScenario !== "OTH" && (
        <div className="form-field">
          <label>
            {scenarioLabel} <span className="required">*</span>
            {isFieldDisabled("notesScenarioValue") && <Lock size={12} className="lock-icon" />}
          </label>
          <AutocompleteField
            placeholder={"Search " + scenarioLabel.toLowerCase()}
            disabled={isFieldDisabled("notesScenarioValue")}
            value={formData.notesScenarioValue}
            onChange={(text) => onFieldChange("notesScenarioValue", text)}
            options={dynamicFieldOptions}
            optionLabelKey="value"
            onSelect={(opt) => onFieldChange("notesScenarioValue", opt.value)}
          />
        </div>
      )}

      <div className="form-field">
        <label>MCT No <span className="required">*</span>
          {isFieldDisabled("mctNo") && <Lock size={12} className="lock-icon" />}
        </label>
        <AutocompleteField
          placeholder="Search"
          disabled={isFieldDisabled("mctNo")}
          value={formData.mctNo}
          onChange={(text) => onFieldChange("mctNo", text)}
          options={vehicleOptions}
          optionLabelKey="mctNo"
          onSelect={(opt) => {
            onFieldChange("mctNo", opt.mctNo);
            onFieldChange("vehNomenclature", opt.vehNomenclature);
          }}
        />
      </div>

      <div className="form-field">
        <label>Veh Nomenclature
          {isFieldDisabled("vehNomenclature") && <Lock size={12} className="lock-icon" />}
        </label>
        <AutocompleteField
          placeholder="Search"
          disabled={isFieldDisabled("vehNomenclature")}
          value={formData.vehNomenclature}
          onChange={(text) => onFieldChange("vehNomenclature", text)}
          options={vehicleOptions}
          optionLabelKey="vehNomenclature"
          onSelect={(opt) => {
            onFieldChange("vehNomenclature", opt.vehNomenclature);
            onFieldChange("mctNo", opt.mctNo);
          }}
        />
      </div>

      <div className="form-field full-width">
        <label>
          Increase / Decrease <span className="required">*</span>
          {isFieldDisabled("incDecType") && <Lock size={12} className="lock-icon" />}
        </label>
        <div className="radio-group">
          {["Increase", "Decrease"].map((option) => {
            const isDecreaseBlocked = option === "Decrease" && Number(formData.baseAuthorisation || 0) === 0;
            return (
              <label key={option} className="radio-option">
                <input
                  type="radio"
                  name="incDecType"
                  disabled={isFieldDisabled("incDecType") || isDecreaseBlocked}
                  checked={formData.incDecType === option}
                  onChange={() => onFieldChange("incDecType", option)}
                />
                <span>{option}</span>
              </label>
            );
          })}
        </div>
      </div>

      <div className="form-field">
        <label>Base Authorization
          <Lock size={12} className="lock-icon" />
        </label>
        <input
          type="text"
          disabled
          readOnly
          value={formData.baseAuthorisation || 0}
        />
      </div>

      <div className="form-field">
        <label>Amount of Increase/Decrease <span className="required">*</span>
          {isFieldDisabled("incDecAmount") && <Lock size={12} className="lock-icon" />}
        </label>
        <input
          type="text"
          inputMode="numeric"
          placeholder="0"
          disabled={isFieldDisabled("incDecAmount")}
          value={formData.incDecAmount}
          onChange={(e) => onFieldChange("incDecAmount", digitsOnly(e.target.value))}
        />
      </div>

      <div className="form-field">
        <label>Condition <span className="required">*</span>
          {isFieldDisabled("condition") && <Lock size={12} className="lock-icon" />}
        </label>
        <input
          type="text"
          placeholder="Enter Condition"
          disabled={isFieldDisabled("condition")}
          value={formData.condition}
          onChange={(e) => onFieldChange("condition", e.target.value)}
        />
      </div>

      <div className="form-field">
        <label>Remarks
          {isFieldDisabled("remarks") && <Lock size={12} className="lock-icon" />}
        </label>
        <textarea
          placeholder="Enter remarks"
          rows={3}
          disabled={isFieldDisabled("remarks")}
          value={formData.remarks}
          onChange={(e) => onFieldChange("remarks", e.target.value)}
        />
      </div>

    </div>
  );
}

// Popup used from the Search tab's Edit action - mirrors Capture WE/PE
// Title's EditWePeModal / Standard Authorisation's EditStandardAuthModal
// exactly: seeded directly from the row that was clicked (no network
// fetch), MISO WE/PE No stays locked.
function EditIncDecNotesModal({ row, vehicleOptions, scenarioOptionsData, onClose, onUpdated, showToast }) {
  const getInitialState = (r) => ({
    typeOfDoc: r.type_of_doc || "",
    misoWePeNo: r.miso_we_pe_no || "",
    wePeTitle: r.we_pe_title || "",
    notesScenario: r.notes_scenario || "",
    notesScenarioValue: r.notes_scenario_value || "",
    mctNo: getMctNoForVehicle(r.veh_nomenclature),
    vehNomenclature: r.veh_nomenclature || "",
    incDecType: AUTH_TYPE_DISPLAY[r.notes_auth_type] || "",
    baseAuthorisation: r.base_authorisation ?? "",
    incDecAmount: r.notes_auth_value != null ? String(r.notes_auth_value) : "",
    condition: r.gen_notes_cond || r.condition || "",
    remarks: r.remarks || "",
  });

  const [initialData] = useState(() => getInitialState(row));
  const [formData, setFormData] = useState(() => getInitialState(row));
  const [saving, setSaving] = useState(false);
  const recordId = row.id;

  const handleFieldChange = (field, value) => {
    setFormData((prev) => {
      const next = { ...prev, [field]: value };
      if (field === "mctNo" && !value) {
        next.vehNomenclature = "";
      }
      if (field === "vehNomenclature" && !value) {
        next.mctNo = "";
      }
      return next;
    });
  };

  // Base Authorisation auto-fetch, same debounced pattern as the main form.
  useEffect(() => {
    const timer = setTimeout(async () => {
      if (!formData.misoWePeNo || !formData.vehNomenclature) {
        setFormData((prev) => (prev.baseAuthorisation ? { ...prev, baseAuthorisation: "" } : prev));
        return;
      }
      try {
        const result = await getBaseAuthorisation(formData.misoWePeNo, formData.vehNomenclature);
        setFormData((prev) => ({ ...prev, baseAuthorisation: result.authorisation ?? "" }));
      } catch (error) {
        console.error("Failed to fetch base authorisation:", error);
      }
    }, 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formData.misoWePeNo, formData.vehNomenclature]);

  const isFieldDisabled = (fieldKey) => {
    if (fieldKey === "typeOfDoc" || fieldKey === "misoWePeNo" || fieldKey === "wePeTitle") {
      return true;
    }
    return false;
  };

  // Others (OTH) has no dynamic Loc/Fmn/Unit field anymore, so it's never
  // required in that case.
  const getRequiredFields = () => {
    const fields = ["typeOfDoc", "misoWePeNo", "notesScenario", "notesScenarioValue", "mctNo", "incDecType", "incDecAmount", "condition"];
    return formData.notesScenario === "OTH" ? fields.filter((f) => f !== "notesScenarioValue") : fields;
  };

  const handleUpdate = async () => {
    const missingFields = getRequiredFields().filter((field) => !formData[field]);
    if (missingFields.length > 0) {
      const missingLabels = missingFields.map((field) => fieldLabels[field] || field).join(", ");
      showToast(`Please fill all required fields before updating: ${missingLabels}`);
      return;
    }

    // Validate that at least one non-Remarks field has changed
    const validation = validateUpdateData(formData, initialData);
    if (!validation.isValid) {
      showToast(validation.message);
      return;
    }
    const incDecAmt = Number(formData.incDecAmount || 0);
    if (incDecAmt <= 0) {
      if (formData.incDecType === "Increase") {
        showToast("Cannot increase: Increase amount must be greater than 0");
      } else if (formData.incDecType === "Decrease") {
        showToast("Cannot decrease: Decrease amount must be greater than 0");
      } else {
        showToast("Amount of Increase/Decrease must be greater than 0");
      }
      return;
    }
    if (formData.incDecType === "Decrease") {
      const baseAuth = Number(formData.baseAuthorisation || 0);
      if (baseAuth === 0) {
        showToast("Cannot decrease: Base Authorisation for this vehicle is 0");
        return;
      }
      if (incDecAmt > baseAuth) {
        showToast(`Cannot decrease: Decrease amount (${incDecAmt}) cannot exceed Base Authorisation (${baseAuth})`);
        return;
      }
    }

    const isValidMct = vehicleOptions.some(
      (v) => v.mctNo.trim().toUpperCase() === formData.mctNo.trim().toUpperCase()
    );
    if (!isValidMct) {
      showToast(`'${formData.mctNo}' is not a valid MCT No. Please select one from the list.`);
      return;
    }

    if (formData.vehNomenclature) {
      const isValidVehNomenclature = vehicleOptions.some(
        (v) => v.vehNomenclature.trim().toUpperCase() === formData.vehNomenclature.trim().toUpperCase()
      );
      if (!isValidVehNomenclature) {
        showToast(`'${formData.vehNomenclature}' is not a valid Veh Nomenclature. Please select one from the list.`);
        return;
      }
    }

    if (formData.notesScenario !== "OTH") {
      const validValues = scenarioOptionsData[formData.notesScenario]?.options || [];
      const isValidScenarioValue = validValues.some(
        (v) => v.trim().toUpperCase() === (formData.notesScenarioValue || "").trim().toUpperCase()
      );
      if (!isValidScenarioValue) {
        showToast(
          `'${formData.notesScenarioValue}' is not a valid ${scenarioLabelByCode[formData.notesScenario]} option. Please select one from the list.`
        );
        return;
      }
    }

    setSaving(true);
    try {
      await updateIncDecNotes(recordId, formData);

      let updatedRecord = {
        id: recordId,
        type_of_doc: formData.typeOfDoc,
        miso_we_pe_no: formData.misoWePeNo,
        we_pe_title: formData.wePeTitle,
        gen_notes_cond: formData.condition,
        condition: formData.condition,
        notes_auth_type: formData.incDecType === "Increase" ? "INC" : "DEC",
        notes_auth_value: formData.incDecAmount,
        remarks: formData.remarks,
        status: "Pending",
      };
      try {
        updatedRecord = await getIncDecNotesById(recordId);
      } catch (fetchError) {
        console.error("Failed to refresh updated record, showing submitted values instead:", fetchError);
      }

      showToast("Record updated successfully");
      onUpdated(updatedRecord);
      onClose();
    } catch (error) {
      console.error("Update failed:", error);
      const backendMessage = error.response?.data?.detail;
      showToast(backendMessage || "Failed to update record. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <h2 className="page-title">EDIT INCREASE / DECREASE GENERAL NOTES</h2>
        <p className="page-subtitle">{`EDITING RECORD #${recordId}`}</p>

        <IncDecNotesFormFields
          formData={formData}
          onFieldChange={handleFieldChange}
          isFieldDisabled={isFieldDisabled}
          vehicleOptions={vehicleOptions}
          scenarioOptionsData={scenarioOptionsData}
        />
        <div className="form-actions">
          <button className="btn btn-outline" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={handleUpdate} disabled={saving}>
            {saving ? "Saving..." : "Update"}
          </button>
        </div>
      </div>
    </div>
  );
}

// Popup opened from the Reject action, on both the Authorise tab's own
// grid and the Search tab's grid. Mirrors Standard Authorisation's/Capture
// WE/PE Title's RejectRemarksModal exactly (Error/Amendment checkboxes,
// Letter No required only for Amendment) rather than the simpler
// SimpleRejectModal used by the other Transport-related modules, since
// cue_tms_footnotes has the same reject_letter_no column.


function IncDecNotes() {
  // Tab is driven by the URL (/inc-dec-general-notes/:tab) instead of
  // plain local state - see captureTitle.jsx for the full rationale.
  const INC_DEC_TABS = ["authorise", "search"];
  const { tab } = useParams();
  const navigate = useNavigate();
  const activeTab = INC_DEC_TABS.includes(tab) ? tab : "authorise";
  const setActiveTab = (nextTab) => navigate(`/inc-dec-general-notes/${nextTab}`);

  useEffect(() => {
    if (tab !== activeTab) {
      navigate(`/inc-dec-general-notes/${activeTab}`, { replace: true });
    }
  }, [tab, activeTab, navigate]);
  const [formData, setFormData] = useState(initialFormState);
  const [searchData, setSearchData] = useState(initialSearchState);
  const [searchAppliedStatus, setSearchAppliedStatus] = useState(initialSearchState.status);
  const [searchResults, setSearchResults] = useState([]);
  const [authoriseResults, setAuthoriseResults] = useState([]);
  const [authoriseSearched, setAuthoriseSearched] = useState(false);
  const [searchSearched, setSearchSearched] = useState(false);
  const [formMode, setFormMode] = useState("create"); // "create" | "edit"
  const [editingId, setEditingId] = useState(null);
  const [initialAuthoriseEditData, setInitialAuthoriseEditData] = useState(null);
  const [isFormSaved, setIsFormSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toastMessage, setToastMessage] = useState("");
  const [toastVisible, setToastVisible] = useState(false);

  useEffect(() => {
    setIsFormSaved(false);
    setFormData(initialFormState);
    setAuthoriseResults([]);
    setAuthoriseSearched(false);
    setSearchData(initialSearchState);
    setSearchAppliedStatus(initialSearchState.status);
    setSearchResults([]);
    setSearchSearched(false);
    setToastVisible(false);
    setFormMode("create");
    setEditingId(null);
  }, [activeTab]);

  const [editModalRow, setEditModalRow] = useState(null);
  const [rejectModalRecordId, setRejectModalRecordId] = useState(null);
  const [approveModalRecord, setApproveModalRecord] = useState(null);
  const [approving, setApproving] = useState(false);
  const [deleteModalRow, setDeleteModalRow] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const [vehicleOptions, setVehicleOptions] = useState([]);
  const [scenarioOptionsData, setScenarioOptionsData] = useState({});

  useEffect(() => {
    let cancelled = false;
    async function loadOptions() {
      try {
        const vehicles = await getVehicleOptions();
        if (!cancelled) {
          const mapped = vehicles.map((v) => ({ id: v.id, mctNo: v.mct_no, vehNomenclature: v.veh_nomenclature }));
          setVehicleOptions(mapped);
          sharedVehicleOptions = mapped;
        }
      } catch (error) {
        console.error("Failed to load vehicle options:", error);
      }
      try {
        const scenarios = await getScenarioOptions();
        if (!cancelled) {
          setScenarioOptionsData(scenarios);
          sharedScenarioOptions = scenarios;
        }
      } catch (error) {
        console.error("Failed to load scenario options:", error);
      }
    }
    loadOptions();
    return () => {
      cancelled = true;
    };
  }, []);

  const showToast = (message) => {
    setToastMessage(message);
    setToastVisible(true);
    setTimeout(() => setToastVisible(false), 4000);
  };

  const handleChange = (field, value) => {
    setFormData((prev) => {
      const next = { ...prev, [field]: value };
      if (field === "typeOfDoc" && prev.typeOfDoc !== value) {
        next.misoWePeNo = "";
        next.wePeTitle = "";
        next.notesScenario = "";
        next.notesScenarioValue = "";
        next.mctNo = "";
        next.vehNomenclature = "";
        next.baseAuthorisation = "";
        next.incDecType = "";
        next.incDecAmount = "";
        next.condition = "";
        next.remarks = "";
      } else if (field === "misoWePeNo" && !value) {
        next.wePeTitle = "";
        next.notesScenario = "";
        next.notesScenarioValue = "";
        next.mctNo = "";
        next.vehNomenclature = "";
        next.baseAuthorisation = "";
        next.incDecType = "";
        next.incDecAmount = "";
        next.condition = "";
        next.remarks = "";
      } else if (field === "notesScenario" && prev.notesScenario !== value) {
        next.notesScenarioValue = "";
        next.mctNo = "";
        next.vehNomenclature = "";
        next.baseAuthorisation = "";
        next.incDecType = "";
        next.incDecAmount = "";
        next.condition = "";
        next.remarks = "";
      } else if (field === "notesScenarioValue" && !value && prev.notesScenario !== "OTH") {
        next.mctNo = "";
        next.vehNomenclature = "";
        next.baseAuthorisation = "";
        next.incDecType = "";
        next.incDecAmount = "";
        next.condition = "";
        next.remarks = "";
      } else if ((field === "mctNo" || field === "vehNomenclature") && !value) {
        next.mctNo = "";
        next.vehNomenclature = "";
        next.baseAuthorisation = "";
        next.incDecType = "";
        next.incDecAmount = "";
        next.condition = "";
        next.remarks = "";
      } else if (field === "incDecType" && prev.incDecType !== value) {
        next.incDecAmount = "";
        next.condition = "";
        next.remarks = "";
      } else if (field === "incDecAmount" && !value) {
        next.condition = "";
        next.remarks = "";
      } else if (field === "condition" && !value) {
        next.remarks = "";
      }
      return next;
    });
  };

  const handleSearchChange = (field, value) => {
    setSearchData((prev) => {
      const next = { ...prev, [field]: value };
      if (field === "misoWePeNo" && !value) {
        next.wePeTitle = "";
      }
      if (field === "mctNo" && !value) {
        next.vehNomenclature = "";
      }
      if (field === "vehNomenclature" && !value) {
        next.mctNo = "";
      }
      return next;
    });
  };

  useEffect(() => {
    if (!formData.misoWePeNo || (!formData.vehNomenclature && !formData.mctNo)) {
      setFormData((prev) => (prev.baseAuthorisation !== "" ? { ...prev, baseAuthorisation: "" } : prev));
      return undefined;
    }
    let cancelled = false;
    const fetchBase = async () => {
      try {
        const res = await getBaseAuthorisation(formData.misoWePeNo, formData.vehNomenclature, formData.mctNo);
        if (!cancelled) {
          const val = typeof res === "object" && res !== null ? (res.authorisation ?? 0) : (res ?? 0);
          setFormData((prev) => ({ ...prev, baseAuthorisation: val }));
        }
      } catch (err) {
        console.error("Failed to fetch base authorisation:", err);
      }
    };
    fetchBase();
    return () => {
      cancelled = true;
    };
  }, [formData.misoWePeNo, formData.vehNomenclature, formData.mctNo]);

  const resetFormToCreate = () => {
    setFormData(initialFormState);
    setFormMode("create");
    setEditingId(null);
    setInitialAuthoriseEditData(null);
  };

  const handleClear = () => {
    setIsFormSaved(false);
    resetFormToCreate();
    setAuthoriseResults([]);
    setAuthoriseSearched(false);
    setToastVisible(false);
  };

  const handleSearchClear = () => {
    setSearchData(initialSearchState);
    setSearchAppliedStatus(initialSearchState.status);
    setSearchResults([]);
    setSearchSearched(false);
    setToastVisible(false);
  };

  const getRequiredFields = () => {
    const fields = ["typeOfDoc", "misoWePeNo", "notesScenario", "notesScenarioValue", "mctNo", "incDecType", "incDecAmount", "condition"];
    return formData.notesScenario === "OTH" ? fields.filter((f) => f !== "notesScenarioValue") : fields;
  };

  const handleSave = async () => {
    const missingFields = getRequiredFields().filter((field) => !formData[field]);
    if (missingFields.length > 0) {
      const missingLabels = missingFields.map((field) => fieldLabels[field] || field).join(", ");
      showToast(`Please fill all required fields before saving: ${missingLabels}`);
      return;
    }
    const incDecAmt = Number(formData.incDecAmount || 0);
    if (incDecAmt <= 0) {
      if (formData.incDecType === "Increase") {
        showToast("Cannot increase: Increase amount must be greater than 0");
      } else if (formData.incDecType === "Decrease") {
        showToast("Cannot decrease: Decrease amount must be greater than 0");
      } else {
        showToast("Amount of Increase/Decrease must be greater than 0");
      }
      return;
    }
    if (formData.incDecType === "Decrease") {
      const baseAuth = Number(formData.baseAuthorisation || 0);
      if (baseAuth === 0) {
        showToast("Cannot decrease: Base Authorization for this vehicle is 0");
        return;
      }
      if (incDecAmt > baseAuth) {
        showToast(`Cannot decrease: Decrease amount (${incDecAmt}) cannot exceed Base Authorization (${baseAuth})`);
        return;
      }
    }

    const isValidMct = vehicleOptions.some(
      (v) => v.mctNo.trim().toUpperCase() === formData.mctNo.trim().toUpperCase()
    );
    if (!isValidMct) {
      showToast(`'${formData.mctNo}' is not a valid MCT No. Please select one from the list.`);
      return;
    }

    if (formData.vehNomenclature) {
      const isValidVehNomenclature = vehicleOptions.some(
        (v) => v.vehNomenclature.trim().toUpperCase() === formData.vehNomenclature.trim().toUpperCase()
      );
      if (!isValidVehNomenclature) {
        showToast(`'${formData.vehNomenclature}' is not a valid Veh Nomenclature. Please select one from the list.`);
        return;
      }
    }

    if (formData.notesScenario !== "OTH") {
      const validValues = scenarioOptionsData[formData.notesScenario]?.options || [];
      const isValidScenarioValue = validValues.some(
        (v) => v.trim().toUpperCase() === (formData.notesScenarioValue || "").trim().toUpperCase()
      );
      if (!isValidScenarioValue) {
        showToast(
          `'${formData.notesScenarioValue}' is not a valid ${scenarioLabelByCode[formData.notesScenario]} option. Please select one from the list.`
        );
        return;
      }
    }

    const isEdit = formMode === "edit" && editingId;
    if (isEdit) {
      const validation = validateUpdateData(formData, initialAuthoriseEditData);
      if (!validation.isValid) {
        showToast(validation.message);
        return;
      }
    }

    const targetMct = (formData.mctNo || "").trim().toUpperCase();
    const targetMiso = (formData.misoWePeNo || "").trim().toUpperCase();
    const targetScenario = (formData.notesScenario || "").trim().toUpperCase();
    const targetValue = (formData.notesScenarioValue || "").trim().toUpperCase();

    const isDuplicateLocal = authoriseResults.some((row) => {
      if (isEdit && row.id === editingId) return false;
      const rowMiso = (row.miso_we_pe_no || "").trim().toUpperCase();
      const rowMct = (row.mct_no || row.mctNo || row.mct_id || "").trim().toUpperCase();
      const rowScenario = (row.notes_scenario || "").trim().toUpperCase();
      const rowValue = (row.notes_scenario_value || "").trim().toUpperCase();

      const sameScenario = rowScenario === targetScenario ||
        (rowScenario === "LOC" && targetScenario === "LOCATION") || (rowScenario === "LOCATION" && targetScenario === "LOC") ||
        (rowScenario === "CMD" && targetScenario === "FORMATION") || (rowScenario === "FORMATION" && targetScenario === "CMD") ||
        (rowScenario === "OTH" && targetScenario === "OTHER") || (rowScenario === "OTHER" && targetScenario === "OTH");

      return rowMiso === targetMiso && rowMct === targetMct && sameScenario && rowValue === targetValue;
    });
    if (isDuplicateLocal) {
      showToast(`An INC/DEC record for MCT No '${formData.mctNo}' with this scenario & value already exists under MISO WE/PE '${formData.misoWePeNo}'`);
      return;
    }

    setSaving(true);
    try {
      let savedId;
      if (isEdit) {
        await updateIncDecNotes(editingId, formData);
        savedId = editingId;
      } else {
        const result = await saveIncDecNotes(formData);
        savedId = result.id;
      }

      let savedRecord = {
        id: savedId,
        type_of_doc: formData.typeOfDoc,
        miso_we_pe_no: formData.misoWePeNo,
        we_pe_title: formData.wePeTitle,
        mct_no: formData.mctNo,
        veh_nomenclature: formData.vehNomenclature,
        base_authorisation: formData.baseAuthorisation,
        gen_notes_cond: `${scenarioLabelByCode[formData.notesScenario] || ""}: ${formData.notesScenarioValue}`,
        notes_scenario: formData.notesScenario,
        notes_scenario_value: formData.notesScenarioValue,
        notes_auth_type: formData.incDecType === "Increase" ? "INC" : "DEC",
        notes_auth_value: formData.incDecAmount,
        remarks: formData.remarks,
        status: "Pending",
      };
      try {
        savedRecord = await getIncDecNotesById(savedId);
      } catch (fetchError) {
        console.error("Failed to refresh saved record, showing submitted values instead:", fetchError);
      }

      setAuthoriseResults((prev) => {
        if (isEdit) {
          return prev.map((r) => (r.id === savedRecord.id ? savedRecord : r));
        } else {
          return [savedRecord, ...prev.filter((r) => r.id !== savedRecord.id)];
        }
      });
      setAuthoriseSearched(false);
      setSearchResults((prev) => [savedRecord, ...prev.filter((r) => r.id !== savedRecord.id)]);

      showToast(isEdit ? "Record updated successfully" : "Data saved successfully");
      setIsFormSaved(true);
      setFormData((prev) => ({
        typeOfDoc: prev.typeOfDoc,
        misoWePeNo: prev.misoWePeNo,
        wePeTitle: prev.wePeTitle,
        notesScenario: "",
        notesScenarioValue: "",
        mctNo: "",
        vehNomenclature: "",
        incDecType: "",
        baseAuthorisation: "",
        incDecAmount: "",
        condition: "",
        remarks: "",
      }));
      setFormMode("create");
      setEditingId(null);
    } catch (error) {
      console.error("Save failed:", error);
      const backendMessage = error.response?.data?.detail;
      showToast(backendMessage || "Failed to save. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const searchRequestSeq = useRef({ authorise: 0, search: 0 });

  const runSearch = async (filters, setResultsFn, setSearchedFn, seqKey) => {
    const mySeq = ++searchRequestSeq.current[seqKey];
    try {
      let results = await searchIncDecNotes(filters);
      if (searchRequestSeq.current[seqKey] !== mySeq) return;
      if (seqKey === "authorise") {
        results = results.filter((r) => normalizeStatus(r.status) !== "rejected");
      }
      setResultsFn(results);
      setSearchedFn(true);
    } catch (error) {
      if (searchRequestSeq.current[seqKey] !== mySeq) return;
      console.error("Search failed:", error);
      const backendMessage = error.response?.data?.detail;
      showToast(backendMessage || "Search failed. Please try again.");
    }
  };

  const handleAuthoriseSearch = () => {
    runSearch(
      {
        typeOfDoc: formData.typeOfDoc,
        misoWePeNo: formData.misoWePeNo,
        wePeTitle: formData.wePeTitle,
        vehNomenclature: formData.vehNomenclature,
        status: null,
      },
      setAuthoriseResults,
      setAuthoriseSearched,
      "authorise"
    );
  };

  const handleSearchSubmit = () => {
    setSearchAppliedStatus(searchData.status);
    runSearch(searchData, setSearchResults, setSearchSearched, "search");
  };

  useEffect(() => {
    if (!searchSearched) return undefined;
    const timer = setTimeout(() => {
      setSearchAppliedStatus(searchData.status);
      runSearch(searchData, setSearchResults, setSearchSearched, "search");
    }, 400);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    searchData.typeOfDoc,
    searchData.misoWePeNo,
    searchData.wePeTitle,
    searchData.mctNo,
    searchData.vehNomenclature,
    searchData.status,
  ]);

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

  const handleOpenApproveModal = (row) => setApproveModalRecord(row);
  const handleCloseApproveModal = () => setApproveModalRecord(null);

  const handleConfirmApprove = async () => {
    const row = approveModalRecord;
    if (!row?.id) return;
    setApproving(true);
    try {
      await approveIncDecNotes(row.id);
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

  const handleOpenRejectModal = (row) => setRejectModalRecordId(row.id);
  const handleCloseRejectModal = () => setRejectModalRecordId(null);

  const handleRejected = async (id, payload) => {
    await rejectIncDecNotes(id, payload);
    showToast("Record rejected successfully");
    const updatedFields = { status: "Rejected", reject_type: payload.reject_type, reject_reason: payload.reject_reason };
    applyStatusChangeToSearchResults(id, updatedFields);
    setAuthoriseResults((prev) => prev.filter((r) => r.id !== id));
  };

  const handleOpenEditModal = (row) => setEditModalRow(row);
  const handleCloseEditModal = () => setEditModalRow(null);

  const handleModalUpdated = (updatedRecord) => {
    applyStatusChangeToSearchResults(updatedRecord.id, updatedRecord);
    setAuthoriseResults((prev) => [updatedRecord, ...prev.filter((r) => r.id !== updatedRecord.id)]);
  };

  const handleOpenDeleteModal = (row) => setDeleteModalRow(row);
  const handleCloseDeleteModal = () => setDeleteModalRow(null);

  const handleConfirmDelete = async () => {
    const row = deleteModalRow;
    if (!row) return;
    setDeleting(true);
    try {
      await deleteIncDecNotes(row.id);
      setAuthoriseResults((prev) => prev.filter((r) => r.id !== row.id));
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

  const handlePrint = () => {
    if (searchResults.length === 0) return;

    const headerHtml = searchTabColumns.map(([label]) => `<th>${label}</th>`).join("");
    const rowsHtml = searchResults
      .map(
        (row, index) =>
          `<tr>${searchTabColumns.map(([, getValue]) => `<td>${getValue(row, index)}</td>`).join("")}</tr>`
      )
      .join("");

    printHtml(`
      <html>
        <head>
          <title>Search Increase/Decrease Notes for Transport</title>
          <style>
            body { font-family: Arial, sans-serif; padding: 20px; }
            h1 { font-size: 18px; color: #14568c; text-align: center; margin-bottom: 16px; }
            table { width: 100%; border-collapse: collapse; }
            th, td { border: 1px solid #cbd5e1; padding: 6px 8px; font-size: 11px; text-align: left; }
            th { background-color: #f1f5f9; text-transform: uppercase; }
          </style>
        </head>
        <body>
          <h1>Search Increase/Decrease Notes for Transport</h1>
          <table>
            <thead><tr>${headerHtml}</tr></thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </body>
      </html>
    `);
  };



  const getIncDecFieldOrder = () => {
    const order = ["typeOfDoc", "misoWePeNo", "notesScenario"];
    if (formData.notesScenario && formData.notesScenario !== "OTH") {
      order.push("notesScenarioValue");
    }
    order.push(
      ["mctNo", "vehNomenclature"],
      "incDecType",
      "incDecAmount",
      "condition",
      "remarks"
    );
    return order;
  };

  const isUnlocked = (fieldKey) => {
    return isFieldUnlocked(fieldKey, formData, getIncDecFieldOrder());
  };

  const isFieldDisabled = (fieldKey) => {
    if (formMode === "edit") return false;
    if (isFormSaved && (fieldKey === "typeOfDoc" || fieldKey === "misoWePeNo" || fieldKey === "wePeTitle")) {
      return true;
    }
    return !isUnlocked(fieldKey);
  };

  const handleEditAuthoriseRow = (row) => {
    setEditModalRow(row);
  };

  const isCaptureSearchEnabled = hasAnyValue(formData);
  const isSearchTabSearchEnabled = Boolean(searchData.typeOfDoc);

  const searchTabColumns =
    searchAppliedStatus === "Rejected"
      ? SEARCH_TAB_COLUMNS_WITH_LETTER
      : SEARCH_TAB_BASE_COLUMNS;

  const makeRenderRowActions = ({ onEdit }) => (row) => {
    if (normalizeStatus(row.status) === "approved") {
      return (
        <div className="action-icons">
          <button className="action-icon-btn action-approve" title="Approved" onClick={(e) => e.preventDefault()}>
            <CheckCircle2 size={15} />
          </button>
        </div>
      );
    }
    return (
      <div className="action-icons">
        <button className="action-icon-btn action-edit" title="Edit" onClick={() => onEdit(row)}>
          <Pencil size={15} />
        </button>
      </div>
    );
  };

  const renderSearchStatusActions = (row) => {
    const filterStatus = searchAppliedStatus;
    const isRejected = normalizeStatus(row.status) === "rejected";

    if (filterStatus === "Pending") {
      return (
        <div className="action-icons">
          <button className="action-icon-btn action-approve" title="Approve" onClick={() => handleOpenApproveModal(row)}>
            <CheckCircle2 size={15} />
          </button>
          <button
            className="action-icon-btn action-reject"
            title={isRejected ? "Already Rejected" : "Reject"}
            onClick={() => handleOpenRejectModal(row)}
            disabled={isRejected}
          >
            <XCircle size={15} />
          </button>
          <button className="action-icon-btn action-delete" title="Delete" onClick={() => handleOpenDeleteModal(row)}>
            <Trash2 size={15} />
          </button>
          <button className="action-icon-btn action-edit" title="Update" onClick={() => handleOpenEditModal(row)}>
            <Pencil size={15} />
          </button>
        </div>
      );
    }

    if (filterStatus === "Approved") {
      return (
        <div className="action-icons">
          <button
            className="action-icon-btn action-reject"
            title={isRejected ? "Already Rejected" : "Reject"}
            onClick={() => handleOpenRejectModal(row)}
            disabled={isRejected}
          >
            <XCircle size={15} />
          </button>
        </div>
      );
    }

    if (filterStatus === "Rejected") {
      return (
        <div className="action-icons">
          <button className="action-icon-btn action-approve" title="Approve" onClick={() => handleOpenApproveModal(row)}>
            <CheckCircle2 size={15} />
          </button>
          <button className="action-icon-btn action-delete" title="Delete" onClick={() => handleOpenDeleteModal(row)}>
            <Trash2 size={15} />
          </button>
          <button className="action-icon-btn action-edit" title="Update" onClick={() => handleOpenEditModal(row)}>
            <Pencil size={15} />
          </button>
        </div>
      );
    }

    return <div className="action-icons" />;
  };

  return (
    <div className="capture-title-page">
      <Toast message={toastMessage} visible={toastVisible} />

      {editModalRow && (
        <EditIncDecNotesModal
          row={editModalRow}
          vehicleOptions={vehicleOptions}
          scenarioOptionsData={scenarioOptionsData}
          onClose={handleCloseEditModal}
          onUpdated={handleModalUpdated}
          showToast={showToast}
        />
      )}

      {rejectModalRecordId && (
        <RejectModal
          recordId={rejectModalRecordId}
          onClose={handleCloseRejectModal}
          onRejected={handleRejected}
          showToast={showToast}
        />
      )}



      {deleteModalRow && (
        <ConfirmModal
          title="Delete Record"
          message="Are you sure you want to delete this record?"
          confirmLabel="Delete"
          saving={deleting}
          onConfirm={handleConfirmDelete}
          onClose={handleCloseDeleteModal}
        />
      )}

      <div className="panel-head">
        <div className="panel-head__text">
          {activeTab === "authorise" ? (
            <>
              <h2 className="page-title">INCREASE / DECREASE GENERAL NOTES FOR TRANSPORT</h2>
            </>
          ) : (
            <>
              <h2 className="page-title">SEARCH INCREASE / DECREASE GENERAL NOTES FOR TRANSPORT</h2>
            </>
          )}
        </div>
        <div className="tab-toggle">
          <button
            className={"tab-toggle-btn" + (activeTab === "authorise" ? " active" : "")}
            onClick={() => setActiveTab("authorise")}
          >
            Authorize
          </button>
          <button
            className={"tab-toggle-btn" + (activeTab === "search" ? " active" : "")}
            onClick={() => setActiveTab("search")}
          >Search</button>
        </div>
      </div>

      {activeTab === "authorise" ? (
        <>
          <div className="capture-form-card">
            <IncDecNotesFormFields
              formData={formData}
              onFieldChange={handleChange}
              isFieldDisabled={isFieldDisabled}
              vehicleOptions={vehicleOptions}
              scenarioOptionsData={scenarioOptionsData}
            />

            <div className="form-actions">
              <button className="btn btn-outline" onClick={handleClear}>
                {formMode === "edit" ? "Cancel" : "Clear"}
              </button>
              <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
                {saving ? "Saving..." : formMode === "edit" ? "Update" : "Save"}
              </button>
              {formMode === "create" && (
                <button
                  className="btn btn-outline"
                  disabled={!isCaptureSearchEnabled}
                  onClick={handleAuthoriseSearch}
                >Search</button>
              )}
            </div>
          </div>

          {formMode === "create" && (authoriseSearched || authoriseResults.length > 0) && (
            <div className="capture-search-results">
              <SearchResultsTable
                results={authoriseResults}
                columns={AUTHORISE_TAB_COLUMNS}
                renderActions={makeRenderRowActions({
                  onEdit: handleEditAuthoriseRow,
                })}
                searched={authoriseSearched}
                pageSize={5}
                hideQuickSearch={!authoriseSearched}
              />
            </div>
          )}
        </>
      ) : (
        <>
          <div className="capture-form-card">
            <div className="form-grid">

              <div className="form-field full-width">
                <label>Type of Document <span className="required">*</span></label>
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
                <label>MISO WE/PE No
                  {!searchData.typeOfDoc && <Lock size={12} className="lock-icon" />}
                </label>
                <AsyncAutocompleteField
                  placeholder="Search"
                  disabled={!searchData.typeOfDoc}
                  value={searchData.misoWePeNo}
                  onChange={(text) => handleSearchChange("misoWePeNo", text)}
                  fetchOptions={(q) => searchMisoWePeNoDetailed(q, searchData.typeOfDoc)}

                  optionLabelKey="miso_we_pe"
                  onSelect={(opt) => {
                    handleSearchChange("misoWePeNo", opt.miso_we_pe);
                    handleSearchChange("wePeTitle", opt.we_pe_title || "");
                  }}
                />
              </div>

              <div className="form-field">
                <label>WE/PE Title
                  {!searchData.typeOfDoc && <Lock size={12} className="lock-icon" />}
                </label>
                <AsyncAutocompleteField
                  placeholder="Enter title"
                  disabled={!searchData.typeOfDoc}
                  value={searchData.wePeTitle}
                  onChange={(text) => handleSearchChange("wePeTitle", text)}
                  fetchOptions={searchWePeTitle}
                  optionLabelKey="we_pe_title"
                  onSelect={(opt) => handleSearchChange("wePeTitle", opt.we_pe_title)}
                  noMatchesLabel="No matching titles found"
                />
              </div>

              <div className="form-field">
                <label>MCT No
                  {!searchData.typeOfDoc && <Lock size={12} className="lock-icon" />}
                </label>
                <AutocompleteField
                  placeholder="Search"
                  disabled={!searchData.typeOfDoc}
                  value={searchData.mctNo}
                  onChange={(text) => handleSearchChange("mctNo", text)}
                  options={vehicleOptions}
                  optionLabelKey="mctNo"
                  onSelect={(opt) => {
                    handleSearchChange("mctNo", opt.mctNo);
                    handleSearchChange("vehNomenclature", opt.vehNomenclature);
                  }}
                />
              </div>

              <div className="form-field">
                <label>Veh Nomenclature
                  {!searchData.typeOfDoc && <Lock size={12} className="lock-icon" />}
                </label>
                <AutocompleteField
                  placeholder="Search"
                  disabled={!searchData.typeOfDoc}
                  value={searchData.vehNomenclature}
                  onChange={(text) => handleSearchChange("vehNomenclature", text)}
                  options={vehicleOptions}
                  optionLabelKey="vehNomenclature"
                  onSelect={(opt) => {
                    handleSearchChange("vehNomenclature", opt.vehNomenclature);
                    handleSearchChange("mctNo", opt.mctNo);
                  }}
                />
              </div>

              <div className="form-field">
                <label>Status
                  {!searchData.typeOfDoc && <Lock size={12} className="lock-icon" />}
                </label>
                <CustomSelect
                  disabled={!searchData.typeOfDoc}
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
                className="btn btn-outline"
                disabled={!isSearchTabSearchEnabled}
                onClick={handleSearchSubmit}
              >Search</button>
              <button
                className="btn btn-outline"
                disabled={searchResults.length === 0}
                onClick={handlePrint}
              >Print</button>
            </div>
          </div>

          {(searchSearched || searchResults.length > 0) && (
            <div className="capture-search-results">
              <SearchResultsTable
                results={searchResults}
                columns={searchTabColumns}
                renderActions={renderSearchStatusActions}
                hideActionColumn={searchAppliedStatus === "All"}
                searched={searchSearched}
                pageSize={5}
              />
            </div>
          )}
        </>
      )}

      {approveModalRecord && (
        <ApproveConfirmModal
          module="incDecNotes"
          record={approveModalRecord}
          saving={approving}
          onConfirm={handleConfirmApprove}
          onClose={handleCloseApproveModal}
        />
      )}
    </div>
  );
}

export default IncDecNotes;