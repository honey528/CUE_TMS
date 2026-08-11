import { useState, useRef, useEffect } from "react";

function AsyncAutocompleteField({
  value,
  onChange,
  onSelect,
  fetchOptions,
  optionLabelKey,
  placeholder,
  disabled,
  noMatchesLabel = "No matches found",
  // Opt-in only (defaults to false, so every existing usage of this shared
  // component keeps its current behaviour unchanged): when true, focusing
  // the field while it's still empty fetches and shows the full unfiltered
  // option list (fetchOptions("")) instead of waiting for the user to type
  // a narrowing prefix first - for small, fully-scoped option sets (like
  // In-Lieu's Standard MCT No, scoped to one MISO WE/PE No) where "let me
  // just see everything available" is the expected browsing behaviour.
  showAllOnFocus = false,
  debounceDelay = 400,
}) {
  const [suggestions, setSuggestions] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [loading, setLoading] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const wrapperRef = useRef(null);
  const debounceRef = useRef(null);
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

  // Waits debounceDelay (default 400ms) after the user stops typing (or, for showAllOnFocus fields,
  // after focusing an empty field) before calling the backend, so we don't
  // fire a network request on every single keystroke.
  const runFetch = (text) => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      setLoading(true);
      try {
        const results = await fetchOptions(text);
        const sorted = Array.isArray(results)
          ? [...results].sort((a, b) => {
              const labelA = String(a[optionLabelKey] || "").toUpperCase();
              const labelB = String(b[optionLabelKey] || "").toUpperCase();
              return labelA.localeCompare(labelB);
            })
          : [];
        setSuggestions(sorted);
      } catch (err) {
        console.error("Autocomplete fetch failed:", err);
        setSuggestions([]);
      } finally {
        setLoading(false);
      }
    }, debounceDelay);
  };

  const handleInputChange = (text) => {
    onChange(text);
    setShowSuggestions(true);
    setHighlightedIndex(-1);

    if (!text && !showAllOnFocus) {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      setSuggestions([]);
      return;
    }

    runFetch(text);
  };

  const handleFocus = () => {
    if (value) {
      setShowSuggestions(true);
      return;
    }
    if (showAllOnFocus) {
      setShowSuggestions(true);
      runFetch("");
    }
  };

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
        onFocus={handleFocus}
        onKeyDown={handleKeyDown}
      />
      {showSuggestions && !disabled && (
        <ul className="autocomplete-suggestions">
          {loading && <li className="autocomplete-status">Searching...</li>}
          {!loading && suggestions.length === 0 && value && (
            <li className="autocomplete-status">{noMatchesLabel}</li>
          )}
          {!loading &&
            suggestions.map((opt, index) => (
              <li
                key={opt.id ?? index}
                ref={index === highlightedIndex ? activeItemRef : null}
                className={index === highlightedIndex ? "active" : undefined}
                onMouseEnter={() => setHighlightedIndex(index)}
                onClick={() => selectOption(opt)}
              >
                {String(opt[optionLabelKey] || "").toUpperCase()}
              </li>
            ))}
        </ul>
      )}
    </div>
  );
}

export default AsyncAutocompleteField;
