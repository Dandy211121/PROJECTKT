import React, { useEffect, useId, useRef, useState } from "react";
import { Icon } from "./Icon.jsx";

export function Select({ v, on, opts, label }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const optionRefs = useRef([]);
  const listboxId = useId();
  const selectedIndex = opts.findIndex(([value]) => value === v);
  const selectedOption = opts[selectedIndex];

  useEffect(() => {
    if (!open) return undefined;
    const closeOutside = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    const closeOnEscape = (event) => {
      if (event.key === "Escape") {
        setOpen(false);
        rootRef.current?.querySelector(".app-select-trigger")?.focus();
      }
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    optionRefs.current[selectedIndex >= 0 ? selectedIndex : 0]?.focus();
  }, [open, selectedIndex]);

  const focusOption = (index) => {
    optionRefs.current[index]?.focus();
  };

  const handleTriggerKeyDown = (event) => {
    if (["ArrowDown", "ArrowUp", "Enter", " "].includes(event.key)) {
      event.preventDefault();
      setOpen(true);
    }
  };

  const handleOptionKeyDown = (event, index) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      focusOption((index + 1) % opts.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      focusOption((index - 1 + opts.length) % opts.length);
    } else if (event.key === "Home") {
      event.preventDefault();
      focusOption(0);
    } else if (event.key === "End") {
      event.preventDefault();
      focusOption(opts.length - 1);
    }
  };

  return (
    <div className={`app-select${open ? " is-open" : ""}`} ref={rootRef}>
      <button
        className="app-select-trigger"
        type="button"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        onClick={() => setOpen((current) => !current)}
        onKeyDown={handleTriggerKeyDown}
      >
        <span>{selectedOption?.[1] ?? ""}</span>
        <Icon n="chev" s={16} />
      </button>
      <div
        id={listboxId}
        className={`menu app-select-menu${open ? " is-open" : ""}`}
        role="listbox"
        aria-label={label}
        aria-hidden={!open}
      >
        {opts.map(([value, optionLabel], index) => (
          <button
            key={value}
            ref={(element) => { optionRefs.current[index] = element; }}
            className={`app-select-option${value === v ? " is-selected" : ""}`}
            type="button"
            role="option"
            aria-selected={value === v}
            tabIndex={-1}
            onClick={() => {
              on(value);
              setOpen(false);
              rootRef.current?.querySelector(".app-select-trigger")?.focus();
            }}
            onKeyDown={(event) => handleOptionKeyDown(event, index)}
          >
            {optionLabel}
          </button>
        ))}
      </div>
    </div>
  );
}
