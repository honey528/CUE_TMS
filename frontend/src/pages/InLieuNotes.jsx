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
  saveInLieu,
  getInLieuById,
  updateInLieu,
  searchStandardVehicles,
  searchInLieuVehicles,
  getBaseAuthorisation,
  searchInLieu,
  approveInLieu,
  rejectInLieu,
  deleteInLieu,
  mapRecordToFormData,
} from "../services/inlieuService";
import { printHtml } from "../utils/printHtml";
import { validateUpdateData } from "../utils/editValidation";
import { isFieldUnlocked } from "../utils/sequentialForm";
import "./CaptureTitle.css";

const initialFormState = {
  typeOfDoc: "",
  misoWePeNo: "",
  wePeTitle: "",
  stdMctId: "",
  stdMctNo: "",
  stdVehNomenclature: "",
  baseAuthorisation: "",
  inLieuMctId: "",
  inLieuMctNo: "",
  inLieuVehNomenclature: "",
  inLieuAuthValue: "",
  condition: "",
  remarks: "",
};

const initialSearchState = {
  typeOfDoc: "",
  misoWePeNo: "",
  wePeTitle: "",
  stdMctNo: "",
  stdVehNomenclature: "",
  inLieuMctNo: "",
  inLieuVehNomenclature: "",
  status: "",
};

const fieldLabels = {
  typeOfDoc: "Type of Document",
  misoWePeNo: "MISO WE/PE No",
  wePeTitle: "WE/PE Title",
  stdMctNo: "Standard MCT No",
  stdVehNomenclature: "Standard Vehicle Nomenclature",
  inLieuMctNo: "In-Lieu MCT No",
  inLieuVehNomenclature: "In-Lieu Vehicle Nomenclature",
  inLieuAuthValue: "In Lieu Authorization",
  condition: "Condition",
  remarks: "Remarks",
};

const AUTHORISE_TAB_COLUMNS = [
  ["Ser No", (row, index) => index + 1],
  ["MISO WE/PE No", (row) => row.miso_we_pe_no || "NA"],
  ["MCT No", (row) => row.std_mct_no || "NA"],
  ["Veh Nomenclature", (row) => row.std_veh_nomenclature || "NA"],
  ["Authorization", (row) => row.base_authorisation != null ? row.base_authorisation : 0],
  ["Std MCT Total", (row) => row.base_authorisation != null ? row.base_authorisation : 0],
  ["In Lieu MCT", (row) => row.inlieu_mct_no || "NA"],
  ["Std Nomenclature", (row) => row.inlieu_veh_nomenclature || "NA"],
  ["Actual In Lieu Authorization", (row) => row.inlieu_auth_value ?? "NA"],
  ["Status", (row) => row.status || "Pending"],
  ["Remarks", (row) => row.remarks || "NA"],
];

const SEARCH_TAB_BASE_COLUMNS = [
  ["Ser No", (row, index) => index + 1],
  ["MISO WE/PE No", (row) => row.miso_we_pe_no || "NA"],
  ["MCT No", (row) => row.std_mct_no || "NA"],
  ["Veh Nomenclature", (row) => row.std_veh_nomenclature || "NA"],
  ["Authorization", (row) => row.base_authorisation != null ? row.base_authorisation : 0],
  ["Std MCT Total", (row) => row.base_authorisation != null ? row.base_authorisation : 0],
  ["In Lieu MCT", (row) => row.inlieu_mct_no || "NA"],
  ["Std Nomenclature", (row) => row.inlieu_veh_nomenclature || "NA"],
  ["Actual In Lieu Authorization", (row) => row.inlieu_auth_value ?? "NA"],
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
// popup, mirroring every sibling module's FormFields pattern.
function InLieuFormFields({ formData, onFieldChange, isFieldDisabled }) {
  return (
    <div className="form-grid">

      <div className="form-field full-width">
        <label>Type of Document <span className="required">*</span></label>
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

      <div className="form-field full-width">
        <p className="field-hint" style={{ marginTop: 0 }}>Standard Vehicle (Currently Authorized)</p>
      </div>

      <div className="form-field">
        <label>
          Standard MCT No <span className="required">*</span>
          {isFieldDisabled("stdMctNo") && <Lock size={12} className="lock-icon" />}
        </label>
        <AsyncAutocompleteField
          placeholder="Search"
          disabled={isFieldDisabled("stdMctNo")}
          value={formData.stdMctNo}
          onChange={(text) => onFieldChange("stdMctNo", text)}
          fetchOptions={(text) => searchStandardVehicles(formData.misoWePeNo, text)}
          optionLabelKey="mct_no"
          onSelect={(opt) => {
            onFieldChange("stdMctNo", opt.mct_no);
            onFieldChange("stdMctId", opt.std_mct_id || opt.mct_no);
            onFieldChange("stdVehNomenclature", opt.veh_nomenclature);
            onFieldChange("baseAuthorisation", opt.base_authorisation ?? "");
          }}
          showAllOnFocus
        />
      </div>

      <div className="form-field">
        <label>Standard Vehicle Nomenclature
          {isFieldDisabled("stdVehNomenclature") && <Lock size={12} className="lock-icon" />}
        </label>
        <AsyncAutocompleteField
          placeholder="Search"
          disabled={isFieldDisabled("stdVehNomenclature")}
          value={formData.stdVehNomenclature}
          onChange={(text) => onFieldChange("stdVehNomenclature", text)}
          fetchOptions={(text) => searchStandardVehicles(formData.misoWePeNo, text)}
          optionLabelKey="veh_nomenclature"
          onSelect={(opt) => {
            onFieldChange("stdVehNomenclature", opt.veh_nomenclature);
            onFieldChange("stdMctNo", opt.mct_no);
            onFieldChange("stdMctId", opt.std_mct_id || opt.mct_no);
            onFieldChange("baseAuthorisation", opt.base_authorisation ?? "");
          }}
          showAllOnFocus
        />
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
        <label>
          In Lieu Authorization <span className="required">*</span>
          {isFieldDisabled("inLieuAuthValue") && <Lock size={12} className="lock-icon" />}
        </label>
        <input
          type="text"
          inputMode="numeric"
          placeholder="0"
          disabled={isFieldDisabled("inLieuAuthValue")}
          value={formData.inLieuAuthValue}
          onChange={(e) => onFieldChange("inLieuAuthValue", digitsOnly(e.target.value))}
        />
      </div>

      <div className="form-field full-width">
        <p className="field-hint" style={{ marginTop: 0 }}>In-Lieu Vehicle (Replacement)</p>
      </div>

      <div className="form-field">
        <label>
          In-Lieu MCT No <span className="required">*</span>
          {isFieldDisabled("inLieuMctNo") && <Lock size={12} className="lock-icon" />}
        </label>
        <AsyncAutocompleteField
          placeholder="Search"
          disabled={isFieldDisabled("inLieuMctNo")}
          value={formData.inLieuMctNo}
          onChange={(text) => onFieldChange("inLieuMctNo", text)}
          fetchOptions={searchInLieuVehicles}
          optionLabelKey="mct_no"
          onSelect={(opt) => {
            onFieldChange("inLieuMctNo", opt.mct_no);
            onFieldChange("inLieuMctId", opt.inlieu_mct_id || opt.mct_no);
            onFieldChange("inLieuVehNomenclature", opt.veh_nomenclature);
          }}
          showAllOnFocus
        />
      </div>

      <div className="form-field">
        <label>In-Lieu Vehicle Nomenclature
          {isFieldDisabled("inLieuVehNomenclature") && <Lock size={12} className="lock-icon" />}
        </label>
        <AsyncAutocompleteField
          placeholder="Search"
          disabled={isFieldDisabled("inLieuVehNomenclature")}
          value={formData.inLieuVehNomenclature}
          onChange={(text) => onFieldChange("inLieuVehNomenclature", text)}
          fetchOptions={searchInLieuVehicles}
          optionLabelKey="veh_nomenclature"
          onSelect={(opt) => {
            onFieldChange("inLieuVehNomenclature", opt.veh_nomenclature);
            onFieldChange("inLieuMctNo", opt.mct_no);
            onFieldChange("inLieuMctId", opt.inlieu_mct_id || opt.mct_no);
          }}
          showAllOnFocus
        />
      </div>

      <div className="form-field">
        <label>Condition <span className="required">*</span>
          {isFieldDisabled("condition") && <Lock size={12} className="lock-icon" />}
        </label>
        <textarea
          placeholder="Enter condition"
          rows={2}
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

// Edit popup - fetches the full record on mount to ensure we have all fields.
function EditInLieuModal({ row, onClose, onUpdated, showToast }) {
  const [initialData, setInitialData] = useState(() => mapRecordToFormData(row));
  const [formData, setFormData] = useState({
    ...mapRecordToFormData(row),
  });
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const recordId = row.id;

  useEffect(() => {
    let isMounted = true;
    async function loadFullRecord() {
      try {
        const fullRecord = await getInLieuById(recordId);
        if (isMounted) {
          const mapped = mapRecordToFormData(fullRecord);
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
  }, [recordId]);

  const handleFieldChange = (field, value) => {
    setFormData((prev) => {
      const next = { ...prev, [field]: value };
      if (field === "stdMctNo" && !value) {
        next.stdVehNomenclature = "";
      }
      if (field === "stdVehNomenclature" && !value) {
        next.stdMctNo = "";
      }
      if (field === "inLieuMctNo" && !value) {
        next.inLieuVehNomenclature = "";
      }
      if (field === "inLieuVehNomenclature" && !value) {
        next.inLieuMctNo = "";
      }
      return next;
    });
  };

  // Base Authorisation auto-fetch, same debounced pattern as the main form.
  useEffect(() => {
    const timer = setTimeout(async () => {
      if (!formData.misoWePeNo || (!formData.stdVehNomenclature && !formData.stdMctNo)) {
        return;
      }
      try {
        const result = await getBaseAuthorisation(
          formData.misoWePeNo,
          formData.stdVehNomenclature,
          formData.stdMctNo || formData.stdMctId
        );
        if (result && result.authorisation != null) {
          setFormData((prev) => ({ ...prev, baseAuthorisation: result.authorisation }));
          setInitialData((prev) => (prev ? { ...prev, baseAuthorisation: result.authorisation } : prev));
        }
      } catch (error) {
        console.error("Failed to fetch base authorisation:", error);
      }
    }, 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formData.misoWePeNo, formData.stdVehNomenclature, formData.stdMctNo, formData.stdMctId]);

  const isFieldDisabled = (fieldKey) => {
    return fieldKey === "typeOfDoc" || fieldKey === "misoWePeNo" || fieldKey === "wePeTitle";
  };

  const getRequiredFields = () => [
    "typeOfDoc",
    "misoWePeNo",
    "stdMctNo",
    "inLieuMctNo",
    "inLieuAuthValue",
    "condition",
  ];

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

    const stdMctMatches = await searchStandardVehicles(formData.misoWePeNo, formData.stdMctNo);
    const isValidStdMct = stdMctMatches.some(
      (v) => (v.mct_no || "").trim().toUpperCase() === formData.stdMctNo.trim().toUpperCase()
    );
    if (!isValidStdMct) {
      showToast(`'${formData.stdMctNo}' is not a valid Standard MCT No. Please select one from the list.`);
      return;
    }

    if (formData.stdVehNomenclature) {
      const stdVehMatches = await searchStandardVehicles(formData.misoWePeNo, formData.stdVehNomenclature);
      const isValidStdVeh = stdVehMatches.some(
        (v) => (v.veh_nomenclature || "").trim().toUpperCase() === formData.stdVehNomenclature.trim().toUpperCase()
      );
      if (!isValidStdVeh) {
        showToast(`'${formData.stdVehNomenclature}' is not a valid Standard Vehicle Nomenclature. Please select one from the list.`);
        return;
      }
    }

    const inLieuMatches = await searchInLieuVehicles(formData.inLieuMctNo);
    const isValidInLieuMct = inLieuMatches.some(
      (v) => (v.mct_no || "").trim().toUpperCase() === formData.inLieuMctNo.trim().toUpperCase()
    );
    if (!isValidInLieuMct) {
      showToast(`'${formData.inLieuMctNo}' is not a valid In-Lieu MCT No. Please select one from the list.`);
      return;
    }

    if (formData.inLieuVehNomenclature) {
      const inLieuVehMatches = await searchInLieuVehicles(formData.inLieuVehNomenclature);
      const isValidInLieuVeh = inLieuVehMatches.some(
        (v) => (v.veh_nomenclature || "").trim().toUpperCase() === formData.inLieuVehNomenclature.trim().toUpperCase()
      );
      if (!isValidInLieuVeh) {
        showToast(`'${formData.inLieuVehNomenclature}' is not a valid In-Lieu Vehicle Nomenclature. Please select one from the list.`);
        return;
      }
    }

    setSaving(true);
    try {
      await updateInLieu(recordId, formData);

      let updatedRecord = {
        id: recordId,
        type_of_doc: formData.typeOfDoc,
        miso_we_pe_no: formData.misoWePeNo,
        we_pe_title: formData.wePeTitle,
        std_veh_nomenclature: formData.stdVehNomenclature,
        inlieu_veh_nomenclature: formData.inLieuVehNomenclature,
        inlieu_auth_value: formData.inLieuAuthValue,
        condition: formData.condition,
        remarks: formData.remarks,
        status: "Pending",
      };
      try {
        updatedRecord = await getInLieuById(recordId);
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
        <h2 className="page-title">EDIT IN-LIEU AUTHORISATION</h2>
        <p className="page-subtitle">{`EDITING RECORD #${recordId}`}</p>

        {loading ? (
          <div style={{ padding: "40px", textAlign: "center", color: "var(--ink-faint)" }}>
            Loading record details...
          </div>
        ) : (
          <>
            <div className="section-heading">Edit In-Lieu Authorisation</div>
            <InLieuFormFields
              formData={formData}
              onFieldChange={handleFieldChange}
              isFieldDisabled={isFieldDisabled}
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
// grid and the Search tab's grid. Mirrors the other 3 modules'
// RejectRemarksModal exactly (Error/Amendment checkboxes, Letter No
// required only for Amendment), since cue_tms_inlieu has the same
// reject_letter_no column.


function InLieuNotes() {
  // Tab is driven by the URL (/in-lieu-notes/:tab) instead of plain local
  // state - see captureTitle.jsx for the full rationale.
  const IN_LIEU_TABS = ["authorise", "search"];
  const { tab } = useParams();
  const navigate = useNavigate();
  const activeTab = IN_LIEU_TABS.includes(tab) ? tab : "authorise";
  const setActiveTab = (nextTab) => navigate(`/in-lieu-notes/${nextTab}`);

  useEffect(() => {
    if (tab !== activeTab) {
      navigate(`/in-lieu-notes/${activeTab}`, { replace: true });
    }
  }, [tab, activeTab, navigate]);

  useEffect(() => {
    setFormData(initialFormState);
    setSearchData(initialSearchState);
    setSearchAppliedStatus(initialSearchState.status);
    setSearchResults([]);
    setAuthoriseResults([]);
    setAuthoriseSearched(false);
    setSearchSearched(false);
    setAuthoriseHideQuickSearch(false);
    setToastVisible(false);
  }, [activeTab]);
  const [formData, setFormData] = useState(initialFormState);
  const [searchData, setSearchData] = useState(initialSearchState);
  // Committed Status filter value - only updated when a Search tab search
  // actually runs, never by the dropdown alone - same fix as the other 3
  // modules' Search tab.
  const [searchAppliedStatus, setSearchAppliedStatus] = useState(initialSearchState.status);
  const [searchResults, setSearchResults] = useState([]);
  const [authoriseResults, setAuthoriseResults] = useState([]);
  const [authoriseSearched, setAuthoriseSearched] = useState(false);
  const [authoriseHideQuickSearch, setAuthoriseHideQuickSearch] = useState(false);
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
        next.stdMctNo = "";
        next.stdMctId = "";
        next.stdVehNomenclature = "";
        next.baseAuthorisation = "";
        next.inLieuAuthValue = "";
        next.inLieuMctNo = "";
        next.inLieuMctId = "";
        next.inLieuVehNomenclature = "";
        next.condition = "";
        next.remarks = "";
      } else if (field === "misoWePeNo" && !value) {
        next.wePeTitle = "";
        next.stdMctNo = "";
        next.stdMctId = "";
        next.stdVehNomenclature = "";
        next.baseAuthorisation = "";
        next.inLieuAuthValue = "";
        next.inLieuMctNo = "";
        next.inLieuMctId = "";
        next.inLieuVehNomenclature = "";
        next.condition = "";
        next.remarks = "";
      } else if ((field === "stdMctNo" || field === "stdVehNomenclature") && !value) {
        next.stdMctNo = "";
        next.stdMctId = "";
        next.stdVehNomenclature = "";
        next.baseAuthorisation = "";
        next.inLieuAuthValue = "";
        next.inLieuMctNo = "";
        next.inLieuMctId = "";
        next.inLieuVehNomenclature = "";
        next.condition = "";
        next.remarks = "";
      } else if (field === "inLieuAuthValue" && !value) {
        next.inLieuMctNo = "";
        next.inLieuMctId = "";
        next.inLieuVehNomenclature = "";
        next.condition = "";
        next.remarks = "";
      } else if ((field === "inLieuMctNo" || field === "inLieuVehNomenclature") && !value) {
        next.inLieuMctNo = "";
        next.inLieuMctId = "";
        next.inLieuVehNomenclature = "";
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
      if (field === "stdMctNo" && !value) {
        next.stdVehNomenclature = "";
      }
      if (field === "stdVehNomenclature" && !value) {
        next.stdMctNo = "";
      }
      if (field === "inLieuMctNo" && !value) {
        next.inLieuVehNomenclature = "";
      }
      if (field === "inLieuVehNomenclature" && !value) {
        next.inLieuMctNo = "";
      }
      return next;
    });
  };

  const resetFormToCreate = () => {
    setFormData(initialFormState);
  };

  const handleClear = () => {
    resetFormToCreate();
    setAuthoriseResults([]);
    setAuthoriseSearched(false);
    setAuthoriseHideQuickSearch(false);
    setToastVisible(false);
  };

  const handleSearchClear = () => {
    setSearchData(initialSearchState);
    setSearchAppliedStatus(initialSearchState.status);
    setSearchResults([]);
    setSearchSearched(false);
    setToastVisible(false);
  };

  // Base Authorisation is never typed - it's fetched from Standard
  // Authorisation as soon as both MISO WE/PE No and a Standard Vehicle
  // are selected. Debounced slightly since selecting one triggers
  // autofill of the other, which would otherwise fire this twice.
  useEffect(() => {
    const timer = setTimeout(async () => {
      if (!formData.misoWePeNo || (!formData.stdVehNomenclature && !formData.stdMctNo)) {
        return;
      }
      try {
        const result = await getBaseAuthorisation(
          formData.misoWePeNo,
          formData.stdVehNomenclature,
          formData.stdMctNo || formData.stdMctId
        );
        if (result && result.authorisation != null) {
          setFormData((prev) => ({ ...prev, baseAuthorisation: result.authorisation }));
        }
      } catch (error) {
        console.error("Failed to fetch base authorisation:", error);
      }
    }, 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formData.misoWePeNo, formData.stdVehNomenclature, formData.stdMctNo, formData.stdMctId]);

  const getRequiredFields = () => [
    "typeOfDoc",
    "misoWePeNo",
    "stdMctNo",
    "inLieuMctNo",
    "inLieuAuthValue",
    "condition",
  ];

  const handleSave = async () => {
    const missingFields = getRequiredFields().filter((field) => !formData[field]);
    if (missingFields.length > 0) {
      const missingLabels = missingFields.map((field) => fieldLabels[field] || field).join(", ");
      showToast(`Please fill all required fields before saving: ${missingLabels}`);
      return;
    }

    const stdMctMatches = await searchStandardVehicles(formData.misoWePeNo, formData.stdMctNo);
    const isValidStdMct = stdMctMatches.some(
      (v) => (v.mct_no || "").trim().toUpperCase() === formData.stdMctNo.trim().toUpperCase()
    );
    if (!isValidStdMct) {
      showToast(`'${formData.stdMctNo}' is not a valid Standard MCT No. Please select one from the list.`);
      return;
    }

    if (formData.stdVehNomenclature) {
      const stdVehMatches = await searchStandardVehicles(formData.misoWePeNo, formData.stdVehNomenclature);
      const isValidStdVeh = stdVehMatches.some(
        (v) => (v.veh_nomenclature || "").trim().toUpperCase() === formData.stdVehNomenclature.trim().toUpperCase()
      );
      if (!isValidStdVeh) {
        showToast(`'${formData.stdVehNomenclature}' is not a valid Standard Vehicle Nomenclature. Please select one from the list.`);
        return;
      }
    }

    const inLieuMatches = await searchInLieuVehicles(formData.inLieuMctNo);
    const isValidInLieuMct = inLieuMatches.some(
      (v) => (v.mct_no || "").trim().toUpperCase() === formData.inLieuMctNo.trim().toUpperCase()
    );
    if (!isValidInLieuMct) {
      showToast(`'${formData.inLieuMctNo}' is not a valid In-Lieu MCT No. Please select one from the list.`);
      return;
    }

    if (formData.inLieuVehNomenclature) {
      const inLieuVehMatches = await searchInLieuVehicles(formData.inLieuVehNomenclature);
      const isValidInLieuVeh = inLieuVehMatches.some(
        (v) => (v.veh_nomenclature || "").trim().toUpperCase() === formData.inLieuVehNomenclature.trim().toUpperCase()
      );
      if (!isValidInLieuVeh) {
        showToast(`'${formData.inLieuVehNomenclature}' is not a valid In-Lieu Vehicle Nomenclature. Please select one from the list.`);
        return;
      }
    }

    const targetMiso = (formData.misoWePeNo || "").trim().toUpperCase();
    const targetStdMct = (formData.stdMctId || formData.stdMctNo || formData.stdVehNomenclature || "").trim().toUpperCase();
    const targetInLieuMct = (formData.inLieuMctId || formData.inLieuMctNo || formData.inLieuVehNomenclature || "").trim().toUpperCase();
    const targetAuthVal = parseInt(formData.inLieuAuthValue || 0, 10);

    const isDuplicateLocal = authoriseResults.some((row) => {
      const rowMiso = (row.miso_we_pe_no || "").trim().toUpperCase();
      const rowStdMct = (row.std_mct_id || row.std_mct_no || row.std_veh_nomenclature || "").trim().toUpperCase();
      const rowInLieuMct = (row.inlieu_mct_id || row.inlieu_mct_no || row.inlieu_veh_nomenclature || "").trim().toUpperCase();
      const rowAuthVal = parseInt(row.inlieu_auth_value || 0, 10);

      return rowMiso === targetMiso && rowStdMct === targetStdMct && rowInLieuMct === targetInLieuMct && rowAuthVal === targetAuthVal;
    });

    if (isDuplicateLocal) {
      showToast(`An In-Lieu record with this Standard MCT, In-Lieu MCT, and Authorization already exists under MISO WE/PE '${formData.misoWePeNo}'`);
      return;
    }

    setSaving(true);
    try {
      const result = await saveInLieu(formData);
      const savedId = result.id;

      let savedRecord = {
        id: savedId,
        type_of_doc: formData.typeOfDoc,
        miso_we_pe_no: formData.misoWePeNo,
        we_pe_title: formData.wePeTitle,
        std_veh_nomenclature: formData.stdVehNomenclature,
        inlieu_veh_nomenclature: formData.inLieuVehNomenclature,
        inlieu_auth_value: formData.inLieuAuthValue,
        condition: formData.condition,
        remarks: formData.remarks,
        status: "Pending",
      };
      try {
        savedRecord = await getInLieuById(savedId);
      } catch (fetchError) {
        console.error("Failed to refresh saved record, showing submitted values instead:", fetchError);
      }

      setAuthoriseResults((prev) => [savedRecord, ...prev.filter((r) => r.id !== savedRecord.id)]);
      setAuthoriseSearched(true);
      setAuthoriseHideQuickSearch(true);
      setSearchResults((prev) => [savedRecord, ...prev.filter((r) => r.id !== savedRecord.id)]);

      showToast("Data saved successfully");
      resetFormToCreate();
    } catch (error) {
      console.error("Save failed:", error);
      const backendMessage = error.response?.data?.detail;
      showToast(backendMessage || "Failed to save. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  // Sequence-guarded search, identical pattern to every sibling module - a
  // slower-resolving older request can never overwrite a newer one's
  // results.
  const searchRequestSeq = useRef({ authorise: 0, search: 0 });

  const runSearch = async (filters, setResultsFn, setSearchedFn, seqKey) => {
    const mySeq = ++searchRequestSeq.current[seqKey];
    try {
      const results = await searchInLieu(filters);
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
    setAuthoriseHideQuickSearch(false);
    runSearch(
      {
        typeOfDoc: formData.typeOfDoc,
        misoWePeNo: formData.misoWePeNo,
        wePeTitle: formData.wePeTitle,
        stdMctNo: formData.stdMctNo,
        stdVehNomenclature: formData.stdVehNomenclature,
        inLieuMctNo: formData.inLieuMctNo,
        inLieuVehNomenclature: formData.inLieuVehNomenclature,
        status: null,
      },
      (results) => {
        const filtered = results.filter((row) => {
          const s = normalizeStatus(row.status);
          return s === "pending" || s === "approved";
        });
        setAuthoriseResults(filtered);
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
    searchData.stdMctNo,
    searchData.stdVehNomenclature,
    searchData.inLieuMctNo,
    searchData.inLieuVehNomenclature,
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
      await approveInLieu(row.id);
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
    await rejectInLieu(id, payload);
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
      await deleteInLieu(row.id);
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

  // Same print pattern as every sibling module's Search tab - opens a
  // clean, styled print view of exactly what's currently in the results
  // grid, using the same dynamic column set (searchTabColumns) so the
  // printout always matches whatever the current Status filter is showing.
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
          <title>Search In-Lieu Authorisation</title>
          <style>
            body { font-family: Arial, sans-serif; padding: 20px; }
            h1 { font-size: 18px; color: #14568c; text-align: center; margin-bottom: 16px; }
            table { width: 100%; border-collapse: collapse; }
            th, td { border: 1px solid #cbd5e1; padding: 6px 8px; font-size: 11px; text-align: left; }
            th { background-color: #f1f5f9; text-transform: uppercase; }
          </style>
        </head>
        <body>
          <h1>Search In-Lieu Authorisation</h1>
          <table>
            <thead><tr>${headerHtml}</tr></thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </body>
      </html>
    `);
  };

  // Matches the form's actual top-to-bottom layout - this used to omit
  // Standard/In-Lieu Vehicle Nomenclature entirely (so, like the same bug
  // in Inc/Dec Notes and Transport Modification, both were always
  // unlocked regardless of progress) and had In Lieu Authorisation gated
  // on In-Lieu MCT No, which sits BELOW it on screen - the reverse of the
  // natural top-to-bottom fill order.


  const IN_LIEU_FIELD_ORDER = [
    "typeOfDoc",
    "misoWePeNo",
    ["stdMctNo", "stdVehNomenclature"],
    "inLieuAuthValue",
    ["inLieuMctNo", "inLieuVehNomenclature"],
    "condition",
    "remarks",
  ];

  const isUnlocked = (fieldKey) => {
    return isFieldUnlocked(fieldKey, formData, IN_LIEU_FIELD_ORDER);
  };



  const isFieldDisabled = (fieldKey) => {
    return !isUnlocked(fieldKey);
  };

  const handleEditAuthoriseRow = (row) => {
    setEditModalRow(row);
  };

  const isCaptureSearchEnabled = hasAnyValue(formData);
  const isSearchTabSearchEnabled = Boolean(searchData.typeOfDoc);

  // Reads the committed status, not the live dropdown value, so the
  // column set only changes once Search is clicked.
  const searchTabColumns =
    searchAppliedStatus === "Rejected"
      ? SEARCH_TAB_COLUMNS_WITH_LETTER
      : SEARCH_TAB_BASE_COLUMNS;

  // Authorise tab's own grid: driven purely by each row's own status -
  // Approved shows a badge only; Pending gets Edit only (Reject and Delete
  // action buttons removed).
  const makeRenderRowActions = ({ onEdit }) => (row) => {
    if (normalizeStatus(row.status) === "approved") {
      return (
        <div className="action-icons">
          <button
            className="action-icon-btn action-approve"
            title="Approved"
            style={{ cursor: "default", pointerEvents: "none" }}
          >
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
        <EditInLieuModal
          row={editModalRow}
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
              <h2 className="page-title">IN-LIEU AUTHORIZATION FOR TRANSPORT</h2>
            </>
          ) : (
            <>
              <h2 className="page-title">SEARCH IN-LIEU AUTHORIZATION</h2>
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
            <InLieuFormFields
              formData={formData}
              onFieldChange={handleChange}
              isFieldDisabled={isFieldDisabled}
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

          {(authoriseSearched || authoriseResults.length > 0) && (
            <div className="capture-search-results">
              <SearchResultsTable
                results={authoriseResults}
                columns={AUTHORISE_TAB_COLUMNS}
                renderActions={makeRenderRowActions({
                  onEdit: handleEditAuthoriseRow,
                })}
                searched={authoriseSearched}
                hideQuickSearch={authoriseHideQuickSearch}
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
                <label>MISO WE/PE No</label>
                <AsyncAutocompleteField
                  placeholder="Search"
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

              {/* Same debounced DB-backed autocomplete as Capture WE/PE
                  Title's WE/PE Title field - this is a search filter, so
                  any typed text is used as-is when Search is clicked. */}
              <div className="form-field">
                <label>WE/PE Title</label>
                <AsyncAutocompleteField
                  placeholder="Enter title"
                  value={searchData.wePeTitle}
                  onChange={(text) => handleSearchChange("wePeTitle", text)}
                  fetchOptions={searchWePeTitle}
                  optionLabelKey="we_pe_title"
                  onSelect={(opt) => handleSearchChange("wePeTitle", opt.we_pe_title)}
                  noMatchesLabel="No matching titles found"
                />
              </div>

              <div className="form-field">
                <label>Standard MCT No</label>
                <AsyncAutocompleteField
                  placeholder="Search"
                  value={searchData.stdMctNo}
                  onChange={(text) => handleSearchChange("stdMctNo", text)}
                  fetchOptions={(text) => searchStandardVehicles(searchData.misoWePeNo, text)}
                  optionLabelKey="mct_no"
                  onSelect={(opt) => {
                    handleSearchChange("stdMctNo", opt.mct_no);
                    handleSearchChange("stdVehNomenclature", opt.veh_nomenclature);
                  }}
                />
              </div>

              <div className="form-field">
                <label>Standard Vehicle Nomenclature</label>
                <AsyncAutocompleteField
                  placeholder="Search"
                  value={searchData.stdVehNomenclature}
                  onChange={(text) => handleSearchChange("stdVehNomenclature", text)}
                  fetchOptions={(text) => searchStandardVehicles(searchData.misoWePeNo, text)}
                  optionLabelKey="veh_nomenclature"
                  onSelect={(opt) => {
                    handleSearchChange("stdVehNomenclature", opt.veh_nomenclature);
                    handleSearchChange("stdMctNo", opt.mct_no);
                  }}
                />
              </div>

              <div className="form-field">
                <label>In-Lieu MCT No</label>
                <AsyncAutocompleteField
                  placeholder="Search"
                  value={searchData.inLieuMctNo}
                  onChange={(text) => handleSearchChange("inLieuMctNo", text)}
                  fetchOptions={searchInLieuVehicles}
                  optionLabelKey="mct_no"
                  onSelect={(opt) => {
                    handleSearchChange("inLieuMctNo", opt.mct_no);
                    handleSearchChange("inLieuVehNomenclature", opt.veh_nomenclature);
                  }}
                  showAllOnFocus
                />
              </div>

              <div className="form-field">
                <label>In-Lieu Vehicle Nomenclature</label>
                <AsyncAutocompleteField
                  placeholder="Search"
                  value={searchData.inLieuVehNomenclature}
                  onChange={(text) => handleSearchChange("inLieuVehNomenclature", text)}
                  fetchOptions={searchInLieuVehicles}
                  optionLabelKey="veh_nomenclature"
                  onSelect={(opt) => {
                    handleSearchChange("inLieuVehNomenclature", opt.veh_nomenclature);
                    handleSearchChange("inLieuMctNo", opt.mct_no);
                  }}
                  showAllOnFocus
                />
              </div>

              <div className="form-field">
                <label>Status</label>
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
          module="inLieu"
          record={approveModalRecord}
          saving={approving}
          onConfirm={handleConfirmApprove}
          onClose={handleCloseApproveModal}
        />
      )}
    </div>
  );
}

export default InLieuNotes;
