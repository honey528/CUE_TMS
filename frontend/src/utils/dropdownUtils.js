/**
 * Utility to format dropdown options in UPPERCASE and sort them alphabetically (A-Z).
 * Preserves original option values / IDs while displaying uppercase labels.
 */
export function getSortedUppercaseOptions(options, labelKey = "unique_code", valueKey = "unique_code") {
  if (!Array.isArray(options)) return [];

  return [...options]
    .map((opt) => {
      if (typeof opt === "string") {
        return {
          raw: opt,
          value: opt,
          label: opt.toUpperCase(),
        };
      }
      const rawLabel = opt[labelKey] ?? opt.label ?? opt.name ?? opt.unique_code ?? "";
      const rawValue = opt[valueKey] !== undefined ? opt[valueKey] : (opt.value !== undefined ? opt.value : opt.unique_code);
      return {
        ...opt,
        raw: opt,
        value: rawValue,
        label: String(rawLabel).toUpperCase(),
      };
    })
    .sort((a, b) => a.label.localeCompare(b.label));
}
