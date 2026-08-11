import { useState, useRef, useEffect } from "react";
import { Calendar, List, Hash, FileText, MessageSquare, Search, Save, Printer, XCircle, CheckCircle2, X, Pencil, Eye, Trash2 } from "lucide-react";
import Toast from "../components/Toast";
import AsyncAutocompleteField from "../components/AsyncAutocompleteField";
import { searchExistingWePe, saveCopyWePe } from "../services/copyWePeService";
import { searchMisoWePeNoDetailed, getLookupOptions } from "../services/captureTitleService";
import CustomSelect from "../components/CustomSelect";
import "./CaptureTitle.css";

// Fallback only - used if SECURITY_CLASSIFICATION isn't seeded in
// cue_tms_lookup yet, same convention as captureTitle.jsx's FALLBACK_OPTIONS.
const SECURITY_CLASSIFICATION_FALLBACK = ["Restricted", "Confidential", "Secret", "Top Secret"];

const initialFormState = {
  typeOfDoc: "",
  existingWePeNo: "",
  newWePeNo: "",
  approvedUploadedWePeNo: "",
  supersededWePeNo: "",
  wePeTitle: "",
  letterDate: "",
  effectiveFrom: "",
  effectiveTo: "",
  securityClassification: "",
};

// Results section shown below the form after Save - just the fields the
// user filled in for that one record, no Status/Action column at all (this
// page never shows an approve/reject/delete flow of its own).
const RESULT_COLUMNS = [
  ["Type", (row) => row.typeOfDoc || "NA"],
  ["Existing WE/PE No", (row) => row.existingWePeNo || "NA"],
  ["New WE/PE No", (row) => row.newWePeNo || "NA"],
  ["Approved Uploaded WE/PE No", (row) => row.approvedUploadedWePeNo || "NA"],
  ["Superseded WE/PE No", (row) => row.supersededWePeNo || "NA"],
  ["WE/PE Title", (row) => row.wePeTitle || "NA"],
  ["Security Classification", (row) => row.securityClassification || "NA"],
];

// letter_date comes back from the backend as "DD-MM-YYYY" (see
// search_existing_records) - reformatted to "DD/MM/YY" here to match the
// app-wide dd/mm/yy date display convention (see src/utils/dateFormat.js).
// This field is a plain masked text input rather than a native
// <input type="date"> specifically so it can show a 2-digit year - native
// date pickers always render a 4-digit year and can't be overridden.
function toDDMMYY(ddmmyyyy) {
  if (!ddmmyyyy) return "";
  const parts = ddmmyyyy.split("-");
  if (parts.length !== 3) return "";
  const [dd, mm, yyyy] = parts;
  return `${dd}/${mm}/${yyyy.slice(-2)}`;
}

// Auto-inserts "/" as the user types digits, capping at dd/mm/yy (6 digits
// total) - same masked-typing approach used for other free-text date
// fields in this app.
function formatLetterDateTyping(value) {
  const digits = value.replace(/\D/g, "").slice(0, 6);
  let out = digits.slice(0, 2);
  if (digits.length > 2) out += "/" + digits.slice(2, 4);
  if (digits.length > 4) out += "/" + digits.slice(4, 6);
  return out;
}

// The visible field is plain text (so it can show a 2-digit year), but the
// calendar glyph still needs to open a real, working date picker rather
// than sit there as decoration - these two convert between that text
// field's "dd/mm/yy" and the hidden native <input type="date">'s required
// "yyyy-mm-dd" so the two stay in sync in both directions.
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

// Letter Date is optional, but if something's been typed it has to be a
// real calendar date - the typing mask (formatLetterDateTyping) only
// inserts slashes and caps digit count, it never checks that e.g. the day
// is valid for that month (30 Feb, 31 Apr, ...). Round-tripping through a
// real Date catches those the same way a simple 1-31/1-12 range check
// wouldn't.
function isValidLetterDate(ddmmyy) {
  if (!ddmmyy) return true;
  const parts = ddmmyy.split("/");
  if (parts.length !== 3) return false;
  const [ddStr, mmStr, yyStr] = parts;
  if (ddStr.length !== 2 || mmStr.length !== 2 || yyStr.length !== 2) return false;
  const dd = Number(ddStr);
  const mm = Number(mmStr);
  const yy = Number(yyStr);
  if (!Number.isInteger(dd) || !Number.isInteger(mm) || !Number.isInteger(yy)) return false;
  if (mm < 1 || mm > 12) return false;
  if (dd < 1 || dd > 31) return false;
  const fullYear = 2000 + yy;
  const date = new Date(fullYear, mm - 1, dd);
  return date.getFullYear() === fullYear && date.getMonth() === mm - 1 && date.getDate() === dd;
}

function SavedResultsTable({ results }) {
  if (results.length === 0) return null;

  return (
    <div className="results-table-wrapper">
      <div className="results-table-scroll">
        <table className="results-table copy-wepe-results-table">
          <thead>
            <tr>
              <th>Ser No</th>
              {RESULT_COLUMNS.map(([label]) => (
                <th key={label}>{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {results.map((row, index) => (
              <tr key={index}>
                <td>{index + 1}</td>
                {RESULT_COLUMNS.map(([label, getValue]) => (
                  <td key={label}>{getValue(row)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function CopyWePe() {
  const [formData, setFormData] = useState(initialFormState);
  const [results, setResults] = useState([]);
  const [toastMessage, setToastMessage] = useState("");
  const [toastVisible, setToastVisible] = useState(false);
  // True once an Existing WE/PE No has actually been picked (via
  // onSelect) and its fields autofilled - locks AUTOFILL_LOCKED_FIELDS
  // until either Clear or editing Existing WE/PE No's text directly
  // unlocks them again (see handleChange below).
  const [autofillLocked, setAutofillLocked] = useState(false);
  const [securityClassificationOptions, setSecurityClassificationOptions] = useState(
    SECURITY_CLASSIFICATION_FALLBACK.map((code, index) => ({ id: `fallback-${index}`, unique_code: code }))
  );
  const letterDatePickerRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    async function loadSecurityClassificationOptions() {
      try {
        const options = await getLookupOptions("SECURITY_CLASSIFICATION");
        if (!cancelled && options && options.length > 0) {
          setSecurityClassificationOptions(options);
        }
      } catch (error) {
        console.error("Failed to load Security Classification options, keeping fallback:", error);
      }
    }
    loadSecurityClassificationOptions();
    return () => {
      cancelled = true;
    };
  }, []);

  const openLetterDatePicker = () => {
    const picker = letterDatePickerRef.current;
    if (!picker) return;
    if (typeof picker.showPicker === "function") {
      // Chromium/Safari: pops the native calendar right where the field is,
      // no extra library needed.
      picker.showPicker();
    } else {
      // Firefox and older browsers don't support showPicker() - focusing +
      // clicking the (invisible but real) date input is the next best way
      // to get its native picker to open.
      picker.focus();
      picker.click();
    }
  };

  const showToast = (message) => {
    setToastMessage(message);
    setToastVisible(true);
    setTimeout(() => setToastVisible(false), 3000);
  };

  const handleChange = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleClear = () => {
    setFormData(initialFormState);
    setResults([]);
  };

  const isFormComplete = () => Boolean(formData.typeOfDoc && formData.existingWePeNo && formData.newWePeNo);

  const handleSave = async () => {
    if (!isFormComplete()) {
      showToast("Please fill Type of Document, Existing WE/PE No, and New WE/PE No before saving");
      return;
    }
    if (formData.letterDate && !isValidLetterDate(formData.letterDate)) {
      showToast("Please enter a valid Letter Date (dd/mm/yy).");
      return;
    }

    try {
      const result = await saveCopyWePe(formData);
      showToast(result.message || "Data saved successfully");
      // The save endpoint only returns {id, message} - not the full record
      // - so the results section below is built directly from what's
      // already on screen (every field the user just filled in), matching
      // "show result section ... includes all the entries which i fill".
      setResults([{ ...formData }]);
      setFormData(initialFormState);
    } catch (error) {
      console.error("Save failed:", error);
      const backendMessage = error.response?.data?.detail;
      showToast(backendMessage || "Failed to save. Please try again.");
    }
  };

  return (
    <div className="capture-title-page">
      <Toast message={toastMessage} visible={toastVisible} />

      <div className="panel-head">
        <div className="panel-head__text">
          <h2 className="page-title">COPY WE/PE</h2>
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
            <label>Existing WE/PE No <span className="required">*</span></label>
            <AsyncAutocompleteField
              placeholder="Search"
              value={formData.existingWePeNo}
              onChange={(text) => handleChange("existingWePeNo", text)}
              fetchOptions={searchExistingWePe}
              optionLabelKey="existing_we_pe_no"
              onSelect={(opt) => {
                handleChange("existingWePeNo", opt.existing_we_pe_no);
                handleChange("approvedUploadedWePeNo", opt.uploaded_we_pe_no || "");
                handleChange("supersededWePeNo", opt.superseded_doc_no || "");
                handleChange("wePeTitle", opt.we_pe_title || "");
                handleChange("letterDate", toDDMMYY(opt.letter_date));
                handleChange("effectiveFrom", opt.effective_from || "");
                handleChange("effectiveTo", opt.effective_to || "");
                handleChange("securityClassification", opt.security_classification || "");
              }}
            />
          </div>

          <div className="form-field">
            <label>New WE/PE No <span className="required">*</span></label>
            <AsyncAutocompleteField
              placeholder="Search"
              value={formData.newWePeNo}
              onChange={(text) => handleChange("newWePeNo", text)}
              fetchOptions={searchMisoWePeNoDetailed}
              optionLabelKey="miso_we_pe"
              onSelect={(opt) => handleChange("newWePeNo", opt.miso_we_pe)}
              showAllOnFocus
            />
          </div>

          <div className="form-field">
            <label>Approved Uploaded WE/PE No</label>
            <input
              type="text"
              value={formData.approvedUploadedWePeNo}
              onChange={(e) => handleChange("approvedUploadedWePeNo", e.target.value)}
            />
          </div>

          <div className="form-field">
            <label>Superseded WE/PE No</label>
            <input
              type="text"
              value={formData.supersededWePeNo}
              onChange={(e) => handleChange("supersededWePeNo", e.target.value)}
            />
          </div>

          <div className="form-field">
            <label>WE/PE Title</label>
            <input
              type="text"
              value={formData.wePeTitle}
              onChange={(e) => handleChange("wePeTitle", e.target.value)}
            />
          </div>

          <div className="form-field">
            <label>Letter Date</label>
            <div className="date-field-wrapper">
              <input
                type="text"
                inputMode="numeric"
                placeholder="dd/mm/yy"
                maxLength={8}
                value={formData.letterDate}
                onChange={(e) => handleChange("letterDate", formatLetterDateTyping(e.target.value))}
              />
              <button
                type="button"
                className="date-field-icon-btn"
                onClick={openLetterDatePicker}
                aria-label="Open calendar"
                title="Open calendar"
              >
                <Calendar size={15} />
              </button>
              {/* Real native date input, kept functionally present but
                  visually hidden - it's what actually supplies the
                  calendar popup when the icon button above is clicked.
                  Kept in sync both ways with the visible dd/mm/yy field. */}
              <input
                type="date"
                ref={letterDatePickerRef}
                className="date-field-hidden-picker"
                value={ddmmyyToIso(formData.letterDate)}
                onChange={(e) => handleChange("letterDate", isoToDDMMYY(e.target.value))}
                tabIndex={-1}
                aria-hidden="true"
              />
            </div>
            {formData.letterDate && !isValidLetterDate(formData.letterDate) && (
              <span className="field-hint field-hint-error">Enter a valid date (dd/mm/yy)</span>
            )}
          </div>

          <div className="form-field">
            <label>Effective From</label>
            <input
              type="text"
              value={formData.effectiveFrom}
              onChange={(e) => handleChange("effectiveFrom", e.target.value)}
            />
          </div>

          <div className="form-field">
            <label>Effective To</label>
            <input
              type="text"
              value={formData.effectiveTo}
              onChange={(e) => handleChange("effectiveTo", e.target.value)}
            />
          </div>

          <div className="form-field">
            <label>Security Classification</label>
            <CustomSelect
              value={formData.securityClassification}
              onChange={(e) => handleChange("securityClassification", e.target.value)}
            >
              <option value="">SELECT</option>
              {securityClassificationOptions.map((option) => (
                <option key={option.id} value={option.unique_code}>
                  {option.unique_code}
                </option>
              ))}
            </CustomSelect>
          </div>

        </div>

        <div className="form-actions">
          <button className="btn btn-outline" onClick={handleClear}>Clear</button>
          <button className="btn btn-primary" onClick={handleSave}>Save</button>
        </div>

        <SavedResultsTable results={results} />
      </div>
    </div>
  );
}

export default CopyWePe;
