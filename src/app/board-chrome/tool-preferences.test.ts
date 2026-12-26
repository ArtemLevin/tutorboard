import { describe, expect, it } from "vitest";

import {
  drawingToolPreferencesSchemaVersion,
  normalizeDrawingToolPreferences,
  readDrawingToolPreferences,
  readInitialDrawingToolPreferences,
  writeDrawingToolPreferences,
} from "./tool-preferences";

describe("drawing tool preferences", () => {
  it("normalizes corrupt values to bounded defaults", () => {
    const value = normalizeDrawingToolPreferences({
      tools: {
        "drawing.pen": {
          fill: "bad",
          opacity: 8,
          stroke: "#112233",
          strokeStyle: "unknown",
          strokeWidth: 999,
        },
      },
    });
    expect(value.schemaVersion).toBe(drawingToolPreferencesSchemaVersion);
    expect(value.tools["drawing.pen"]).toMatchObject({
      opacity: 1,
      stroke: "#112233",
      strokeStyle: "thin",
      strokeWidth: 1,
    });
  });

  it.each([
    ["thin", 0.5],
    ["thick", 1],
    ["marker", 3],
    ["oil-paint", 12],
    ["wavy", 7.5],
  ] as const)(
    "preserves a manually selected %s width",
    (strokeStyle, strokeWidth) => {
      const value = normalizeDrawingToolPreferences({
        tools: {
          "drawing.pen": {
            fill: null,
            opacity: 1,
            stroke: "#245d6b",
            strokeStyle,
            strokeWidth,
          },
        },
      });

      expect(value.tools["drawing.pen"]).toMatchObject({
        strokeStyle,
        strokeWidth,
      });
    },
  );

  it("starts fresh drawing tools with thin strokes at width one", () => {
    const initial = readInitialDrawingToolPreferences(null);
    for (const [tool, style] of Object.entries(initial.tools)) {
      if (tool === "drawing.text") {
        expect(style.stroke).toBeNull();
        expect(style.strokeWidth).toBe(0);
        expect(style.fontSize).toBe(11);
      } else {
        expect(style).toMatchObject({ strokeStyle: "thin", strokeWidth: 1 });
      }
    }
  });

  it("resets stroke styles, widths and text size, preserving other settings", () => {
    const saved = normalizeDrawingToolPreferences({
      tools: {
        "drawing.pen": {
          stroke: "#123456",
          strokeStyle: "hand-pen",
          strokeWidth: 7,
          opacity: 0.6,
        },
        "drawing.smart-ink": { strokeStyle: "marker", strokeWidth: 10 },
        "drawing.line": { strokeStyle: "dashed", strokeWidth: 9 },
        "drawing.rectangle": { strokeStyle: "thick", strokeWidth: 4 },
        "drawing.ellipse": { strokeStyle: "wavy", strokeWidth: 5 },
        "drawing.polygon": { strokeStyle: "oil-paint", strokeWidth: 18 },
        "drawing.text": { fontSize: 32, fontWeight: "bold" },
      },
    });
    const storage = { getItem: () => JSON.stringify(saved) };
    const initial = readInitialDrawingToolPreferences(storage);
    for (const [tool, style] of Object.entries(initial.tools)) {
      if (tool === "drawing.text") {
        expect(style).toMatchObject({
          strokeWidth: 0,
          fontSize: 11,
          fontWeight: "bold",
        });
      } else {
        expect(style).toMatchObject({ strokeStyle: "thin", strokeWidth: 1 });
      }
    }
    expect(initial.tools["drawing.pen"]).toMatchObject({
      stroke: "#123456",
      opacity: 0.6,
      strokeStyle: "thin",
      strokeWidth: 1,
    });
    expect(
      readDrawingToolPreferences(storage).tools["drawing.line"],
    ).toMatchObject({ strokeStyle: "dashed", strokeWidth: 9 });
  });

  it("round-trips versioned preferences without entering BoardDocument", () => {
    let stored: string | null = null;
    const storage = {
      getItem: () => stored,
      setItem: (_key: string, value: string) => {
        stored = value;
      },
    };
    const preferences = normalizeDrawingToolPreferences({
      tools: { "drawing.line": { stroke: "#123456", strokeWidth: 7 } },
    });
    writeDrawingToolPreferences(preferences, storage);
    expect(
      readDrawingToolPreferences(storage).tools["drawing.line"],
    ).toMatchObject({
      stroke: "#123456",
      strokeWidth: 7,
    });
  });
});
