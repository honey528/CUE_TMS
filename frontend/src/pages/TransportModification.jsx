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
import { getVehicleOptions } from "../services/standardAuthService";
import {
  saveTransportModification,
  getTransportModificationById,
  updateTransportModification,
  getBaseAuthorisation,
  searchTransportModification,
  approveTransportModification,
  rejectTransportModification,
  deleteTransportModification,
  mapRecordToFormData,
} from "../services/transportModificationService";
import { printHtml } from "../utils/printHtml";
import { validateUpdateData } from "../utils/editValidation";
import { isFieldUnlocked } from "../utils/sequentialForm";
import "./CaptureTitle.css";

let sharedVehicleOptions = [];

function getMctNoForVehicle(vehNomenclature) {
  if (!vehNomenclature) return "NA";
  const match = sharedVehicleOptions.find(
    (vehicle) => vehicle.vehNomenclature.toLowerCase() === vehNomenclature.toLowerCase()
  );
  return match ? match.mctNo : "NA";
}

// Modification is a single A-Z code field per the business spec (not a
// scenario + dynamic value pair) - options are generated once, A through Z.
const modificationOptions = Array.from({ length: 26 }, (_, i) => ({
  id: i + 1,
  value: String.fromCharCode(65 + i),
}));

// Modification Scenario dropdown - LOCATION, UNIT, FORMATION, OTHER.
const scenarioOptions = [
  { code: "FORMATION", label: "FORMATION" },
  { code: "LOCATION", label: "LOCATION" },
  { code: "OTHER", label: "OTHERS" },
  { code: "UNIT", label: "UNIT" },
];

const scenarioLabelByCode = {
  LOCATION: "Location",
  UNIT: "Unit",
  FORMATION: "Formation",
  OTHER: "Others",
  LOC: "Location",
  CMD: "Formation",
  OTH: "Others",
};

// Mock master data for each scenario's dynamic field - same temporary
// approach as MCT No/Veh Nomenclature until real lookup tables exist.
const scenarioFieldOptions = {
  LOCATION: [
    { id: 1, value: "Delhi" },
    { id: 2, value: "Pune" },
    { id: 3, value: "Chandigarh" },
  ],
  UNIT: [
    { id: 1, value: "1 Infantry Battalion" },
    { id: 2, value: "2 Armoured Regiment" },
    { id: 3, value: "15 INF DIV" },
    { id: 4, value: "20 INF DIV" },
  ],
  FORMATION: [
    { id: 1, value: "Northern Command" },
    { id: 2, value: "Southern Command" },
    { id: 3, value: "Eastern Command" },
    { id: 4, value: "Western Command" },
  ],
  OTHER: [
    { id: 1, value: "Special Detachment" },
    { id: 2, value: "Reserve Pool" },
  ],
  LOC: [
    { id: 1, value: "Delhi" },
    { id: 2, value: "Pune" },
    { id: 3, value: "Chandigarh" },
  ],
  CMD: [
    { id: 1, value: "Northern Command" },
    { id: 2, value: "Southern Command" },
    { id: 3, value: "Eastern Command" },
    { id: 4, value: "Western Command" },
  ],
  OTH: [
    { id: 1, value: "Special Detachment" },
    { id: 2, value: "Reserve Pool" },
  ],
};

const initialFormState = {
  typeOfDoc: "",
  misoWePeNo: "",
  wePeTitle: "",
  modification: "",
  modScenario: "",
  modScenarioValue: "",
  mctNo: "",
  vehNomenclature: "",
  incDecType: "",
  baseAuthorisation: "",
  incDecAmount: "",
  remarks: "",
};

const initialSearchState = {
  typeOfDoc: "",
  misoWePeNo: "",
  wePeTitle: "",
  mctNo: "",
  vehNomenclature: "",
  modification: "",
  status: "",
};

const fieldLabels = {
  typeOfDoc: "Type of Document",
  misoWePeNo: "MISO WE/PE No",
  wePeTitle: "WE/PE Title",
  modification: "Modification",
  modScenario: "Modification Scenario",
  modScenarioValue: "Modification Scenario",
  mctNo: "MCT No",
  vehNomenclature: "Veh Nomenclature",
  incDecType: "Increase/Decrease",
  incDecAmount: "Amount of Increase/Decrease",
  remarks: "Remarks",
};

const AUTH_TYPE_DISPLAY = { INC: "Increase", DEC: "Decrease" };

function formatIncDecAmount(row) {
  if (row.mod_auth_amount == null) return "NA";
  const amount = Math.abs(Number(row.mod_auth_amount));
  if (Number.isNaN(amount)) return "NA";
  const isDec = row.mod_auth_operation_type === "DEC" || (row.mod_auth_operation_type || "").toLowerCase() === "decrease";
  const prefix = isDec ? "DEC" : "INC";
  return `${prefix} ${amount}`;
}

// Authorise tab's own grid - always the full field list (Status is
// conveyed via the Action column's Approved badge instead of its own
// column, same as Standard Authorisation/Inc-Dec Notes' Authorise tab).
// MCT No is recovered via reverse lookup (see getMctNoForVehicle);
// Modification Scenario/Loc-Fmn-Unit are mod_scenario/mod_scenario_value
// shown as their own columns, matching the requested Search Result field
// list exactly.
const AUTHORISE_TAB_COLUMNS = [
  ["Ser No", (row, index) => index + 1],
  ["MISO WE/PE No", (row) => row.miso_we_pe_no || "NA"],
  ["MCT No", (row) => row.mct_no || row.mctNo || row.mct_id || getMctNoForVehicle(row.veh_nomenclature) || "NA"],
  ["Veh Nomenclature", (row) => row.veh_nomenclature || "NA"],
  ["Modification", (row) => row.modification || "NA"],
  ["Base Authorization", (row) => (row.base_authorisation != null ? row.base_authorisation : 0)],
  ["Amt of Incr/Decr", formatIncDecAmount],
  ["Modification Scenario", (row) => scenarioLabelByCode[row.mod_scenario] || row.mod_scenario || "NA"],
  ["Loc/ Fmn/ Unit", (row) => row.mod_scenario_value || "NA"],
  ["Remarks", (row) => row.remarks || "NA"],
  ["Status", (row) => row.status || "Pending"],
];

const SEARCH_TAB_BASE_COLUMNS = [
  ["Ser No", (row, index) => index + 1],
  ["MISO WE/PE No", (row) => row.miso_we_pe_no || "NA"],
  ["MCT No", (row) => row.mct_no || row.mctNo || row.mct_id || getMctNoForVehicle(row.veh_nomenclature) || "NA"],
  ["Veh Nomenclature", (row) => row.veh_nomenclature || "NA"],
  ["Modification", (row) => row.modification || "NA"],
  ["Base Authorization", (row) => (row.base_authorisation != null ? row.base_authorisation : 0)],
  ["Amt of Incr/Decr", formatIncDecAmount],
  ["Modification Scenario", (row) => scenarioLabelByCode[row.mod_scenario] || row.mod_scenario || "NA"],
  ["Loc/ Fmn/ Unit", (row) => row.mod_scenario_value || "NA"],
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

// Modification is a single A-Z code field - strips anything that isn't a
// letter, uppercases as-you-type (so "b" becomes "B"), and caps the result
// at 1 character, matching modificationOptions (single-letter A-Z codes)
// exactly - typing "ab" leaves just "A" in the field.
function lettersOnlyUppercase(value) {
  return value.replace(/[^a-zA-Z]/g, "").toUpperCase().slice(0, 1);
}

// Shared field grid used both by the inline Authorise form and the Edit
// popup, mirroring Inc/Dec Notes' IncDecNotesFormFields pattern exactly.
function TransportModificationFormFields({ formData, onFieldChange, isFieldDisabled, vehicleOptions = [] }) {
  const scenarioLabel = scenarioLabelByCode[formData.modScenario] || "";
  const dynamicFieldOptions = formData.modScenario ? scenarioFieldOptions[formData.modScenario] || [] : [];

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
        <label>Modification <span className="required">*</span>
          {isFieldDisabled("modification") && <Lock size={12} className="lock-icon" />}
        </label>
        <AutocompleteField
          placeholder="Search A-Z"
          disabled={isFieldDisabled("modification")}
          value={formData.modification}
          onChange={(text) => onFieldChange("modification", lettersOnlyUppercase(text))}
          options={modificationOptions}
          optionLabelKey="value"
          onSelect={(opt) => onFieldChange("modification", opt.value)}
        />
      </div>

      <div className="form-field">
        <label>Modification Scenario <span className="required">*</span>
          {isFieldDisabled("modScenario") && <Lock size={12} className="lock-icon" />}
        </label>
        <CustomSelect
          disabled={isFieldDisabled("modScenario")}
          value={formData.modScenario}
          onChange={(e) => {
            onFieldChange("modScenario", e.target.value);
            onFieldChange("modScenarioValue", "");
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

      {formData.modScenario && formData.modScenario !== "OTH" && formData.modScenario !== "OTHER" && (
        <div className="form-field">
          <label>
            {scenarioLabel} <span className="required">*</span>
            {isFieldDisabled("modScenarioValue") && <Lock size={12} className="lock-icon" />}
          </label>
          <AutocompleteField
            placeholder={"Search " + scenarioLabel.toLowerCase()}
            disabled={isFieldDisabled("modScenarioValue")}
            value={formData.modScenarioValue}
            onChange={(text) => onFieldChange("modScenarioValue", text)}
            options={dynamicFieldOptions}
            optionLabelKey="value"
            onSelect={(opt) => onFieldChange("modScenarioValue", opt.value)}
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
            // Decrease is blocked whenever the fetched Base Authorisation for
            // this MISO WE/PE + vehicle is 0 (or not yet known) - there is
            // nothing to decrease from in that case.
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

// Edit popup - fetches the full record on mount to ensure we have all fields.
function EditTransportModificationModal({ row, vehicleOptions, searchResults = [], onClose, onUpdated, showToast }) {
  const [initialData, setInitialData] = useState(() => mapRecordToFormData(row, vehicleOptions));
  const [formData, setFormData] = useState({
    ...mapRecordToFormData(row, vehicleOptions),
  });
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const recordId = row.id;

  useEffect(() => {
    let isMounted = true;
    async function loadFullRecord() {
      try {
        const fullRecord = await getTransportModificationById(recordId);
        if (isMounted) {
          const mapped = mapRecordToFormData(fullRecord, vehicleOptions);
          setFormData((prev) => ({
            ...prev,
            ...mapped,
          }));
          setInitialData(mapped);
        }
      } catch (error) {
        console.error("Failed to load full record for edit:", error);
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    loadFullRecord();
    return () => {
      isMounted = false;
    };
  }, [recordId, vehicleOptions]);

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
    const fields = ["typeOfDoc", "misoWePeNo", "mctNo", "modification", "modScenario", "modScenarioValue", "incDecType", "incDecAmount"];
    return formData.modScenario === "OTH" || formData.modScenario === "OTHER" ? fields.filter((f) => f !== "modScenarioValue") : fields;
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

    const isInitialMct = initialData && (formData.mctNo || "").trim().toUpperCase() === (initialData.mctNo || "").trim().toUpperCase();
    const isValidMct = isInitialMct || (vehicleOptions || []).some(
      (v) => (v.mctNo || "").trim().toUpperCase() === (formData.mctNo || "").trim().toUpperCase()
    );
    if (!isValidMct) {
      showToast(`'${formData.mctNo}' is not a valid MCT No. Please select one from the list.`);
      return;
    }

    if (formData.vehNomenclature) {
      const isInitialVeh = initialData && (formData.vehNomenclature || "").trim().toUpperCase() === (initialData.vehNomenclature || "").trim().toUpperCase();
      const isValidVehNomenclature = isInitialVeh || (vehicleOptions || []).some(
        (v) => (v.vehNomenclature || "").trim().toUpperCase() === (formData.vehNomenclature || "").trim().toUpperCase()
      );
      if (!isValidVehNomenclature) {
        showToast(`'${formData.vehNomenclature}' is not a valid Veh Nomenclature. Please select one from the list.`);
        return;
      }
    }

    if (formData.modScenario !== "OTH" && formData.modScenario !== "OTHER") {
      const validValues = (scenarioFieldOptions[formData.modScenario] || []).map((o) => o.value);
      const isInitialScenarioVal = initialData && (formData.modScenarioValue || "").trim().toUpperCase() === (initialData.modScenarioValue || "").trim().toUpperCase();
      const isValidScenarioValue = isInitialScenarioVal || validValues.some(
        (v) => v.trim().toUpperCase() === (formData.modScenarioValue || "").trim().toUpperCase()
      );
      if (!isValidScenarioValue && validValues.length > 0) {
        showToast(
          `'${formData.modScenarioValue}' is not a valid ${scenarioLabelByCode[formData.modScenario] || formData.modScenario} option. Please select one from the list.`
        );
        return;
      }
    }

    const targetMct = (formData.mctNo || "").trim().toUpperCase();
    const targetMiso = (formData.misoWePeNo || "").trim().toUpperCase();
    const targetMod = (formData.modification || "").trim().toUpperCase();
    const targetScenario = (formData.modScenario || "").trim().toUpperCase();
    const targetValue = (formData.modScenarioValue || "").trim().toUpperCase();

    const isDuplicateLocal = (searchResults || []).some((row) => {
      if (row.id === recordId) return false;
      const rowMiso = (row.miso_we_pe_no || "").trim().toUpperCase();
      const rowMct = (row.mct_no || row.mctNo || row.mct_id || "").trim().toUpperCase();
      const rowMod = (row.modification || "").trim().toUpperCase();
      const rowScenario = (row.mod_scenario || "").trim().toUpperCase();
      const rowValue = (row.mod_scenario_value || "").trim().toUpperCase();

      const sameScenario = rowScenario === targetScenario ||
        (rowScenario === "LOC" && targetScenario === "LOCATION") || (rowScenario === "LOCATION" && targetScenario === "LOC") ||
        (rowScenario === "CMD" && targetScenario === "FORMATION") || (rowScenario === "FORMATION" && targetScenario === "CMD") ||
        (rowScenario === "OTH" && targetScenario === "OTHER") || (rowScenario === "OTHER" && targetScenario === "OTH");

      return rowMiso === targetMiso && rowMct === targetMct && rowMod === targetMod && sameScenario && rowValue === targetValue;
    });
    if (isDuplicateLocal) {
      showToast(`A Modification record for MCT No '${formData.mctNo}' with Modification '${formData.modification}', scenario '${formData.modScenario}' ('${formData.modScenarioValue}') already exists under MISO WE/PE '${formData.misoWePeNo}'`);
      return;
    }

    setSaving(true);
    try {
      await updateTransportModification(recordId, formData);

      let updatedRecord = {
        id: recordId,
        type_of_doc: formData.typeOfDoc,
        miso_we_pe_no: formData.misoWePeNo,
        we_pe_title: formData.wePeTitle,
        modification: formData.modification,
        mod_scenario: formData.modScenario,
        mod_scenario_value: formData.modScenarioValue,
        mod_auth_operation_type: formData.incDecType === "Increase" ? "INC" : "DEC",
        mod_auth_amount: formData.incDecAmount,
        remarks: formData.remarks,
        status: "Pending",
      };
      try {
        updatedRecord = await getTransportModificationById(recordId);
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
        <h2 className="page-title">EDIT AUTHORISATION OF TRANSPORT UNDER MODIFICATION</h2>
        <p className="page-subtitle">{`EDITING RECORD #${recordId}`}</p>

        {loading ? (
          <div style={{ padding: "40px", textAlign: "center", color: "var(--ink-faint)" }}>
            Loading record details...
          </div>
        ) : (
          <>
            <div className="section-heading">Edit Authorisation</div>
            <TransportModificationFormFields
              formData={formData}
              onFieldChange={handleFieldChange}
              isFieldDisabled={isFieldDisabled}
              vehicleOptions={vehicleOptions}
            />
            <div className="form-actions">
              <button className="btn btn-outline" onClick={onClose} disabled={saving}>Cancel</button>
              <button className="btn btn-primary" onClick={handleUpdate} disabled={saving}>
                {saving ? "Saving..." : "Update"}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// Popup opened from the Reject action, on both the Authorise tab's own
// grid and the Search tab's grid. Mirrors Inc/Dec Notes'/Standard
// Authorisation's RejectRemarksModal exactly (Error/Amendment checkboxes,
// Letter No required only for Amendment), since cue_tms_modification has
// the same reject_letter_no column.


function TransportModification() {
  // Tab is driven by the URL (/transport-modification/:tab) instead of
  // plain local state - see captureTitle.jsx for the full rationale.
  const TRANSPORT_MOD_TABS = ["authorise", "search"];
  const { tab } = useParams();
  const navigate = useNavigate();
  const activeTab = TRANSPORT_MOD_TABS.includes(tab) ? tab : "authorise";
  const setActiveTab = (nextTab) => navigate(`/transport-modification/${nextTab}`);

  useEffect(() => {
    if (tab !== activeTab) {
      navigate(`/transport-modification/${activeTab}`, { replace: true });
    }
  }, [tab, activeTab, navigate]);
  const [vehicleOptions, setVehicleOptions] = useState([]);

  useEffect(() => {
    let cancelled = false;
    async function loadVehicles() {
      try {
        const options = await getVehicleOptions();
        if (cancelled) return;
        const mapped = (options || []).map((v) => ({
          id: v.id,
          mctNo: v.mct_no || v.mctNo,
          vehNomenclature: v.veh_nomenclature || v.vehNomenclature,
        }));
        setVehicleOptions(mapped);
        sharedVehicleOptions = mapped;
      } catch (error) {
        console.error("Failed to load vehicle options:", error);
      }
    }
    loadVehicles();
    return () => {
      cancelled = true;
    };
  }, []);

  const [formData, setFormData] = useState(initialFormState);
  const [isFormSaved, setIsFormSaved] = useState(false);
  const [searchData, setSearchData] = useState(initialSearchState);
  // Committed Status filter value - only updated when a Search tab search
  // actually runs, never by the dropdown alone - same fix as Standard
  // Authorisation/Inc-Dec Notes' Search tab.
  const [searchAppliedStatus, setSearchAppliedStatus] = useState(initialSearchState.status);
  const [searchResults, setSearchResults] = useState([]);
  const [authoriseResults, setAuthoriseResults] = useState([]);
  const [authoriseSearched, setAuthoriseSearched] = useState(false);
  const [authoriseSearchTrigger, setAuthoriseSearchTrigger] = useState("");
  const [searchSearched, setSearchSearched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toastMessage, setToastMessage] = useState("");
  const [toastVisible, setToastVisible] = useState(false);

  const [editModalRow, setEditModalRow] = useState(null);
  const [rejectModalRecordId, setRejectModalRecordId] = useState(null);
  const [approveModalRecord, setApproveModalRecord] = useState(null);
  const [approving, setApproving] = useState(false);
  const [deleteModalRow, setDeleteModalRow] = useState(null);
  const [deleting, setDeleting] = useState(false);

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
        next.modification = "";
        next.modScenario = "";
        next.modScenarioValue = "";
        next.mctNo = "";
        next.vehNomenclature = "";
        next.baseAuthorisation = "";
        next.incDecType = "";
        next.incDecAmount = "";
        next.remarks = "";
      } else if (field === "misoWePeNo" && !value) {
        next.wePeTitle = "";
        next.modification = "";
        next.modScenario = "";
        next.modScenarioValue = "";
        next.mctNo = "";
        next.vehNomenclature = "";
        next.baseAuthorisation = "";
        next.incDecType = "";
        next.incDecAmount = "";
        next.remarks = "";
      } else if (field === "modification" && !value) {
        next.modScenario = "";
        next.modScenarioValue = "";
        next.mctNo = "";
        next.vehNomenclature = "";
        next.baseAuthorisation = "";
        next.incDecType = "";
        next.incDecAmount = "";
        next.remarks = "";
      } else if (field === "modScenario" && prev.modScenario !== value) {
        next.modScenarioValue = "";
        next.mctNo = "";
        next.vehNomenclature = "";
        next.baseAuthorisation = "";
        next.incDecType = "";
        next.incDecAmount = "";
        next.remarks = "";
      } else if (field === "modScenarioValue" && !value && prev.modScenario !== "OTH" && prev.modScenario !== "OTHER") {
        next.mctNo = "";
        next.vehNomenclature = "";
        next.baseAuthorisation = "";
        next.incDecType = "";
        next.incDecAmount = "";
        next.remarks = "";
      } else if ((field === "mctNo" || field === "vehNomenclature") && !value) {
        next.mctNo = "";
        next.vehNomenclature = "";
        next.baseAuthorisation = "";
        next.incDecType = "";
        next.incDecAmount = "";
        next.remarks = "";
      } else if (field === "incDecType" && prev.incDecType !== value) {
        next.incDecAmount = "";
        next.remarks = "";
      } else if (field === "incDecAmount" && !value) {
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

  const resetFormToCreate = () => {
    setFormData(initialFormState);
  };

  const handleClear = () => {
    setIsFormSaved(false);
    resetFormToCreate();
    setAuthoriseResults([]);
    setAuthoriseSearched(false);
    setAuthoriseSearchTrigger("");
    setToastVisible(false);
  };

  const handleSearchClear = () => {
    setSearchData(initialSearchState);
    setSearchAppliedStatus(initialSearchState.status);
    setSearchResults([]);
    setSearchSearched(false);
    setToastVisible(false);
  };

  // Clear forms and search results when navigating between tabs
  useEffect(() => {
    setIsFormSaved(false);
    resetFormToCreate();
    setAuthoriseResults([]);
    setAuthoriseSearched(false);
    setAuthoriseSearchTrigger("");
    setSearchData(initialSearchState);
    setSearchAppliedStatus(initialSearchState.status);
    setSearchResults([]);
    setSearchSearched(false);
    setToastVisible(false);
  }, [activeTab]);

  // Base Authorisation is never typed - it's fetched from Standard
  // Authorisation as soon as both MISO WE/PE No and a vehicle (MCT No /
  // Veh Nomenclature) are selected. Debounced slightly since selecting one
  // triggers autofill of the other, which would otherwise fire this twice.
  useEffect(() => {
    const timer = setTimeout(async () => {
      if (!formData.misoWePeNo || !formData.vehNomenclature) {
        setFormData((prev) => (prev.baseAuthorisation ? { ...prev, baseAuthorisation: "" } : prev));
        return;
      }
      try {
        const result = await getBaseAuthorisation(formData.misoWePeNo, formData.vehNomenclature, formData.mctNo);
        setFormData((prev) => ({ ...prev, baseAuthorisation: result.authorisation ?? "" }));
      } catch (error) {
        console.error("Failed to fetch base authorisation:", error);
      }
    }, 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formData.misoWePeNo, formData.vehNomenclature, formData.mctNo]);

  // Others (OTH / OTHER) has no dynamic Loc/Fmn/Unit field anymore, so it's never
  // required in that case.
  const getRequiredFields = () => {
    const fields = ["typeOfDoc", "misoWePeNo", "mctNo", "modification", "modScenario", "modScenarioValue", "incDecType", "incDecAmount"];
    return formData.modScenario === "OTH" || formData.modScenario === "OTHER" ? fields.filter((f) => f !== "modScenarioValue") : fields;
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

    if (formData.modScenario !== "OTH" && formData.modScenario !== "OTHER") {
      const validValues = (scenarioFieldOptions[formData.modScenario] || []).map((o) => o.value);
      const isValidScenarioValue = validValues.some(
        (v) => v.trim().toUpperCase() === (formData.modScenarioValue || "").trim().toUpperCase()
      );
      if (!isValidScenarioValue) {
        showToast(
          `'${formData.modScenarioValue}' is not a valid ${scenarioLabelByCode[formData.modScenario]} option. Please select one from the list.`
        );
        return;
      }
    }

    const targetMct = (formData.mctNo || "").trim().toUpperCase();
    const targetMiso = (formData.misoWePeNo || "").trim().toUpperCase();
    const targetMod = (formData.modification || "").trim().toUpperCase();
    const targetScenario = (formData.modScenario || "").trim().toUpperCase();
    const targetValue = (formData.modScenarioValue || "").trim().toUpperCase();

    const isDuplicateLocal = authoriseResults.some((row) => {
      const rowMiso = (row.miso_we_pe_no || "").trim().toUpperCase();
      const rowMct = (row.mct_no || row.mctNo || row.mct_id || "").trim().toUpperCase();
      const rowMod = (row.modification || "").trim().toUpperCase();
      const rowScenario = (row.mod_scenario || "").trim().toUpperCase();
      const rowValue = (row.mod_scenario_value || "").trim().toUpperCase();

      const sameScenario = rowScenario === targetScenario ||
        (rowScenario === "LOC" && targetScenario === "LOCATION") || (rowScenario === "LOCATION" && targetScenario === "LOC") ||
        (rowScenario === "CMD" && targetScenario === "FORMATION") || (rowScenario === "FORMATION" && targetScenario === "CMD") ||
        (rowScenario === "OTH" && targetScenario === "OTHER") || (rowScenario === "OTHER" && targetScenario === "OTH");

      return rowMiso === targetMiso && rowMct === targetMct && rowMod === targetMod && sameScenario && rowValue === targetValue;
    });
    if (isDuplicateLocal) {
      showToast(`A Modification record for MCT No '${formData.mctNo}' with this scenario & value already exists under MISO WE/PE '${formData.misoWePeNo}'`);
      return;
    }

    setSaving(true);
    setSaving(true);
    try {
      const result = await saveTransportModification(formData);
      const savedId = result.id;

      let savedRecord = {
        id: savedId,
        type_of_doc: formData.typeOfDoc,
        miso_we_pe_no: formData.misoWePeNo,
        we_pe_title: formData.wePeTitle,
        modification: formData.modification,
        mod_scenario: formData.modScenario,
        mod_scenario_value: formData.modScenarioValue,
        mod_auth_operation_type: formData.incDecType === "Increase" ? "INC" : "DEC",
        mod_auth_amount: formData.incDecAmount,
        remarks: formData.remarks,
        status: "Pending",
      };
      try {
        savedRecord = await getTransportModificationById(savedId);
      } catch (fetchError) {
        console.error("Failed to refresh saved record, showing submitted values instead:", fetchError);
      }

      setAuthoriseResults((prev) => [savedRecord, ...prev.filter((r) => r.id !== savedRecord.id)]);
      setAuthoriseSearched(true);
      setAuthoriseSearchTrigger("save");
      setSearchResults((prev) => [savedRecord, ...prev.filter((r) => r.id !== savedRecord.id)]);

      showToast("Data saved successfully");
      setIsFormSaved(true);
      setFormData((prev) => ({
        typeOfDoc: prev.typeOfDoc,
        misoWePeNo: prev.misoWePeNo,
        wePeTitle: prev.wePeTitle,
        mctNo: "",
        vehNomenclature: "",
        modification: "",
        modScenario: "",
        modScenarioValue: "",
        incDecType: "",
        baseAuthorisation: "",
        incDecAmount: "",
        remarks: "",
      }));
    } catch (error) {
      console.error("Save failed:", error);
      const backendMessage = error.response?.data?.detail;
      showToast(backendMessage || "Failed to save. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  // Sequence-guarded search, identical pattern to Capture WE/PE Title,
  // Standard Authorisation, and Inc/Dec Notes - a slower-resolving older
  // request can never overwrite a newer one's results.
  const searchRequestSeq = useRef({ authorise: 0, search: 0 });

  const runSearch = async (filters, setResultsFn, setSearchedFn, seqKey) => {
    const mySeq = ++searchRequestSeq.current[seqKey];
    try {
      const results = await searchTransportModification(filters);
      if (searchRequestSeq.current[seqKey] !== mySeq) return;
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
        modification: formData.modification,
        status: null,
      },
      (results) => {
        const filtered = (results || []).filter((r) => {
          const st = normalizeStatus(r.status);
          return st === "pending" || st === "approved";
        });
        setAuthoriseResults(filtered);
        setAuthoriseSearchTrigger("search");
      },
      setAuthoriseSearched,
      "authorise"
    );
  };

  const handleSearchSubmit = () => {
    setSearchAppliedStatus(searchData.status);
    runSearch(searchData, setSearchResults, setSearchSearched, "search");
  };

  // Same rule as Capture WE/PE Title's Search tab: once searched once, any
  // further field change re-runs the search automatically - except
  // Status, which always requires clicking Search again manually.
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
    searchData.modification,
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
      await approveTransportModification(row.id);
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
    await rejectTransportModification(id, payload);
    showToast("Record rejected successfully");
    const updatedFields = { status: "Rejected", reject_type: payload.reject_type, reject_reason: payload.reject_reason };
    applyStatusChangeToSearchResults(id, updatedFields);
    setAuthoriseResults((prev) => {
      const existing = prev.find((r) => r.id === id);
      if (!existing) return prev;
      const updatedRecord = { ...existing, ...updatedFields };
      return [updatedRecord, ...prev.filter((r) => r.id !== id)];
    });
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
      await deleteTransportModification(row.id);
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

  // Same print pattern as Capture WE/PE Title's/Inc-Dec Notes' Search
  // tabs - opens a clean, styled print view of exactly what's currently in
  // the results grid, using the same dynamic column set (searchTabColumns)
  // so the printout always matches whatever the current Status filter is
  // showing.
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
          <title>Search Authorisation of Transport Under Modification</title>
          <style>
            body { font-family: Arial, sans-serif; padding: 20px; }
            h1 { font-size: 18px; color: #14568c; text-align: center; margin-bottom: 16px; }
            table { width: 100%; border-collapse: collapse; }
            th, td { border: 1px solid #cbd5e1; padding: 6px 8px; font-size: 11px; text-align: left; }
            th { background-color: #f1f5f9; text-transform: uppercase; }
          </style>
        </head>
        <body>
          <h1>Search Authorisation of Transport Under Modification</h1>
          <table>
            <thead><tr>${headerHtml}</tr></thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </body>
      </html>
    `);
  };



  const getTransportModFieldOrder = () => {
    const order = ["typeOfDoc", "misoWePeNo", "modification", "modScenario"];
    if (formData.modScenario && formData.modScenario !== "OTH" && formData.modScenario !== "OTHER") {
      order.push("modScenarioValue");
    }
    order.push(
      ["mctNo", "vehNomenclature"],
      "incDecType",
      "incDecAmount",
      "remarks"
    );
    return order;
  };

  const isUnlocked = (fieldKey) => {
    return isFieldUnlocked(fieldKey, formData, getTransportModFieldOrder());
  };

  const isFieldDisabled = (fieldKey) => {
    if (isFormSaved && (fieldKey === "typeOfDoc" || fieldKey === "misoWePeNo" || fieldKey === "wePeTitle")) {
      return true;
    }
    return !isUnlocked(fieldKey);
  };

  const handleEditAuthoriseRow = (row) => {
    setEditModalRow(row);
  };

  const isCaptureSearchEnabled = hasAnyValue(formData);
  const isSearchTabSearchEnabled = hasAnyValue(searchData);

  // Reads the committed status, not the live dropdown value, so the
  // column set only changes once Search is clicked.
  const searchTabColumns =
    searchAppliedStatus === "Rejected" || searchAppliedStatus === "All"
      ? SEARCH_TAB_COLUMNS_WITH_LETTER
      : SEARCH_TAB_BASE_COLUMNS;

  // Authorise tab's own grid: driven purely by each row's own status -
  // Approved shows a badge only (no View action - this module has no
  // View-record feature); Pending/Rejected both get Edit + Reject + Delete.
  const makeRenderRowActions = ({ onEdit, onReject, onDelete }) => (row) => {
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

  // Search tab's grid: driven by which Status the Search filter was last
  // actually searched with (searchAppliedStatus):
  //   Pending  -> Approve + Reject + Delete + Update
  //   Approved -> Reject only
  //   Rejected -> Approve + Delete + Update
  //   All      -> no action buttons at all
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

    // "All" (or any other/unexpected filter value) - no action buttons.
    return <div className="action-icons" />;
  };

  return (
    <div className="capture-title-page">
      <Toast message={toastMessage} visible={toastVisible} />

      {editModalRow && (
        <EditTransportModificationModal
          row={editModalRow}
          vehicleOptions={vehicleOptions}
          searchResults={searchResults}
          onClose={() => setEditModalRow(null)}
          onUpdated={(updatedRecord) => {
            setAuthoriseResults((prev) =>
              prev.map((r) => (r.id === updatedRecord.id ? updatedRecord : r))
            );
            setSearchResults((prev) =>
              prev.map((r) => (r.id === updatedRecord.id ? updatedRecord : r))
            );
          }}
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
              <h2 className="page-title">AUTHORIZATION OF TRANSPORT UNDER MODIFICATION</h2>
            </>
          ) : (
            <>
              <h2 className="page-title">SEARCH AUTHORIZATION OF TRANSPORT UNDER MODIFICATION</h2>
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
            <TransportModificationFormFields
              formData={formData}
              onFieldChange={handleChange}
              isFieldDisabled={isFieldDisabled}
              vehicleOptions={vehicleOptions}
            />

            <div className="form-actions">
              <button className="btn btn-outline" onClick={handleClear}>Clear</button>
              <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
                {saving ? "Saving..." : "Save"}
              </button>
              <button
                className="btn btn-outline"
                disabled={!isCaptureSearchEnabled}
                onClick={handleAuthoriseSearch}
              >Search</button>
            </div>
          </div>

          <SearchResultsTable
            results={authoriseResults}
            columns={AUTHORISE_TAB_COLUMNS}
            renderActions={makeRenderRowActions({
              onEdit: handleEditAuthoriseRow,
              onReject: handleOpenRejectModal,
              onDelete: handleOpenDeleteModal,
            })}
            searched={authoriseSearched}
            hideQuickSearch={authoriseSearchTrigger === "save"}
          />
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
                <label>Modification
                  {!searchData.typeOfDoc && <Lock size={12} className="lock-icon" />}
                </label>
                <AutocompleteField
                  placeholder="Search A-Z"
                  disabled={!searchData.typeOfDoc}
                  value={searchData.modification}
                  onChange={(text) => handleSearchChange("modification", lettersOnlyUppercase(text))}
                  options={modificationOptions}
                  optionLabelKey="value"
                  onSelect={(opt) => handleSearchChange("modification", opt.value)}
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
          module="transportModification"
          record={approveModalRecord}
          saving={approving}
          onConfirm={handleConfirmApprove}
          onClose={handleCloseApproveModal}
        />
      )}
    </div>
  );
}

export default TransportModification;
