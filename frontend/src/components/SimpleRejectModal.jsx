import { useState } from "react";

// A minimal Reject popup - just a required Remarks field - for modules
// whose table only has a single reject_remarks column (no separate
// Error/Amendment reason or Letter No, unlike Capture WE/PE Title's
// richer reject flow). Same modal chrome/validation pattern as Capture's
// RejectRemarksModal so the UX still feels consistent, just simpler.
function SimpleRejectModal({ recordId, onClose, onReject, showToast }) {
  const [remarks, setRemarks] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (!remarks.trim()) {
      showToast("Reject Remarks is required.");
      return;
    }

    setSaving(true);
    try {
      await onReject(recordId, remarks);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-card modal-card-small" onClick={(e) => e.stopPropagation()}>
        <h2 className="page-title">Reject Record</h2>

        <div className="form-field full-width">
          <label>
            Reject Remarks <span className="required">*</span>
          </label>
          <textarea
            placeholder="Enter reject remarks"
            rows={4}
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
          />
        </div>

        <div className="modal-footer">
          <div className="modal-footer-left">
            <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
              {saving ? "Saving..." : "Reject"}
            </button>
          </div>
          <button className="btn btn-outline" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}

export default SimpleRejectModal;
