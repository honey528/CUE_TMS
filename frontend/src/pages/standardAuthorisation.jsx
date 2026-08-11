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
  saveStandardAuth,
  updateStandardAuth,
  getStandardAuthById,
  searchStandardAuth,
  approveStandardAuth,
  rejectStandardAuth,
  deleteStandardAuth,
  getVehicleOptions,
  mapRecordToFormData,
} from "../services/standardAuthService";
import { printHtml } from "../utils/printHtml";
import { validateUpdateData } from "../utils/editValidation";
import { isFieldUnlocked } from "../utils/sequentialForm";
import "./CaptureTitle.css";

// Vehicle/MCT master list is now loaded from the backend (single source
// of truth shared with save/update validation - see
// services/standard_auth_service.py's VEHICLE_OPTIONS). This module-level
// variable is kept in sync by the main component's loadVehicles effect
// below, purely so the module-level column definitions further down
// (AUTHORISE_TAB_COLUMNS etc., which run outside any component and can't
// read React state directly) can still do the same MCT No reverse lookup
// they always have.
// can resolve an MCT No from a vehicle name.
let _globalVehicleOptions = [];
function setGlobalVehicleOptions(options) {
  _globalVehicleOptions = options || [];
}
function getMctNoForVehicle(vehNomenclature) {
  if (!vehNomenclature) return "NA";
  const found = _globalVehicleOptions.find(
    (v) => (v.veh_nomenclature || "").trim().toUpperCase() === vehNomenclature.trim().toUpperCase()
  );
  return found?.mct_no || "NA";
}

const initialFormState = {
  typeOfDoc: "",
  misoWePeNo: "",
  wePeTitle: "",
  mctNo: "",
  vehNomenclature: "",
  authorisation: "",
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
  mctNo: "MCT No",
  vehNomenclature: "Veh Nomenclature",
  authorisation: "Authorization",
  remarks: "Remarks",
};

const AUTHORISE_TAB_COLUMNS = [
  ["Ser No", (row, index) => index + 1],
  ["MISO WE/PE No", (row) => row.miso_we_pe_no || "NA"],
  ["MCT No", (row) => getMctNoForVehicle(row.veh_nomenclature)],
  ["Veh Nomenclature", (row) => row.veh_nomenclature || "NA"],
  ["Authorization", (row) => row.authorisation ?? "NA"],
  ["Remarks", (row) => row.remarks || "NA"],
  ["Status", (row) => row.status || "Pending"],
];

const SEARCH_TAB_BASE_COLUMNS = [
  ["Ser No", (row, index) => index + 1],
  ["MISO WE/PE No", (row) => row.miso_we_pe_no || "NA"],
  ["MCT No", (row) => getMctNoForVehicle(row.veh_nomenclature)],
  ["Veh Nomenclature", (row) => row.veh_nomenclature || "NA"],
  ["Authorization", (row) => row.authorisation ?? "NA"],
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
// row's actual status (never by tab/position), compared case-insensitively
// - same rule as Capture WE/PE Title.
function normalizeStatus(status) {
  return (status || "").trim().toLowerCase();
}

function digitsOnly(value) {
  return value.replace(/[^0-9]/g, "");
}

// Shared field grid used both by the inline Authorise form and the Edit
// Standard Authorisation popup, so the two stay identical in behaviour -
// same pattern as Capture WE/PE Title's WePeFormFields.
function StandardAuthFormFields({ formData, onFieldChange, isFieldDisabled, vehicleOptions }) {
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

      <div className="form-field">
        <label>Authorization <span className="required">*</span>
          {isFieldDisabled("authorisation") && <Lock size={12} className="lock-icon" />}
        </label>
        <input
          type="text"
          inputMode="numeric"
          placeholder="0"
          disabled={isFieldDisabled("authorisation")}
          value={formData.authorisation}
          onChange={(e) => onFieldChange("authorisation", digitsOnly(e.target.value))}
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

// Popup opened from the Reject action, on both the Authorise tab's own
// grid and the Search tab's grid. Mirrors Capture WE/PE Title's
// RejectRemarksModal exactly (Error/Amendment checkboxes, Letter No
// required only for Amendment) rather than the simpler SimpleRejectModal
// used by the other Transport-related modules, since
// cue_tms_standard_auth_transport has the same reject_letter_no column as
// Capture Title's table.


function EditStandardAuthModal({
  row,
  vehicleOptions,
  onClose,
  onUpdated,
  showToast,
}) {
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
        const fullRecord = await getStandardAuthById(recordId);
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

  const isFieldDisabled = (fieldKey) => {
    if (fieldKey === "typeOfDoc" || fieldKey === "misoWePeNo" || fieldKey === "wePeTitle") {
      return true;
    }
    return false;
  };

  const handleUpdate = async () => {
    const missingFields = ["typeOfDoc", "misoWePeNo", "wePeTitle", "mctNo", "vehNomenclature", "authorisation"].filter((field) => !formData[field]);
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

    setSaving(true);
    try {
      await updateStandardAuth(recordId, formData);
      let updatedRecord = {
        id: recordId,
        type_of_doc: formData.typeOfDoc,
        miso_we_pe_no: formData.misoWePeNo,
        veh_nomenclature: formData.vehNomenclature,
        authorisation: parseInt(formData.authorisation, 10),
        remarks: formData.remarks,
        status: "Pending",
      };
      try {
        updatedRecord = await getStandardAuthById(recordId);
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
        <h2 className="page-title">EDIT STANDARD AUTHORISATION FOR TRANSPORT</h2>
        <p className="page-subtitle">{`EDITING RECORD #${recordId}`}</p>
        {loading ? (
          <div style={{ padding: "40px", textAlign: "center", color: "var(--ink-faint)" }}>
            Loading record details...
          </div>
        ) : (
          <>
            <div className="section-heading">Edit Authorisation</div>

            <StandardAuthFormFields
              formData={formData}
              onFieldChange={handleFieldChange}
              isFieldDisabled={isFieldDisabled}
              vehicleOptions={vehicleOptions}
            />

            <div className="form-actions">
              <button className="btn btn-outline" onClick={onClose} disabled={saving}>
                Cancel
              </button>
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

function StandardAuthorisation() {
  // Tab is driven by the URL (/standard-authorisation/:tab) instead of
  // plain local state - see captureTitle.jsx for the full rationale.
  const STANDARD_AUTH_TABS = ["authorise", "search"];
  const { tab } = useParams();
  const navigate = useNavigate();
  const activeTab = STANDARD_AUTH_TABS.includes(tab) ? tab : "authorise";
  const setActiveTab = (nextTab) => navigate(`/standard-authorisation/${nextTab}`);

  useEffect(() => {
    if (tab !== activeTab) {
      navigate(`/standard-authorisation/${activeTab}`, { replace: true });
    }
  }, [tab, activeTab, navigate]);
  const [formData, setFormData] = useState(initialFormState);
  const [isFormSaved, setIsFormSaved] = useState(false);
  const [searchData, setSearchData] = useState(initialSearchState);
  const [searchAppliedStatus, setSearchAppliedStatus] = useState(initialSearchState.status);
  const [searchResults, setSearchResults] = useState([]);
  const [authoriseResults, setAuthoriseResults] = useState([]);
  const [authoriseSearched, setAuthoriseSearched] = useState(false);
  const [searchSearched, setSearchSearched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toastMessage, setToastMessage] = useState("");
  const [toastVisible, setToastVisible] = useState(false);

  // Clear all entries and search results automatically whenever switching tabs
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
  }, [activeTab]);

  const [editModalRow, setEditModalRow] = useState(null);
  const [rejectModalRecordId, setRejectModalRecordId] = useState(null);
  const [approveModalRecord, setApproveModalRecord] = useState(null);
  const [approving, setApproving] = useState(false);
  const [deleteModalRow, setDeleteModalRow] = useState(null);
  const [deleting, setDeleting] = useState(false);

  // Vehicle/MCT master list - loaded from the backend (services/
  // standard_auth_service.py's VEHICLE_OPTIONS), the same source used
  // server-side to validate Save/Update. sharedVehicleOptions (the
  // module-level variable declared above) is kept in sync here purely so
  // the module-level column definitions (AUTHORISE_TAB_COLUMNS etc., which
  // can't read component state) can still resolve MCT No for display.
  // Clear all entries and search results automatically whenever switching tabs
  useEffect(() => {
    setFormData(initialFormState);
    setAuthoriseResults([]);
    setAuthoriseSearched(false);
    setSearchData(initialSearchState);
    setSearchAppliedStatus(initialSearchState.status);
    setSearchResults([]);
    setSearchSearched(false);
    setToastVisible(false);
  }, [activeTab]);

  // Vehicle/MCT master list - loaded from the backend (services/
  // standard_auth_service.py's VEHICLE_OPTIONS), the same source used
  // server-side to validate Save/Update. sharedVehicleOptions (the
  // module-level variable declared above) is kept in sync here purely so
  // the module-level column definitions (AUTHORISE_TAB_COLUMNS etc., which
  // can't read component state) can still resolve MCT No for display.
  const [vehicleOptions, setVehicleOptions] = useState([]);

  useEffect(() => {
    let cancelled = false;
    async function loadVehicles() {
      try {
        const options = await getVehicleOptions();
        if (cancelled) return;
        const mapped = options.map((v) => ({ id: v.id, mctNo: v.mct_no, vehNomenclature: v.veh_nomenclature }));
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
        next.mctNo = "";
        next.vehNomenclature = "";
        next.authorisation = "";
        next.remarks = "";
      } else if (field === "misoWePeNo" && !value) {
        next.wePeTitle = "";
        next.mctNo = "";
        next.vehNomenclature = "";
        next.authorisation = "";
        next.remarks = "";
      } else if ((field === "mctNo" || field === "vehNomenclature") && !value) {
        next.mctNo = "";
        next.vehNomenclature = "";
        next.authorisation = "";
        next.remarks = "";
      } else if (field === "authorisation" && !value) {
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
    setToastVisible(false);
  };

  const handleSearchClear = () => {
    setSearchData(initialSearchState);
    setSearchAppliedStatus(initialSearchState.status);
    setSearchResults([]);
    setSearchSearched(false);
    setToastVisible(false);
  };

  const getRequiredFields = () => ["typeOfDoc", "misoWePeNo", "mctNo", "authorisation"];

  const handleSave = async () => {
    const missingFields = getRequiredFields().filter((field) => !formData[field]);
    if (missingFields.length > 0) {
      const missingLabels = missingFields.map((field) => fieldLabels[field] || field).join(", ");
      showToast(`Please fill all required fields before saving: ${missingLabels}`);
      return;
    }

    if (!formData.authorisation || Number(formData.authorisation) <= 0) {
      showToast("Base Authorisation cannot be 0. Please enter a value greater than 0.");
      return;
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

    setSaving(true);
    try {
      const result = await saveStandardAuth(formData);
      const savedId = result.id;

      let savedRecord = {
        id: savedId,
        type_of_doc: formData.typeOfDoc,
        miso_we_pe_no: formData.misoWePeNo,
        we_pe_title: formData.wePeTitle,
        mct_no: formData.mctNo,
        veh_nomenclature: formData.vehNomenclature,
        authorisation: formData.authorisation,
        remarks: formData.remarks,
        status: "Pending",
      };
      try {
        const fetched = await getStandardAuthById(savedId);
        savedRecord = { ...fetched, mct_no: formData.mctNo };
      } catch (fetchError) {
        console.error("Failed to refresh saved record, showing submitted values instead:", fetchError);
      }

      setAuthoriseResults((prev) => [savedRecord, ...prev.filter((r) => r.id !== savedRecord.id)]);
      setAuthoriseSearched(false);
      setSearchResults((prev) => [savedRecord, ...prev.filter((r) => r.id !== savedRecord.id)]);

      showToast("Data saved successfully");
      setIsFormSaved(true);
      setFormData((prev) => ({
        typeOfDoc: prev.typeOfDoc,
        misoWePeNo: prev.misoWePeNo,
        wePeTitle: prev.wePeTitle,
        mctNo: "",
        vehNomenclature: "",
        authorisation: "",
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

  const searchRequestSeq = useRef({ authorise: 0, search: 0 });

  const runSearch = async (filters, setResultsFn, setSearchedFn, seqKey) => {
    const mySeq = ++searchRequestSeq.current[seqKey];
    try {
      let results = await searchStandardAuth(filters);
      if (searchRequestSeq.current[seqKey] !== mySeq) return;
      if (seqKey === "authorise") {
        results = results.filter((r) => normalizeStatus(r.status) !== "rejected");
      }
      setResultsFn(results);
      setSearchedFn(true);
    } catch (error) {
      if (searchRequestSeq.current[seqKey] !== mySeq) return;
      console.error("Search failed:", error);
      showToast("Search failed. Please try again.");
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
      await approveStandardAuth(row.id);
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
    await rejectStandardAuth(id, payload);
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
      await deleteStandardAuth(row.id);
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

  const STANDARD_AUTH_FIELD_ORDER = [
    "typeOfDoc",
    "misoWePeNo",
    ["mctNo", "vehNomenclature"],
    "authorisation",
    "remarks",
  ];

  const isUnlocked = (fieldKey) => {
    return isFieldUnlocked(fieldKey, formData, STANDARD_AUTH_FIELD_ORDER);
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
  const isSearchTabSearchEnabled = Boolean(searchData.typeOfDoc);

  const searchTabColumns =
    searchAppliedStatus === "Rejected"
      ? SEARCH_TAB_COLUMNS_WITH_LETTER
      : SEARCH_TAB_BASE_COLUMNS;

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
          <title>Search Standard Authorization For Transport</title>
          <style>
            body { font-family: Arial, sans-serif; padding: 20px; }
            h1 { font-size: 18px; color: #14568c; text-align: center; margin-bottom: 16px; }
            table { width: 100%; border-collapse: collapse; }
            th, td { border: 1px solid #cbd5e1; padding: 6px 8px; font-size: 11px; text-align: left; }
            th { background-color: #f1f5f9; text-transform: uppercase; }
          </style>
        </head>
        <body>
          <h1>Search Standard Authorization For Transport</h1>
          <table>
            <thead><tr>${headerHtml}</tr></thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </body>
      </html>
    `);
  };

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
        <EditStandardAuthModal
          row={editModalRow}
          vehicleOptions={vehicleOptions}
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
              <h2 className="page-title">STANDARD AUTHORIZATION FOR TRANSPORT</h2>
            </>
          ) : (
            <>
              <h2 className="page-title">SEARCH STANDARD AUTHORIZATION FOR TRANSPORT</h2>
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
            <StandardAuthFormFields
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

          {(authoriseSearched || authoriseResults.length > 0) && (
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
          module="standardAuth"
          record={approveModalRecord}
          saving={approving}
          onConfirm={handleConfirmApprove}
          onClose={handleCloseApproveModal}
        />
      )}
    </div>
  );
}

export default StandardAuthorisation;