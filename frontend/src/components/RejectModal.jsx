import React, { useState } from "react";
import CustomSelect from "./CustomSelect";

const REJECT_TYPE_OPTIONS = ["AMENDMENT", "OTHERS", "TYPING ERROR"];

function RejectModal({ recordId, onClose, onRejected, showToast }) {
  const [rejectType, setRejectType] = useState("");
  const [rejectRemarks, setRejectRemarks] = useState("");
  const [saving, setSaving] = useState(false);

  const handleTypeChange = (e) => {
    const val = e.target.value;
    setRejectType(val);
    if (val !== "OTHERS") {
      setRejectRemarks("");
    }
  };

  const handleSubmit = async () => {
    if (!rejectType) {
      showToast("Reject Type is required.");
      return;
    }

    if (rejectType === "OTHERS" && !rejectRemarks.trim()) {
      showToast("Reject Remarks is required when Reject Type is OTHERS.");
      return;
    }

    const payload = {
      reject_type: rejectType,
      reject_reason: rejectType === "OTHERS" ? rejectRemarks.trim() : null,
    };

    setSaving(true);
    try {
      await onRejected(recordId, payload);
      onClose();
    } catch (error) {
      console.error("Reject failed:", error);
      const backendMessage = error.response?.data?.detail;
      showToast(backendMessage || "Failed to reject record. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-card modal-card-small" onClick={(e) => e.stopPropagation()}>
        <h2 className="page-title">REJECT RECORD</h2>

        <div className="form-field full-width" style={{ marginBottom: "18px" }}>
          <label>
            Reject Type <span className="required">*</span>
          </label>
          <CustomSelect value={rejectType} onChange={handleTypeChange}>
            <option value="">SELECT</option>
            {REJECT_TYPE_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </CustomSelect>
        </div>

        {rejectType === "OTHERS" && (
          <div className="form-field full-width" style={{ marginBottom: "18px" }}>
            <label>
              Reject Remarks <span className="required">*</span>
            </label>
            <textarea
              placeholder="Enter rejection remarks..."
              rows={4}
              value={rejectRemarks}
              onChange={(e) => setRejectRemarks(e.target.value)}
            />
          </div>
        )}

        <div className="modal-footer">
          <div className="modal-footer-left">
            <button className="btn btn-primary" onClick={handleSubmit} disabled={saving} style={{ backgroundColor: "#dc2626", borderColor: "#dc2626" }}>
              {saving ? "Rejecting..." : "Reject"}
            </button>
          </div>
          <button className="btn btn-outline" onClick={onClose} disabled={saving}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

export default RejectModal;
