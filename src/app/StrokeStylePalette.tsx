import { useId, useRef, useState } from "react";

import type { StrokeStyle } from "../core/public";
import { strokeStyleShortcuts } from "./board/shortcuts/board-shortcuts";
import "./stroke-style-palette.css";

const options = strokeStyleShortcuts;
const defaultOption = options[0];

export function StrokeStylePalette({
  onChange,
  value,
}: {
  readonly onChange: (value: StrokeStyle) => void;
  readonly value: StrokeStyle | undefined;
}) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const selectedValue = value ?? defaultOption.style;
  const selectedOption =
    options.find((option) => option.style === selectedValue) ?? defaultOption;

  return (
    <fieldset
      className="stroke-style-palette"
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          event.preventDefault();
          setOpen(false);
          triggerRef.current?.focus();
        }
      }}
    >
      <legend>Стиль линии</legend>
      <div className="stroke-style-popover">
        <button
          aria-controls={menuId}
          aria-expanded={open}
          aria-haspopup="menu"
          aria-label={`Стиль линии: ${selectedOption.label}`}
          className="stroke-style-trigger"
          data-stroke-style={selectedOption.style}
          onClick={() => setOpen((current) => !current)}
          ref={triggerRef}
          type="button"
        >
          <span aria-hidden="true" className="stroke-style-preview" />
          <span>{selectedOption.label}</span>
          <span aria-hidden="true" className="stroke-style-chevron">
            ▾
          </span>
        </button>

        {open ? (
          <div
            aria-label="Стиль линии"
            className="stroke-style-menu"
            id={menuId}
            role="menu"
          >
            {options.map((option) => (
              <button
                aria-checked={selectedValue === option.style}
                className="stroke-style-option"
                data-stroke-style={option.style}
                key={option.style}
                onClick={() => {
                  onChange(option.style);
                  setOpen(false);
                  triggerRef.current?.focus();
                }}
                role="menuitemradio"
                type="button"
              >
                <span aria-hidden="true" className="stroke-style-preview" />
                <span>{option.label}</span>
                <span aria-hidden="true" className="stroke-style-check">
                  {selectedValue === option.style ? "✓" : ""}
                </span>
              </button>
            ))}
          </div>
        ) : null}
      </div>
    </fieldset>
  );
}
