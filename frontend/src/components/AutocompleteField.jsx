import { useState, useRef, useEffect } from "react";

// Synchronous autocomplete over a static local array (e.g. mock lookup
// data) - as opposed to AsyncAutocompleteField, which debounces calls to
// a backend search endpoint. Filters `options` client-side by whether
// `optionLabelKey` contains the typed text (case-insensitive).
//
// showAllOnFocus mirrors the same opt-in prop on AsyncAutocompleteField
// (defaults to false, so every existing usage keeps its current
// behaviour): when true, focusing the field while it's still empty shows
// the full unfiltered `options` list immediately, instead of showing
// nothing until the user starts typing.
function AutocompleteField({
  value,
  onChange,
  onSelect,
  options,
  optionLabelKey,
  placeholder,
  disabled,
  showAllOnFocus = false,
}) {
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const wrapperRef = useRef(null);
  const activeItemRef = useRef(null);

  // The suggestions list has a fixed max-height with overflow-y: auto, so
  // once there are more items than fit in that height, arrowing down past
  // the visible area moved the highlight but left the list scrolled where
  // it was - the highlighted option existed but was scrolled out of view.
  // This keeps the highlighted <li> scrolled into view on every arrow-key
  // move, same as a native <select>.
  useEffect(() => {
    if (activeItemRef.current && typeof activeItemRef.current.scrollIntoView === "function") {
      activeItemRef.current.scrollIntoView({ block: "nearest" });
    }
  }, [highlightedIndex]);

  useEffect(() => {
    function handleClickOutside(event) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target)) {
        setShowSuggestions(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleInputChange = (text) => {
    onChange(text);
    setShowSuggestions(true);
    setHighlightedIndex(-1);
  };

  const rawSuggestions = !value
    ? (showAllOnFocus ? options || [] : [])
    : (options || []).filter((opt) =>
        String(opt[optionLabelKey] ?? "")
          .toLowerCase()
          .includes(value.toLowerCase())
      );

  const suggestions = [...rawSuggestions].sort((a, b) => {
    const labelA = String(a[optionLabelKey] ?? "").toUpperCase();
    const labelB = String(b[optionLabelKey] ?? "").toUpperCase();
    return labelA.localeCompare(labelB);
  });

  const selectOption = (opt) => {
    onSelect(opt);
    setShowSuggestions(false);
    setHighlightedIndex(-1);
  };

  const handleKeyDown = (e) => {
    if (!showSuggestions || suggestions.length === 0) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev + 1) % suggestions.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1));
    } else if (e.key === "Enter") {
      if (highlightedIndex >= 0 && highlightedIndex < suggestions.length) {
        e.preventDefault();
        selectOption(suggestions[highlightedIndex]);
      }
    } else if (e.key === "Escape") {
      setShowSuggestions(false);
      setHighlightedIndex(-1);
    }
  };

  return (
    <div className="autocomplete-wrapper" ref={wrapperRef}>
      <input
        type="text"
        placeholder={placeholder}
        disabled={disabled}
        value={value}
        onChange={(e) => handleInputChange(e.target.value)}
        onFocus={() => (value || showAllOnFocus) && setShowSuggestions(true)}
        onKeyDown={handleKeyDown}
      />
      {showSuggestions && !disabled && (
        <ul className="autocomplete-suggestions">
          {suggestions.length === 0 && value && <li className="autocomplete-status">No matches found</li>}
          {suggestions.map((opt, index) => (
            <li
              key={opt.id ?? index}
              ref={index === highlightedIndex ? activeItemRef : null}
              className={index === highlightedIndex ? "active" : undefined}
              onMouseEnter={() => setHighlightedIndex(index)}
              onClick={() => selectOption(opt)}
            >
              {String(opt[optionLabelKey] ?? "").toUpperCase()}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default AutocompleteField;
