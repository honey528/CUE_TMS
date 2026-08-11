import { CheckCircle2, XCircle } from "lucide-react";
import "./Toast.css";

// 1. Success events pattern (Data saved, record deleted, unit linked/delinked, approved, updated, etc.)
const SUCCESS_PATTERN = /\b(saved|created|deleted|linked|delinked|approved|rejected|updated|reset|cleared|copied|vetted|success|successfully)\b/i;

// 2. Error, alert, warning, or validation failure pattern
const ERROR_PATTERN = /\b(fail|failed|error|unable|cannot|could not|invalid|missing|required|please|select|choose|fill|check|no record|no active|no change|nothing|already|exceed|exceeds|warning|alert|denied)\b/i;

function Toast({ message, visible, type }) {
  if (!visible || !message) return null;

  let isError = false;

  if (type === "error" || type === "danger" || type === "alert" || type === "warning") {
    isError = true;
  } else if (type === "success") {
    isError = false;
  } else {
    // If message contains alert/error/validation keywords (like 'required', 'please', 'failed', 'invalid', 'cannot', 'already'), force RED
    if (ERROR_PATTERN.test(message)) {
      isError = true;
    } else if (SUCCESS_PATTERN.test(message)) {
      isError = false;
    } else {
      // Default to red for alerts/informational messages where no success action occurred
      isError = true;
    }
  }

  const Icon = isError ? XCircle : CheckCircle2;

  return (
    <div className={"toast" + (isError ? " toast-error" : " toast-success")}>
      <Icon size={22} className="toast-icon" />
      <span className="toast-message">{message}</span>
    </div>
  );
}

export default Toast;
