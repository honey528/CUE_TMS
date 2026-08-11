import { useState, useEffect, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Lock, Eye, Pencil, Trash2, XCircle, CheckCircle2, X, List, Hash, FileText, Calendar, MessageSquare, Search, Save, Printer } from "lucide-react";
import Toast from "../components/Toast";
import AsyncAutocompleteField from "../components/AsyncAutocompleteField";
import SearchResultsTable from "../components/SearchResultsTable";
import ConfirmModal from "../components/ConfirmModal";
import ApproveConfirmModal from "../components/ApproveConfirmModal";
import RejectModal from "../components/RejectModal";
import CustomSelect from "../components/CustomSelect";
import {
  saveCaptureTitle,
  updateCaptureTitle,
  getCaptureTitleById,
  getLookupOptions,
  mapRecordToFormData,
  searchUploadedWePeNo,
  searchUploadedWePeNoAnyStatus,
  searchSupersededWePeNo,
  searchMisoWePeNo,
  searchMisoWePeNoDetailed,
  searchWePeTitle,
  searchWePeTitleDetailed,
  searchCaptureTitles,
  approveCaptureTitle,
  rejectCaptureTitle,
  deleteCaptureTitleRecord,
  toDDMMYY,
} from "../services/captureTitleService";
import { printHtml } from "../utils/printHtml";
import { validateUpdateData } from "../utils/editValidation";
import { isFieldUnlocked } from "../utils/sequentialForm";
// The View popup's "View for Transport" section below the header fields
// shows every Approved record (across all 4 Transport-related modules)
// tied to this record's MISO WE/PE No - reusing each module's own search
// endpoint (already supports filtering by miso_we_pe_no + status) instead
// of adding a new combined backend endpoint.
import { searchStandardAuth } from "../services/standardAuthService";
import { searchTransportModification } from "../services/transportModificationService";
import { searchIncDecNotes } from "../services/incDecNotesService";
import { searchInLieu } from "../services/inlieuService";
import "./CaptureTitle.css";

// A record's displayed Action buttons must be driven purely by its actual
// status from the DB (never by which tab/grid it's shown in, or its
// position in the list), and compared case-insensitively since the exact
// casing of the STATUS lookup's unique_code isn't guaranteed everywhere.
function normalizeStatus(status) {
  return (status || "").trim().toLowerCase();
}

const initialFormState = {
  typeOfDoc: "",
  approvedUploadedWePeNo: "",
  misoWePeNo: "",
  isNewWePe: "",
  supersededWePeNo: "",
  wePeTitle: "",
  effectiveFrom: "",
  effectiveTo: "",
  securityClassification: "",
  armService: "",
  sponsorDirectorate: "",
  remarks: "",
};

const initialSearchState = {
  typeOfDoc: "",
  uploadedWePeNo: "",
  misoWePeNo: "",
  wePeTitle: "",
  securityClassification: "",
  armService: "",
  sponsorDirectorate: "",
  status: "",
};

const fieldLabels = {
  typeOfDoc: "Type of Document",
  approvedUploadedWePeNo: "Approved Uploaded WE/PE No",
  misoWePeNo: "MISO WE/PE No",
  isNewWePe: "Whether New WE/PE",
  supersededWePeNo: "Superseded WE/PE No",
  wePeTitle: "WE/PE Title",
  effectiveFrom: "Effective From",
  effectiveTo: "Effective To",
  securityClassification: "Security Classification",
  armService: "Arm/Service",
  sponsorDirectorate: "Sponsor Directorate",
};

// Only the columns the Search Results grid actually needs - trimmed down
// from the old 14-column layout (which forced constant horizontal
// scrolling) to exactly the set below, in this exact order. Status is
// deliberately not its own column anymore - it's communicated entirely
// through the Action column (Approved badge, or Edit/Delete for
// Pending/Rejected) instead of a separate cell.
//
// Every getValue here must keep returning a plain string (not JSX) - the
// Print view (handlePrint below) interpolates these values directly into
// an HTML string, and SearchResultsTable also uses the same string as a
// native title= tooltip so long values (WE/PE Title, Error Correction)
// are still readable on hover even where the cell itself is truncated
// with an ellipsis via CSS (see .capture-search-results in
// CaptureTitle.css) instead of by JSX.
// The 3rd element of each entry is a CSS class applied to that column's
// <th>/<td> (see .capture-search-results in CaptureTitle.css) - width is
// targeted by these semantic classes rather than nth-child position,
// because the Search tab's column set changes size depending on the
// Status filter (Letter No/Error Correction are dropped for Pending;
// Action is dropped entirely for All), which would silently misalign any
// position-based (nth-child) styling.
const SEARCH_GRID_BASE_COLUMNS = [
  ["S.No", (row, index) => index + 1, "col-sno"],
  ["MISO WE/PE No", (row) => row.miso_we_pe_no || "NA", "col-miso"],
  ["Uploaded WE/PE No", (row) => row.uploaded_we_pe_no || "NA", "col-uploaded"],
  ["Superseded WE/PE", (row) => row.superseded_we_pe_no || "NA", "col-superseded"],
  ["WE/PE Title", (row) => row.we_pe_title || "NA", "col-title"],
  ["Sponsor DTE", (row) => row.sponsor_directorate || "NA", "col-sponsor"],
  ["Arm/Service", (row) => row.arm_service || "NA", "col-arm"],
  ["Security Classification", (row) => row.security_classification || "NA", "col-security"],
  ["Remarks", (row) => row.remarks || "NA", "col-remarks"],
];

const SEARCH_GRID_REJECTED_COLUMNS = [
  ["S.No", (row, index) => index + 1, "col-sno"],
  ["MISO WE/PE No", (row) => row.miso_we_pe_no || "NA", "col-miso"],
  ["Uploaded WE/PE No", (row) => row.uploaded_we_pe_no || "NA", "col-uploaded"],
  ["Superseded WE/PE", (row) => row.superseded_we_pe_no || "NA", "col-superseded"],
  ["WE/PE Title", (row) => row.we_pe_title || "NA", "col-title"],
  ["Sponsor DTE", (row) => row.sponsor_directorate || "NA", "col-sponsor"],
  ["Arm/Service", (row) => row.arm_service || "NA", "col-arm"],
  ["Security Classification", (row) => row.security_classification || "NA", "col-security"],
  ["Reject Type", (row) => row.reject_type || "NA", "col-reject-type"],
  ["Reject Remarks", (row) => row.reject_reason || "NA", "col-reject-reason"],
  ["Remarks", (row) => row.remarks || "NA", "col-remarks"],
];

const CAPTURE_TAB_COLUMNS = [
  ...SEARCH_GRID_BASE_COLUMNS,
  ["Status", (row) => row.status || "Pending", "col-status"],
];

// Read-only column sets for the View popup's "View for Transport" section
// (see ViewWePeModal) - one per related module, each showing that module's
// Approved records for this record's MISO WE/PE No. Field-for-field these
// mirror each module's own results grid (STANDARD_AUTH_GRID_COLUMNS in
// standardAuthorisation.jsx, TRANSPORT_MOD_GRID_COLUMNS in
// TransportModification.jsx, etc.) but are defined locally rather than
// imported, since none of those page files export their column sets.
// MCT No has no backing DB column anywhere yet (same limitation as those
// pages' own grids) so it always renders "NA".
const VIEW_STANDARD_AUTH_COLUMNS = [
  ["Ser No", (row, index) => index + 1],
  ["MISO WE/PE No", (row) => row.miso_we_pe_no || "NA"],
  ["MCT No", (row) => row.mct_no || "NA"],
  ["Veh Nomenclature", (row) => row.veh_nomenclature || "NA"],
  ["Authorization", (row) => row.authorisation ?? "NA"],
  ["Status", (row) => row.status || "NA"],
];

const VIEW_TRANSPORT_MOD_AUTH_TYPE_DISPLAY = { INC: "Increase", DEC: "Decrease" };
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
        : `${VIEW_TRANSPORT_MOD_AUTH_TYPE_DISPLAY[row.mod_auth_operation_type] || ""} ${row.mod_auth_amount}`.trim(),
  ],
  ["Status", (row) => row.status || "NA"],
];

const VIEW_INC_DEC_AUTH_TYPE_DISPLAY = { INC: "Increase", DEC: "Decrease" };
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
        : `${VIEW_INC_DEC_AUTH_TYPE_DISPLAY[row.notes_auth_type] || ""} ${row.notes_auth_value}`.trim(),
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

function hasAnyValue(obj) {
  return Object.values(obj).some((value) => value !== "" && value !== null && value !== undefined);
}

function formatDateTyping(value) {
  const digits = value.replace(/\D/g, "").slice(0, 6);
  let out = digits.slice(0, 2);
  if (digits.length > 2) out += "/" + digits.slice(2, 4);
  if (digits.length > 4) out += "/" + digits.slice(4, 6);
  return out;
}

function isoToDDMMYY(iso) {
  if (!iso) return "";
  const [yyyy, mm, dd] = iso.split("-");
  if (!yyyy || !mm || !dd) return "";
  return `${dd}/${mm}/${yyyy.slice(-2)}`;
}

function ddmmyyToIso(ddmmyy) {
  if (!ddmmyy) return "";
  const parts = ddmmyy.split("/");
  if (parts.length !== 3) return "";
  const [dd, mm, yy] = parts;
  if (dd.length < 2 || mm.length < 2 || yy.length < 2) return "";
  return `20${yy}-${mm}-${dd}`;
}

// Shared field grid used both by the inline Capture form and the
// Edit WE/PE Conditions popup, so the two stay identical in behaviour.
function WePeFormFields({
  formData,
  onFieldChange,
  onIsNewWePeChange,
  isFieldDisabled,
  typeOfDocOptions,
  securityClassificationOptions,
  armServiceOptions,
  sponsorDirectorateOptions,
  onApprovedUploadedSelect,
  lookupsLoading,
}) {
  return (
    <div className="form-grid">

      <div className="form-field full-width">
        <label>Type of Document <span className="required">*</span></label>
        <div className="radio-group">
          {lookupsLoading && typeOfDocOptions.length === 0 && (
            <span className="field-hint">Loading options...</span>
          )}
          {typeOfDocOptions.map((option) => (
            <label key={option.id} className="radio-option">
              <input
                type="radio"
                name="typeOfDoc"
                disabled={isFieldDisabled("typeOfDoc")}
                checked={formData.typeOfDoc === option.unique_code}
                onChange={() => onFieldChange("typeOfDoc", option.unique_code)}
              />
              <span>{option.unique_code}</span>
            </label>
          ))}
        </div>
      </div>

      <div className="form-field">
        <label>Approved Uploaded WE/PE No <span className="required">*</span>
          {isFieldDisabled("approvedUploadedWePeNo") && <Lock size={12} className="lock-icon" />}
        </label>
        {/*
          Must resolve against the Approved-only business source (CUE MMS
          Approved Uploaded WE/PE/FE/GSL No.), never an arbitrary
          Pending/Rejected record - searchUploadedWePeNo (/search-uploaded)
          already filters to status = Approved; searchUploadedWePeNoAnyStatus
          (used further below, only in the separate Search tab's own
          "Uploaded WE/PE No" filter) is intentionally not used here.
        */}
        <AsyncAutocompleteField
          placeholder="Search"
          disabled={isFieldDisabled("approvedUploadedWePeNo")}
          value={formData.approvedUploadedWePeNo}
          onChange={(text) => onFieldChange("approvedUploadedWePeNo", text)}
          fetchOptions={searchUploadedWePeNo}
          optionLabelKey="uploaded_we_pe_no"
          onSelect={onApprovedUploadedSelect}
        />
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
          fetchOptions={searchMisoWePeNo}
          optionLabelKey="value"
          onSelect={(opt) => onFieldChange("misoWePeNo", opt.value)}
        />
      </div>

      <div className="form-field">
        <label>Whether New WE/PE <span className="required">*</span>
          {isFieldDisabled("isNewWePe") && <Lock size={12} className="lock-icon" />}
        </label>
        <div className="radio-group">
          {["Yes", "No"].map((option) => (
            <label key={option} className="radio-option">
              <input
                type="radio"
                name="isNewWePe"
                disabled={isFieldDisabled("isNewWePe")}
                checked={formData.isNewWePe === option}
                onChange={() => onIsNewWePeChange(option)}
              />
              <span>{option}</span>
            </label>
          ))}
        </div>
      </div>

      {formData.isNewWePe === "No" && (
        <div className="form-field">
          <label>Superseded WE/PE No <span className="required">*</span>
            {isFieldDisabled("supersededWePeNo") && <Lock size={12} className="lock-icon" />}
          </label>
          <AsyncAutocompleteField
            placeholder="Search MISO WE/PE No"
            disabled={isFieldDisabled("supersededWePeNo")}
            value={formData.supersededWePeNo}
            onChange={(text) => onFieldChange("supersededWePeNo", text)}
            fetchOptions={searchMisoWePeNoDetailed}
            optionLabelKey="miso_we_pe"
            onSelect={(opt) => onFieldChange("supersededWePeNo", opt.miso_we_pe)}
          />
        </div>
      )}

      <div className="form-field">
        <label>WE/PE Title <span className="required">*</span>
          {isFieldDisabled("wePeTitle") && <Lock size={12} className="lock-icon" />}
        </label>
        {/*
          Autofilled from Approved Uploaded WE/PE No same as before (that
          behaviour is untouched - onApprovedUploadedSelect still writes
          straight into formData.wePeTitle). This is still a fully free-text
          field: typing always updates the value via onFieldChange
          regardless of what - if anything - the search below finds, so a
          brand-new title that doesn't exist in the DB yet can still be
          typed and saved. The dropdown is purely a convenience suggestion
          list layered on top, backed by the real /search-title endpoint
          (debounced 300ms) rather than any hardcoded list.
        */}
        <AsyncAutocompleteField
          placeholder="Enter title"
          disabled={isFieldDisabled("wePeTitle")}
          value={formData.wePeTitle}
          onChange={(text) => onFieldChange("wePeTitle", text)}
          fetchOptions={searchWePeTitle}
          optionLabelKey="we_pe_title"
          onSelect={(opt) => onFieldChange("wePeTitle", opt.we_pe_title)}
          noMatchesLabel="No matching titles found"
        />
      </div>

      <div className="form-field">
        <label>Effective From <span className="required">*</span>
          {isFieldDisabled("effectiveFrom") && <Lock size={12} className="lock-icon" />}
        </label>
        <div className="date-field-wrapper">
          <input
            type="text"
            inputMode="numeric"
            placeholder="dd/mm/yy"
            maxLength={8}
            disabled={isFieldDisabled("effectiveFrom")}
            value={formData.effectiveFrom}
            onChange={(e) => onFieldChange("effectiveFrom", formatDateTyping(e.target.value))}
          />
          <button
            type="button"
            className="date-field-icon-btn"
            onClick={() => {
              if (!isFieldDisabled("effectiveFrom")) {
                const picker = document.getElementById("effectiveFromPicker");
                if (picker && picker.showPicker) picker.showPicker();
              }
            }}
            disabled={isFieldDisabled("effectiveFrom")}
            aria-label="Open calendar"
            title="Open calendar"
          >
            <Calendar size={15} />
          </button>
          <input
            id="effectiveFromPicker"
            type="date"
            className="date-field-hidden-picker"
            disabled={isFieldDisabled("effectiveFrom")}
            value={ddmmyyToIso(formData.effectiveFrom)}
            onChange={(e) => onFieldChange("effectiveFrom", isoToDDMMYY(e.target.value))}
          />
        </div>
        {isFieldDisabled("effectiveFrom") && <span className="field-hint">Auto-fetched from MISO record</span>}
      </div>

      <div className="form-field">
        <label>Effective To <span className="required">*</span>
          {isFieldDisabled("effectiveTo") && <Lock size={12} className="lock-icon" />}
        </label>
        <div className="date-field-wrapper">
          <input
            type="text"
            inputMode="numeric"
            placeholder="dd/mm/yy"
            maxLength={8}
            disabled={isFieldDisabled("effectiveTo")}
            value={formData.effectiveTo}
            onChange={(e) => onFieldChange("effectiveTo", formatDateTyping(e.target.value))}
          />
          <button
            type="button"
            className="date-field-icon-btn"
            onClick={() => {
              if (!isFieldDisabled("effectiveTo")) {
                const picker = document.getElementById("effectiveToPicker");
                if (picker && picker.showPicker) picker.showPicker();
              }
            }}
            disabled={isFieldDisabled("effectiveTo")}
            aria-label="Open calendar"
            title="Open calendar"
          >
            <Calendar size={15} />
          </button>
          <input
            id="effectiveToPicker"
            type="date"
            className="date-field-hidden-picker"
            disabled={isFieldDisabled("effectiveTo")}
            value={ddmmyyToIso(formData.effectiveTo)}
            onChange={(e) => onFieldChange("effectiveTo", isoToDDMMYY(e.target.value))}
          />
        </div>
        {isFieldDisabled("effectiveTo") && <span className="field-hint">Auto-fetched from MISO record</span>}
      </div>

      <div className="form-field">
        <label>Security Classification <span className="required">*</span>
          {isFieldDisabled("securityClassification") && <Lock size={12} className="lock-icon" />}
        </label>
        <CustomSelect
          disabled={isFieldDisabled("securityClassification")}
          value={formData.securityClassification}
          onChange={(e) => onFieldChange("securityClassification", e.target.value)}
        >
          <option value="">SELECT</option>
          {securityClassificationOptions.map((option) => (
            <option key={option.id} value={option.unique_code}>
              {option.unique_code}
            </option>
          ))}
        </CustomSelect>
      </div>

      <div className="form-field">
        <label>Arm/Service <span className="required">*</span>
          {isFieldDisabled("armService") && <Lock size={12} className="lock-icon" />}
        </label>
        <CustomSelect
          disabled={isFieldDisabled("armService")}
          value={formData.armService}
          onChange={(e) => onFieldChange("armService", e.target.value)}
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
        <label>Sponsor Directorate <span className="required">*</span>
          {isFieldDisabled("sponsorDirectorate") && <Lock size={12} className="lock-icon" />}
        </label>
        <CustomSelect
          disabled={isFieldDisabled("sponsorDirectorate")}
          value={formData.sponsorDirectorate}
          onChange={(e) => onFieldChange("sponsorDirectorate", e.target.value)}
        >
          <option value="">SELECT</option>
          {sponsorDirectorateOptions.map((option) => (
            <option key={option.id} value={option.unique_code}>
              {option.unique_code}
            </option>
          ))}
        </CustomSelect>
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

// Popup used from the Search tab's Edit action - keeps the exact same
// autofill rules as the inline Capture-tab edit (every field, including
// MISO WE/PE No and Effective From/To, is autofilled from the existing
// record except Remarks, which always starts blank; nothing is locked),
// just rendered as an overlay.
//
// Seeded directly from the row that was clicked instead of re-fetching the
// record over the network - that fetch used to be able to fail and leave
// the Edit action looking broken (modal wouldn't open, or would flash and
// close).
function EditWePeModal({
  row,
  typeOfDocOptions,
  securityClassificationOptions,
  armServiceOptions,
  sponsorDirectorateOptions,
  onClose,
  onUpdated,
  showToast,
}) {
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
        const fullRecord = await getCaptureTitleById(recordId);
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
      // Clearing the Approved Uploaded WE/PE No autocomplete should also
      // clear everything it auto-filled.
      if (field === "approvedUploadedWePeNo" && !value) {
        next.wePeTitle = "";
        next.securityClassification = "";
        next.armService = "";
        next.sponsorDirectorate = "";
      }
      return next;
    });
  };

  const handleIsNewWePeChange = (option) => {
    setFormData((prev) => ({
      ...prev,
      isNewWePe: option,
      supersededWePeNo: option === "Yes" ? "" : prev.supersededWePeNo,
    }));
  };

  const isFieldDisabled = (fieldKey) => {
    if (fieldKey === "effectiveFrom" || fieldKey === "effectiveTo") return true;
    return false;
  };

  const handleApprovedUploadedSelect = (opt) => {
    handleFieldChange("approvedUploadedWePeNo", opt.uploaded_we_pe_no);
    handleFieldChange("wePeTitle", opt.we_pe_title || "");
    handleFieldChange("securityClassification", opt.security_classification || "");
    handleFieldChange("armService", opt.arm_service || "");
    handleFieldChange("sponsorDirectorate", opt.sponsor_directorate || "");
    // Effective From/To are left as whatever the record/user currently has -
    // selecting a different Approved Uploaded No doesn't overwrite dates the
    // user may have already edited by hand.
  };

  const getRequiredFields = () => {
    const base = [
      "typeOfDoc",
      "approvedUploadedWePeNo",
      "misoWePeNo",
      "isNewWePe",
      "wePeTitle",
      "effectiveFrom",
      "effectiveTo",
      "securityClassification",
      "armService",
      "sponsorDirectorate",
    ];
    if (formData.isNewWePe === "No") base.push("supersededWePeNo");
    return base;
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

    setSaving(true);
    try {
      await updateCaptureTitle(recordId, formData);

      // The update above already succeeded - the refresh below is just to
      // pick up the server's view of the record. If it fails, fall back to
      // what was submitted rather than reporting the update as failed.
      let updatedRecord = {
        id: recordId,
        type_of_doc: formData.typeOfDoc,
        uploaded_we_pe_no: formData.approvedUploadedWePeNo,
        miso_we_pe_no: formData.misoWePeNo,
        is_new_we_pe: formData.isNewWePe === "Yes" ? 1 : 0,
        superseded_we_pe_no: formData.supersededWePeNo,
        we_pe_title: formData.wePeTitle,
        effective_from: formData.effectiveFrom,
        effective_to: formData.effectiveTo,
        security_classification: formData.securityClassification,
        arm_service: formData.armService,
        sponsor_directorate: formData.sponsorDirectorate,
        remarks: formData.remarks,
        status: "Pending",
      };
      try {
        updatedRecord = await getCaptureTitleById(recordId);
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
        <h2 className="page-title">EDIT WE/PE CONDITIONS</h2>
        <p className="page-subtitle">{`EDITING RECORD #${recordId}`}</p>
        {loading ? (
          <div style={{ padding: "40px", textAlign: "center", color: "var(--ink-faint)" }}>
            Loading record details...
          </div>
        ) : (
          <>
            <div className="section-heading">Edit WE/PE Conditions</div>

            <WePeFormFields
              formData={formData}
              onFieldChange={handleFieldChange}
              onIsNewWePeChange={handleIsNewWePeChange}
              isFieldDisabled={isFieldDisabled}
              typeOfDocOptions={typeOfDocOptions}
              securityClassificationOptions={securityClassificationOptions}
              armServiceOptions={armServiceOptions}
              sponsorDirectorateOptions={sponsorDirectorateOptions}
              onApprovedUploadedSelect={handleApprovedUploadedSelect}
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

// Opened from the Search grid's View action on Approved records only.
// Unlike EditWePeModal (which intentionally clears every field except the
// locked identity ones, forcing conscious re-entry before a re-approval),
// View has no re-entry step at all - it just displays the record exactly
// as it's stored, via the same mapRecordToFormData used to seed the
// Capture form for a normal edit. Every field is force-disabled regardless
// of the page's usual guided unlock sequence, and there's no Save/Update
// action - this is read-only, full stop, with no path back into editing
// from this screen.
//
// Below the header fields, "View for Transport" shows every Approved
// record across the 4 Transport-related modules (Standard Authorisation,
// Transport Modification, Inc/Dec Notes, In Lieu) tied to this record's
// MISO WE/PE No - fetched fresh each time the popup opens, via each
// module's own search endpoint filtered to status=Approved.
function ViewWePeModal({ row, typeOfDocOptions, onClose }) {
  const formData = mapRecordToFormData(row);
  const misoWePeNo = row.miso_we_pe_no;

  const [relatedLoading, setRelatedLoading] = useState(true);
  const [relatedResults, setRelatedResults] = useState({
    standardAuth: [],
    transportMod: [],
    incDec: [],
    inLieu: [],
  });

  // Same "async function defined + invoked inside the effect" shape as the
  // lookups effect above (loadLookups) - keeps every setState call inside
  // that function rather than as a direct statement of the effect body.
  useEffect(() => {
    let cancelled = false;

    async function loadRelatedRecords() {
      if (!row?.id) {
        if (!cancelled) setRelatedLoading(false);
        return;
      }

      setRelatedLoading(true);
      const misoWePeId = row.id;
      const [standardAuth, transportMod, incDec, inLieu] = await Promise.allSettled([
        searchStandardAuth({ misoWePeId, status: "Approved" }),
        searchTransportModification({ misoWePeId, status: "Approved" }),
        searchIncDecNotes({ misoWePeId, status: "Approved" }),
        searchInLieu({ misoWePeId, status: "Approved" }),
      ]);
      if (cancelled) return;

      // A single module's search failing (e.g. a transient network error)
      // shouldn't blank out the other three - each falls back to an empty
      // list on its own rather than one failure aborting the whole popup.
      setRelatedResults({
        standardAuth: standardAuth.status === "fulfilled" ? standardAuth.value : [],
        transportMod: transportMod.status === "fulfilled" ? transportMod.value : [],
        incDec: incDec.status === "fulfilled" ? incDec.value : [],
        inLieu: inLieu.status === "fulfilled" ? inLieu.value : [],
      });
      setRelatedLoading(false);
    }

    loadRelatedRecords();
    return () => {
      cancelled = true;
    };
  }, [misoWePeNo]);

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-card view-transport-modal-card" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close-icon" title="Close" onClick={onClose}>
          <X size={18} />
        </button>

        <h2 className="page-title">VIEW FOR TRANSPORT</h2>
        <p className="page-subtitle">{`RECORD #${row.id} - APPROVED`}</p>

        {/* Only these 3 fields, per spec - not the full WePeFormFields set
            (Approved Uploaded WE/PE No, Effective From/To, Security
            Classification, etc.) that EditWePeModal/the Capture form use. */}
        <div className="form-grid">
          <div className="form-field full-width">
            <label>Type of Document</label>
            <div className="radio-group">
              {typeOfDocOptions.map((option) => (
                <label key={option.id} className="radio-option">
                  <input
                    type="radio"
                    name="viewTypeOfDoc"
                    disabled
                    readOnly
                    checked={formData.typeOfDoc === option.unique_code}
                  />
                  <span>{option.unique_code}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="form-field">
            <label>MISO WE/PE No</label>
            <input type="text" disabled readOnly value={formData.misoWePeNo} />
          </div>

          <div className="form-field">
            <label>Document Title</label>
            <input type="text" disabled readOnly value={formData.wePeTitle} />
          </div>
        </div>

        <div className="view-transport-related-sections">
          {relatedLoading ? (
            <p className="field-hint">Loading related Transport records...</p>
          ) : (
            VIEW_RELATED_SECTIONS.map((section) => (
              <div className="view-transport-related-section" key={section.key}>
                <h3 className="section-heading">{section.title}</h3>
                <SearchResultsTable
                  results={relatedResults[section.key]}
                  columns={section.columns}
                  hideActionColumn
                  searched
                />
              </div>
            ))
          )}
        </div>

        <div className="form-actions">
          <button className="btn btn-outline" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}



function CaptureTitle() {
  // Tab is driven by the URL (/capture-title/:tab) instead of plain local
  // state, so each tab is a real, shareable/back-button-able location - an
  // invalid or missing :tab (e.g. someone hits the bare /capture-title
  // path directly, or types a bogus tab name) falls back to "capture" and
  // the effect below replaces the URL to match.
  const CAPTURE_TITLE_TABS = ["capture", "search"];
  const { tab } = useParams();
  const navigate = useNavigate();
  const activeTab = CAPTURE_TITLE_TABS.includes(tab) ? tab : "capture";
  const setActiveTab = (nextTab) => navigate(`/capture-title/${nextTab}`);

  useEffect(() => {
    if (tab !== activeTab) {
      navigate(`/capture-title/${activeTab}`, { replace: true });
    }
  }, [tab, activeTab, navigate]);
  const [formData, setFormData] = useState(initialFormState);
  const [searchData, setSearchData] = useState(initialSearchState);
  // The Status filter's *committed* value - only updated when a Search tab
  // search actually runs (Search button, or the auto-refresh that other
  // field changes trigger). The Search tab's grid (columns, Action column
  // visibility, and per-status action buttons) reads this instead of the
  // live searchData.status, so flipping the Status dropdown alone never
  // changes what's on screen - the still-displayed old results keep their
  // old columns/actions until Search is clicked and this is updated.
  const [searchAppliedStatus, setSearchAppliedStatus] = useState(initialSearchState.status);
  const [captureResults, setCaptureResults] = useState([]);
  const [searchResults, setSearchResults] = useState([]);
  const [captureSearched, setCaptureSearched] = useState(false);
  const [searchSearched, setSearchSearched] = useState(false);
  const [toastMessage, setToastMessage] = useState("");
  const [toastVisible, setToastVisible] = useState(false);
  const [formMode, setFormMode] = useState("create"); // "create" | "edit"
  const [saving, setSaving] = useState(false);
  const [editModalRow, setEditModalRow] = useState(null);
  // Read-only View popup for Approved records (Search grid's Action column
  // shows View instead of Edit/Delete once a record is Approved).
  const [viewModalRow, setViewModalRow] = useState(null);
  const [rejectModalRecordId, setRejectModalRecordId] = useState(null);
  const [approveModalRecord, setApproveModalRecord] = useState(null);
  const [approving, setApproving] = useState(false);
  // Delete used to go through the browser's native window.confirm() while
  // Approve used a custom modal - two different confirmation UIs for
  // basically the same "are you sure" question. This brings Delete onto
  // the same ConfirmModal used for Approve, for a consistent alert UI
  // across every grid action.
  const [deleteModalRow, setDeleteModalRow] = useState(null);
  const [deleting, setDeleting] = useState(false);

  // Clear all entries and search results automatically whenever switching tabs
  useEffect(() => {
    setFormData(initialFormState);
    setFormMode("create");
    setCaptureResults([]);
    setCaptureSearched(false);
    setSearchData(initialSearchState);
    setSearchAppliedStatus(initialSearchState.status);
    setSearchResults([]);
    setSearchSearched(false);
    setToastVisible(false);
  }, [activeTab]);

  // Seeded with the WE/PE/FE/GSL fallback immediately (not []) so the Type
  // of Document radio group renders on the very first paint on both the
  // Capture and Search screens - it never has to wait on the lookup fetch
  // below to resolve before showing anything. If that fetch succeeds, its
  // real DB values simply replace this seed afterwards.
  const [typeOfDocOptions, setTypeOfDocOptions] = useState([
    { id: "fallback-0", unique_code: "WE" },
    { id: "fallback-1", unique_code: "PE" },
    { id: "fallback-2", unique_code: "FE" },
    { id: "fallback-3", unique_code: "GSL" },
  ]);
  const [securityClassificationOptions, setSecurityClassificationOptions] = useState([]);
  const [armServiceOptions, setArmServiceOptions] = useState([]);
  const [sponsorDirectorateOptions, setSponsorDirectorateOptions] = useState([]);
  const [lookupsLoading, setLookupsLoading] = useState(true);

  // Fallback options - used only if a domain isn't seeded in cue_tms_lookup
  // yet (or the domain id doesn't match), so a field is never left blank.
  const FALLBACK_OPTIONS = {
    TYPE_OF_DOC: ["WE", "PE", "FE", "GSL"],
    SECURITY_CLASSIFICATION: ["Restricted", "Confidential", "Secret", "Top Secret"],
    ARM_SERVICE: ["Army", "Navy", "Air Force"],
    SPONSOR_DIRECTORATE: ["Directorate A", "Directorate B", "Directorate C"],
  };

  const toOptionShape = (codes) => codes.map((code, index) => ({ id: `fallback-${index}`, unique_code: code }));

  useEffect(() => {
    let cancelled = false;

    async function loadLookup(domainId, setter) {
      try {
        const options = await getLookupOptions(domainId);
        if (cancelled) return;
        if (options && options.length > 0) {
          setter(options);
        } else {
          console.warn(`No rows found in cue_tms_lookup for domainid='${domainId}'. Using fallback options.`);
          setter(toOptionShape(FALLBACK_OPTIONS[domainId]));
        }
      } catch (error) {
        if (cancelled) return;
        console.error(`Failed to load lookup options for domain '${domainId}':`, error);
        setter(toOptionShape(FALLBACK_OPTIONS[domainId]));
        showToast(`Could not load "${domainId}" options from the server - showing defaults instead.`);
      }
    }

    async function loadLookups() {
      setLookupsLoading(true);
      await Promise.all([
        loadLookup("TYPE_OF_DOC", setTypeOfDocOptions),
        loadLookup("SECURITY_CLASSIFICATION", setSecurityClassificationOptions),
        loadLookup("ARM_SERVICE", setArmServiceOptions),
        loadLookup("SPONSOR_DIRECTORATE", setSponsorDirectorateOptions),
      ]);
      if (!cancelled) setLookupsLoading(false);
    }

    loadLookups();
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
        next.approvedUploadedWePeNo = "";
        next.misoWePeNo = "";
        next.wePeTitle = "";
        next.effectiveFrom = "";
        next.effectiveTo = "";
        next.supersededWePeNo = "";
        next.securityClassification = "";
        next.armService = "";
        next.sponsorDirectorate = "";
        next.remarks = "";
      } else if (field === "approvedUploadedWePeNo" && !value) {
        next.misoWePeNo = "";
        next.wePeTitle = "";
        next.securityClassification = "";
        next.armService = "";
        next.sponsorDirectorate = "";
        next.remarks = "";
        if (formMode !== "edit") {
          next.effectiveFrom = "";
          next.effectiveTo = "";
        }
      } else if (field === "misoWePeNo" && !value) {
        next.wePeTitle = "";
        if (formMode !== "edit") {
          next.effectiveFrom = "";
          next.effectiveTo = "";
        }
      }
      return next;
    });
  };

  const handleIsNewWePeChange = (option) => {
    setFormData((prev) => ({
      ...prev,
      isNewWePe: option,
      supersededWePeNo: option === "Yes" ? "" : prev.supersededWePeNo,
    }));
  };

  const handleApprovedUploadedSelect = (opt) => {
    handleChange("approvedUploadedWePeNo", opt.uploaded_we_pe_no);
    if (opt.we_pe_title) {
      handleChange("wePeTitle", opt.we_pe_title);
      handleChange("securityClassification", opt.security_classification || "");
      handleChange("armService", opt.arm_service || "");
      handleChange("sponsorDirectorate", opt.sponsor_directorate || "");
      handleChange("effectiveFrom", toDDMMYY(opt.effective_from));
      handleChange("effectiveTo", toDDMMYY(opt.effective_to));
    }
    // Effective From/To are editable by hand while editing an existing
    // record, so re-selecting Approved Uploaded No during Edit doesn't
    // overwrite dates the user may have already changed - only auto-fill
    // them from this selection when creating new.
    if (formMode !== "edit") {
      handleChange("effectiveFrom", toDDMMYY(opt.effective_from));
      handleChange("effectiveTo", toDDMMYY(opt.effective_to));
    }
  };

  const handleSearchChange = (field, value) => {
    setSearchData((prev) => {
      const next = { ...prev, [field]: value };
      if (field === "misoWePeNo" && !value) {
        next.wePeTitle = "";
      }
      if (field === "wePeTitle" && !value) {
        next.misoWePeNo = "";
      }
      return next;
    });
  };

  const resetFormToCreate = () => {
    setFormData(initialFormState);
    setFormMode("create");
  };

  const handleClear = () => {
    resetFormToCreate();
    setCaptureResults([]);
    setCaptureSearched(false);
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
    const base = [
      "typeOfDoc",
      "approvedUploadedWePeNo",
      "misoWePeNo",
      "isNewWePe",
      "wePeTitle",
      "effectiveFrom",
      "effectiveTo",
      "securityClassification",
      "armService",
      "sponsorDirectorate",
    ];
    if (formData.isNewWePe === "No") {
      base.push("supersededWePeNo");
    }
    return base;
  };

  // Builds a grid-shaped row (same keys as GET /capture-title/{id})
  // straight from the form, so the just-saved/updated record can always be
  // shown even if the follow-up refresh call below fails for some reason.
  const buildDisplayRecordFromForm = (id) => ({
    id,
    type_of_doc: formData.typeOfDoc,
    uploaded_we_pe_no: formData.approvedUploadedWePeNo,
    miso_we_pe_no: formData.misoWePeNo,
    is_new_we_pe: formData.isNewWePe === "Yes" ? 1 : 0,
    superseded_we_pe_no: formData.supersededWePeNo,
    we_pe_title: formData.wePeTitle,
    effective_from: formData.effectiveFrom,
    effective_to: formData.effectiveTo,
    security_classification: formData.securityClassification,
    arm_service: formData.armService,
    sponsor_directorate: formData.sponsorDirectorate,
    remarks: formData.remarks,
    status: "Pending",
  });

  const handleSave = async () => {
    const missingFields = getRequiredFields().filter((field) => !formData[field]);
    if (missingFields.length > 0) {
      const missingLabels = missingFields.map((field) => fieldLabels[field] || field).join(", ");
      showToast(`Please fill all required fields before saving: ${missingLabels}`);
      return;
    }

    setSaving(true);
    try {
      const savedId = (await saveCaptureTitle(formData)).id;

      // The save/update call above already succeeded, so the record is
      // safely in the DB at this point. Everything below is just trying
      // to refresh the grid with the server's view of the record - if it
      // fails (e.g. a column mismatch on the live table), fall back to
      // what was submitted instead of reporting the save itself as failed.
      let savedRecord = buildDisplayRecordFromForm(savedId);
      try {
        savedRecord = await getCaptureTitleById(savedId);
      } catch (fetchError) {
        console.error("Failed to refresh saved record, showing submitted values instead:", fetchError);
      }

      setCaptureResults((prev) => [savedRecord, ...prev.filter((r) => r.id !== savedRecord.id)]);
      setCaptureSearched(false);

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

  // Both the Capture tab's own search and the Search tab's search (manual
  // click + debounced auto-search) share runSearch. Without a sequence
  // guard, a slower-resolving older request can resolve AFTER a newer one
  // and silently overwrite correct/fresh results with stale ones (or an
  // empty array), which looks exactly like "the search doesn't work" even
  // though the query and data are both fine. Each grid gets its own
  // counter so only the response to the most recently issued request for
  // that grid is ever applied.
  const searchRequestSeq = useRef({ capture: 0, search: 0 });

  const runSearch = async (filters, setResultsFn, setSearchedFn, seqKey) => {
    const mySeq = ++searchRequestSeq.current[seqKey];
    try {
      let results = await searchCaptureTitles(filters);
      if (searchRequestSeq.current[seqKey] !== mySeq) return; // a newer search superseded this one
      if (seqKey === "capture") {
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

  const isCaptureSearchEnabled = Boolean(formData.typeOfDoc);

  const isSearchTabSearchEnabled = Boolean(searchData.typeOfDoc);

  const handleCaptureSearch = () => {
    runSearch(
      {
        typeOfDoc: formData.typeOfDoc,
        misoWePeNo: formData.misoWePeNo,
        wePeTitle: formData.wePeTitle,
        securityClassification: formData.securityClassification,
        armService: formData.armService,
        sponsorDirectorate: formData.sponsorDirectorate,
        status: null,
      },
      setCaptureResults,
      setCaptureSearched,
      "capture"
    );
  };

  const handleSearchSubmit = () => {
    if (!searchData.typeOfDoc) {
      showToast("Please select Type of Document before searching.");
      return;
    }
    setSearchAppliedStatus(searchData.status);
    runSearch(searchData, setSearchResults, setSearchSearched, "search");
  };

  // Auto-search effect for Search tab: once the user triggers the first
  // search by clicking the Search button (searchSearched becomes true),
  // any further change to any search form filter re-runs the search
  // automatically. Clear (handleSearchClear) turns it off by resetting
  // searchSearched to false.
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
    searchData.uploadedWePeNo,
    searchData.securityClassification,
    searchData.armService,
    searchData.sponsorDirectorate,
    searchData.status,
    searchSearched,
  ]);




  const handleOpenDeleteModal = (row) => setDeleteModalRow(row);
  const handleCloseDeleteModal = () => setDeleteModalRow(null);

  const handleConfirmDelete = async () => {
    const row = deleteModalRow;
    if (!row) return;
    setDeleting(true);
    try {
      await deleteCaptureTitleRecord(row.id);
      setCaptureResults((prev) => prev.filter((r) => r.id !== row.id));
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

  // Approve/reject/edit can move a record out of whatever status the
  // Search grid is currently filtered by - drop it from the visible
  // list in that case, otherwise just refresh it in place.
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

  // copyData/modules are only meaningful when approveModalRecord supersedes
  // another MISO (ApproveConfirmModal's "Copy Data?" prompt) - for a normal
  // MISO approval they're passed through as false/[] and the backend
  // ignores them.
  const handleConfirmApprove = async (copyData = false, modules = []) => {
    const row = approveModalRecord;
    if (!row?.id) return;
    setApproving(true);
    try {
      await approveCaptureTitle(row.id, { copyData, modules });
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
    await rejectCaptureTitle(id, payload);
    showToast("Record rejected successfully");
    applyStatusChangeToSearchResults(id, { status: "Rejected", reject_type: payload.reject_type, reject_reason: payload.reject_reason });
    setCaptureResults((prev) => {
      const existing = prev.find((r) => r.id === id);
      if (!existing) return prev;
      const updatedRecord = { ...existing, status: "Rejected", reject_type: payload.reject_type, reject_reason: payload.reject_reason };
      return [updatedRecord, ...prev.filter((r) => r.id !== id)];
    });
  };

  const handleOpenEditModal = (row) => setEditModalRow(row);
  const handleCloseEditModal = () => setEditModalRow(null);

  const handleOpenViewModal = (row) => setViewModalRow(row);
  const handleCloseViewModal = () => setViewModalRow(null);


  // Used by the Capture tab's own inline grid only (see
  // renderSearchStatusActions below for the Search tab's grid, which uses
  // a different, filter-driven rule). Here the displayed actions are
  // driven purely by the row's own actual DB status (compared
  // case-insensitively), never by its position in the list.
  // Used by the Capture tab's own inline grid only.
  //   Approved -> "Approved" badge + View (read-only)
  //   Pending  -> Edit
  const makeRenderRowActions = ({ onEdit }) => (row) => {
    if (normalizeStatus(row.status) === "approved") {
      return (
        <div className="action-icons">
          <button className="action-icon-btn action-view" title="View" onClick={() => handleOpenViewModal(row)}>
            <Eye size={15} />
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

    // "All" (or any other/unexpected filter value) - no action buttons.
    return <div className="action-icons" />;
  };

  const handleModalUpdated = (updatedRecord) => {
    // Editing resets the record to Pending on the server - reflect that here.
    applyStatusChangeToSearchResults(updatedRecord.id, updatedRecord);
    setCaptureResults((prev) => prev.map((r) => (r.id === updatedRecord.id ? updatedRecord : r)));
  };

  const handlePrint = () => {
    if (searchResults.length === 0) return;

    const headerHtml = SEARCH_GRID_COLUMNS.map(([label]) => `<th>${label}</th>`).join("");
    const rowsHtml = searchResults
      .map(
        (row, index) =>
          `<tr>${SEARCH_GRID_COLUMNS.map(([, getValue]) => `<td>${getValue(row, index)}</td>`).join("")}</tr>`
      )
      .join("");

    printHtml(`
      <html>
        <head>
          <title>Search WE/PE Titles</title>
          <style>
            body { font-family: Arial, sans-serif; padding: 20px; }
            h1 { font-size: 18px; color: #14568c; text-align: center; margin-bottom: 16px; }
            table { width: 100%; border-collapse: collapse; }
            th, td { border: 1px solid #cbd5e1; padding: 6px 8px; font-size: 11px; text-align: left; }
            th { background-color: #f1f5f9; text-transform: uppercase; }
          </style>
        </head>
        <body>
          <h1>Search WE/PE Titles</h1>
          <table>
            <thead><tr>${headerHtml}</tr></thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </body>
      </html>
    `);
  };

  const fieldOrder =
    formData.isNewWePe === "No"
      ? [
        "typeOfDoc",
        "approvedUploadedWePeNo",
        "misoWePeNo",
        "isNewWePe",
        "supersededWePeNo",
        "wePeTitle",
        "securityClassification",
        "armService",
        "sponsorDirectorate",
        "remarks",
      ]
      : [
        "typeOfDoc",
        "approvedUploadedWePeNo",
        "misoWePeNo",
        "isNewWePe",
        "wePeTitle",
        "securityClassification",
        "armService",
        "sponsorDirectorate",
        "remarks",
      ];

  const isUnlocked = (fieldKey) => {
    // Editing an existing record - every field is already valid,
    // so skip the guided step-by-step unlocking used for new entries.
    if (formMode !== "create") return true;
    return isFieldUnlocked(fieldKey, formData, fieldOrder);
  };

  // Create mode: Effective From/To are always auto-fetched from the
  // selected MISO record and never directly editable, regardless of the
  // guided unlock sequence below.
  const isFieldDisabled = (fieldKey) => {
    if (fieldKey === "effectiveFrom" || fieldKey === "effectiveTo") return true;
    return !isUnlocked(fieldKey);
  };

  // Letter No and Error Correction only ever have values on
  // Rejected records (reject_letter_no/reject_remarks), so they're not
  // shown at all while the Search tab's last-run search was filtered to
  // Pending - the Capture tab's own grid (no Status filter) always shows
  // the full column set. Reads searchAppliedStatus (the committed value),
  // not the live searchData.status, so the column set only changes once
  // Search is clicked - not the instant the dropdown is changed.
  const searchTabColumns =
    searchAppliedStatus === "Rejected"
      ? SEARCH_GRID_REJECTED_COLUMNS
      : SEARCH_GRID_BASE_COLUMNS;

  return (
    <div className="capture-title-page">
      <Toast message={toastMessage} visible={toastVisible} />

      {editModalRow && (
        <EditWePeModal
          row={editModalRow}
          typeOfDocOptions={typeOfDocOptions}
          securityClassificationOptions={securityClassificationOptions}
          armServiceOptions={armServiceOptions}
          sponsorDirectorateOptions={sponsorDirectorateOptions}
          onClose={handleCloseEditModal}
          onUpdated={handleModalUpdated}
          showToast={showToast}
        />
      )}

      {viewModalRow && (
        <ViewWePeModal
          row={viewModalRow}
          typeOfDocOptions={typeOfDocOptions}
          onClose={handleCloseViewModal}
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
          {activeTab === "capture" ? (
            <>
              <h2 className="page-title">CAPTURE WE/PE TITLE</h2>
            </>
          ) : (
            <>
              <h2 className="page-title">SEARCH WE/PE TITLES</h2>
            </>
          )}
        </div>
        <div className="tab-toggle">
          <button
            className={"tab-toggle-btn" + (activeTab === "capture" ? " active" : "")}
            onClick={() => setActiveTab("capture")}
          >
            Capture
          </button>
          <button
            className={"tab-toggle-btn" + (activeTab === "search" ? " active" : "")}
            onClick={() => setActiveTab("search")}
          >Search</button>
        </div>
      </div>

      {activeTab === "capture" ? (
        <>
          <div className="capture-form-card">
            <WePeFormFields
              formData={formData}
              onFieldChange={handleChange}
              onIsNewWePeChange={handleIsNewWePeChange}
              isFieldDisabled={isFieldDisabled}
              typeOfDocOptions={typeOfDocOptions}
              securityClassificationOptions={securityClassificationOptions}
              armServiceOptions={armServiceOptions}
              sponsorDirectorateOptions={sponsorDirectorateOptions}
              onApprovedUploadedSelect={handleApprovedUploadedSelect}
              lookupsLoading={lookupsLoading}
            />

            <div className="form-actions">
              <button className="btn btn-outline" onClick={handleClear}>
                {formMode === "edit" ? "Cancel" : "Clear"}
              </button>
              <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
                {saving ? "Saving..." : "Save"}
              </button>
              {formMode === "create" && (
                <button
                  className="btn btn-outline"
                  disabled={!isCaptureSearchEnabled}
                  onClick={handleCaptureSearch}
                >Search</button>
              )}
            </div>
          </div>

          {formMode === "create" && (captureSearched || captureResults.length > 0) && (
            <div className="capture-search-results">
              <SearchResultsTable
                results={captureResults}
                columns={CAPTURE_TAB_COLUMNS}
                onDelete={handleOpenDeleteModal}
                onEdit={handleOpenEditModal}
                renderActions={makeRenderRowActions({
                  onEdit: handleOpenEditModal,
                })}
                searched={captureSearched}
                pageSize={5}
                hideQuickSearch={!captureSearched}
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
                  {typeOfDocOptions.map((option) => (
                    <label key={option.id} className="radio-option">
                      <input
                        type="radio"
                        name="searchTypeOfDoc"
                        checked={searchData.typeOfDoc === option.unique_code}
                        onChange={() => handleSearchChange("typeOfDoc", option.unique_code)}
                      />
                      <span>{option.unique_code}</span>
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
                  fetchOptions={searchMisoWePeNoDetailed}
                  optionLabelKey="miso_we_pe"
                  onSelect={(opt) => {
                    handleSearchChange("misoWePeNo", opt.miso_we_pe);
                    handleSearchChange("wePeTitle", opt.we_pe_title || "");
                  }}
                />
              </div>

              <div className="form-field">
                <label>WE/PE Title</label>
                <AsyncAutocompleteField
                  placeholder="Enter title"
                  value={searchData.wePeTitle}
                  onChange={(text) => handleSearchChange("wePeTitle", text)}
                  fetchOptions={searchWePeTitleDetailed}
                  optionLabelKey="we_pe_title"
                  onSelect={(opt) => {
                    handleSearchChange("wePeTitle", opt.we_pe_title);
                    handleSearchChange("misoWePeNo", opt.miso_we_pe || "");
                  }}
                  noMatchesLabel="No matching titles found"
                  debounceDelay={500}
                />
              </div>

              <div className="form-field">
                <label>Uploaded WE/PE No</label>
                <AsyncAutocompleteField
                  placeholder="Search"
                  value={searchData.uploadedWePeNo}
                  onChange={(text) => handleSearchChange("uploadedWePeNo", text)}
                  fetchOptions={searchUploadedWePeNoAnyStatus}
                  optionLabelKey="uploaded_we_pe_no"
                  onSelect={(opt) => handleSearchChange("uploadedWePeNo", opt.uploaded_we_pe_no)}
                />
              </div>

              <div className="form-field">
                <label>Security Classification</label>
                <CustomSelect
                  value={searchData.securityClassification}
                  onChange={(e) => handleSearchChange("securityClassification", e.target.value)}
                >
                  <option value="">SELECT</option>
                  {securityClassificationOptions.map((option) => (
                    <option key={option.id} value={option.unique_code}>
                      {option.unique_code}
                    </option>
                  ))}
                </CustomSelect>
              </div>

              <div className="form-field">
                <label>Arm/Service</label>
                <CustomSelect
                  value={searchData.armService}
                  onChange={(e) => handleSearchChange("armService", e.target.value)}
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
                  value={searchData.sponsorDirectorate}
                  onChange={(e) => handleSearchChange("sponsorDirectorate", e.target.value)}
                >
                  <option value="">SELECT</option>
                  {sponsorDirectorateOptions.map((option) => (
                    <option key={option.id} value={option.unique_code}>
                      {option.unique_code}
                    </option>
                  ))}
                </CustomSelect>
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
          module="captureTitle"
          record={approveModalRecord}
          saving={approving}
          onConfirm={handleConfirmApprove}
          onClose={handleCloseApproveModal}
        />
      )}
    </div>
  );
}

export default CaptureTitle;
