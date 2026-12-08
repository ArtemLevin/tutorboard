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

  it("starts all drawing tools at width one even with saved preferences", () => {
    const saved = normalizeDrawingToolPreferences({
      tools: {
        "drawing.pen": { stroke: "#123456", strokeWidth: 7, opacity: 0.6 },
        "drawing.line": { strokeWidth: 9 },
        "drawing.rectangle": { strokeWidth: 4 },
      },
    });
    const storage = { getItem: () => JSON.stringify(saved) };
    const initial = readInitialDrawingToolPreferences(storage);
    for (const [tool, style] of Object.entries(initial.tools)) {
      expect(style.strokeWidth).toBe(tool === "drawing.text" ? 0 : 1);
    }
    expect(initial.tools["drawing.pen"]).toMatchObject({
      stroke: "#123456",
      opacity: 0.6,
      strokeWidth: 1,
    });
    expect(
      readDrawingToolPreferences(storage).tools["drawing.line"],
    ).toMatchObject({ strokeWidth: 9 });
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
