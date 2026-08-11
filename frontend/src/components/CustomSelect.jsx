import { useState, useRef, useEffect, useCallback } from "react";
import React from "react";
import ReactDOM from "react-dom";

/**
 * CustomSelect — drop-in replacement for native <select> that ALWAYS opens
 * its menu DOWNWARD and is NEVER clipped by parent overflow:hidden containers.
 *
 * Uses position:fixed + getBoundingClientRect() so the menu is rendered in a
 * React portal at the document root — completely outside every scroll/overflow
 * ancestor.
 *
 * Props mirror native <select>:
 *   value      — currently selected value (controlled)
 *   onChange   — called with a synthetic-like event: { target: { value } }
 *   disabled   — disables the control
 *   children   — <option> elements (same JSX as before)
 *   className  — extra class on the wrapper (optional)
 *   id         — forwarded to the wrapper for label association (optional)
 */
function CustomSelect({ value, onChange, disabled, children, className = "", id }) {
  const [open, setOpen] = useState(false);
  const [menuStyle, setMenuStyle] = useState({});
  const triggerRef = useRef(null);

  // Parse all <option> children (static + .map() + fragments)
  const options = parseOptions(children);
  const selectedOption = options.find((o) => String(o.value) === String(value ?? ""));
  const displayLabel = selectedOption ? selectedOption.label : "";

  /** Compute and store fixed position from trigger's bounding rect */
  const calcMenu = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    setMenuStyle({
      position: "fixed",
      top: rect.bottom + 4,
      left: rect.left,
      width: rect.width,
      zIndex: 99999,
    });
  }, []);

  const openMenu = () => {
    if (disabled) return;
    calcMenu();
    setOpen(true);
  };

  const closeMenu = () => setOpen(false);

  // Recalculate position on scroll / resize so it tracks the trigger
  useEffect(() => {
    if (!open) return;
    const update = () => calcMenu();
    window.addEventListener("scroll", update, true);
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update, true);
      window.removeEventListener("resize", update);
    };
  }, [open, calcMenu]);

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    const handleClick = (e) => {
      // Close if click is outside both the trigger and the portal menu
      const menu = document.getElementById("__custom-select-portal__");
      if (
        triggerRef.current && !triggerRef.current.contains(e.target) &&
        menu && !menu.contains(e.target)
      ) {
        closeMenu();
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [open]);

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const handleKey = (e) => { if (e.key === "Escape") closeMenu(); };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [open]);

  const handleSelect = (optValue) => {
    closeMenu();
    if (onChange) onChange({ target: { value: optValue } });
  };

  // Portal target — one shared div at document.body
  const portalTarget = getPortalTarget();

  const menu = open && !disabled
    ? ReactDOM.createPortal(
        <ul
          className="custom-select-menu"
          role="listbox"
          style={menuStyle}
          id="__custom-select-portal__"
        >
          {options.map((opt) => (
            <li
              key={String(opt.value)}
              role="option"
              aria-selected={String(opt.value) === String(value ?? "")}
              className={[
                "custom-select-option",
                String(opt.value) === String(value ?? "") ? "custom-select-option-selected" : "",
                opt.disabled ? "custom-select-option-disabled" : "",
              ].filter(Boolean).join(" ")}
              onMouseDown={(e) => {
                e.preventDefault();
                if (!opt.disabled) handleSelect(opt.value);
              }}
            >
              {opt.label}
            </li>
          ))}
        </ul>,
        portalTarget
      )
    : null;

  return (
    <div
      className={[
        "custom-select-wrapper",
        disabled ? "custom-select-disabled" : "",
        className,
      ].filter(Boolean).join(" ")}
      id={id}
    >
      {/* Trigger button */}
      <button
        ref={triggerRef}
        type="button"
        className={[
          "custom-select-trigger",
          open ? "custom-select-open" : "",
          disabled ? "custom-select-trigger-disabled" : "",
        ].filter(Boolean).join(" ")}
        onClick={open ? closeMenu : openMenu}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className="custom-select-value">{displayLabel || "\u00A0"}</span>
        <span className="custom-select-arrow" aria-hidden="true">
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
            <path
              d="M2 4L6 8L10 4"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
      </button>

      {/* Portal menu — rendered at document.body, escapes all overflow:hidden */}
      {menu}
    </div>
  );
}

/** Get or create a persistent portal container at the end of <body> */
function getPortalTarget() {
  let el = document.getElementById("custom-select-portal-root");
  if (!el) {
    el = document.createElement("div");
    el.id = "custom-select-portal-root";
    document.body.appendChild(el);
  }
  return el;
}

/**
 * Recursively parse React <option> children into { value, label, disabled }[]
 * Uses React.Children.toArray() which correctly handles:
 *  - Static <option> elements
 *  - Options generated via .map()
 *  - Nested arrays and fragments
 *  - Mixed static + dynamic children
 */
function parseOptions(children) {
  const result = [];
  const flat = React.Children.toArray(children);
  for (const child of flat) {
    if (!child || !child.type) continue;
    if (child.type === "option") {
      result.push({
        value: child.props.value ?? "",
        label: child.props.children ?? "",
        disabled: !!child.props.disabled,
      });
    } else if (child.type === "optgroup") {
      result.push(...parseOptions(child.props.children));
    }
  }
  return result;
}

export default CustomSelect;
