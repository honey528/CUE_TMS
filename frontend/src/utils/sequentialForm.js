/**
 * Shared sequential form unlocking utility for CUE_TMS application.
 */

export function isSingleValueValid(val) {
  if (val === null || val === undefined) return false;
  if (typeof val === "string") return val.trim().length > 0;
  if (typeof val === "number") return !isNaN(val);
  if (typeof val === "boolean") return true;
  if (Array.isArray(val)) return val.length > 0;
  if (typeof val === "object") return Object.keys(val).length > 0;
  return Boolean(val);
}

/**
 * Checks whether a given field in the sequential form order is unlocked.
 *
 * @param {string} fieldKey - The field key being queried.
 * @param {Object} formData - Current form values.
 * @param {Array<string|Array<string>>} fieldOrder - Array of field keys or paired field key arrays.
 * @param {Object} [customValidators] - Optional object of key -> (val, formData) => boolean.
 * @returns {boolean} True if unlocked, false if disabled/locked.
 */
export function isFieldUnlocked(fieldKey, formData, fieldOrder, customValidators = {}) {
  if (!fieldKey || !fieldOrder || fieldOrder.length === 0) return true;

  let targetIndex = -1;
  for (let i = 0; i < fieldOrder.length; i++) {
    const item = fieldOrder[i];
    if (Array.isArray(item)) {
      if (item.includes(fieldKey)) {
        targetIndex = i;
        break;
      }
    } else if (item === fieldKey) {
      targetIndex = i;
      break;
    }
  }

  // First step or unlisted field is always enabled
  if (targetIndex <= 0) return true;

  // Check all preceding steps
  for (let i = 0; i < targetIndex; i++) {
    const step = fieldOrder[i];
    if (Array.isArray(step)) {
      const anyValid = step.some((k) => {
        const val = formData[k];
        return customValidators[k] ? customValidators[k](val, formData) : isSingleValueValid(val);
      });
      if (!anyValid) return false;
    } else {
      const val = formData[step];
      const isValid = customValidators[step] ? customValidators[step](val, formData) : isSingleValueValid(val);
      if (!isValid) return false;
    }
  }

  return true;
}
