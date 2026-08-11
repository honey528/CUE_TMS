// Generic Yes/No confirmation popup, shared across modules (Capture WE/PE
// Title, Standard Authorisation, etc.) so every "are you sure?" prompt -
// Approve, Delete, or anything else - looks and behaves identically
// instead of some using this and others using the browser's native
// window.confirm().
function ConfirmModal({ title, message, confirmLabel, saving, onConfirm, onClose }) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-card modal-card-small" onClick={(e) => e.stopPropagation()}>
        <h2 className="page-title">{title}</h2>
        <p>{message}</p>
        <div className="modal-footer">
          <div className="modal-footer-left">
            <button className="btn btn-primary" onClick={onConfirm} disabled={saving}>
              {saving ? "Please wait..." : confirmLabel || "Confirm"}
            </button>
          </div>
          <button className="btn btn-outline" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}

export default ConfirmModal;
