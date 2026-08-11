/**
 * Validates edited form data against initial form data snapshot before update.
 *
 * Rules:
 * 1. When opening any saved record in Edit mode, all values (including Remarks) are auto-filled.
 * 2. If all fields remain unchanged -> return invalid ("UNCHANGED").
 * 3. If only Remarks field is modified -> return invalid ("ONLY_REMARKS_CHANGED").
 * 4. Update is allowed only when at least one non-Remarks field has changed compared to initial data.
 *
 * @param {Object} currentData - The live form data state.
 * @param {Object} initialData - The snapshot of form data when record was opened in edit mode.
 * @param {string} remarksKey - The key used for remarks (default: "remarks").
 * @returns {{ isValid: boolean, reason?: string, message?: string }}
 */
export function validateUpdateData(currentData, initialData, remarksKey = "remarks", ignoredKeys = ["baseAuthorisation"]) {
  if (!currentData || !initialData) {
    return { isValid: true };
  }

  const keys = Object.keys(initialData);
  let nonRemarksChanged = false;
  let remarksChanged = false;

  for (const key of keys) {
    if (Array.isArray(ignoredKeys) && ignoredKeys.includes(key)) {
      continue;
    }

    const currentVal = currentData[key] ?? "";
    const initialVal = initialData[key] ?? "";

    if (key === remarksKey) {
      if (String(currentVal).trim() !== String(initialVal).trim()) {
        remarksChanged = true;
      }
    } else {
      if (String(currentVal).trim() !== String(initialVal).trim()) {
        nonRemarksChanged = true;
      }
    }
  }

  if (!nonRemarksChanged && !remarksChanged) {
    return {
      isValid: false,
      reason: "UNCHANGED",
      message: "No changes detected. Update is allowed only when at least one field (other than Remarks) is changed.",
    };
  }

  if (!nonRemarksChanged && remarksChanged) {
    return {
      isValid: false,
      reason: "ONLY_REMARKS_CHANGED",
      message: "Only the Remarks field was modified. At least one field other than Remarks must be changed to update the record.",
    };
  }

  return { isValid: true };
}
