import { describe, expect, it } from "vitest";
import {
  deserializeBoardDocument,
  maximumHtmlWidgetSourceLength,
  reduceBoardDocument,
  selectBoardScene,
  serializeBoardDocument,
  serializeBoardDocument15ForCompatibility,
  type HtmlWidgetObject,
} from "../../../src/core/public";
import { selectTopObjectIdNearPoint } from "../../../src/modules/selection/public";
import { htmlWidgetPlacement } from "../../../src/app/board/views/HtmlWidgetWorkspace";
import { emptyDocument, metadata, rectangle } from "./helpers";

function widget(): HtmlWidgetObject {
  return {
    ...rectangle("html"),
    kind: "widget.html",
    source: { kind: "user" },
    html: "<button onclick='this.textContent=42'>Run</button>",
  };
}

describe("HTML widget board contract", () => {
  it("adds, selects, replaces and serializes source without executing it", () => {
    const object = widget();
    const added = reduceBoardDocument(emptyDocument(), {
      ...metadata("add"),
      kind: "core.objects.add",
      objects: [object],
    });
    expect(added.ok).toBe(true);
    if (!added.ok) return;
    expect(
      selectTopObjectIdNearPoint(
        selectBoardScene(added.document),
        { x: 25, y: 25 },
        1,
      ),
    ).toBe(object.id);
    const replacement = { ...object, html: "<p>Updated</p>" };
    const edited = reduceBoardDocument(added.document, {
      ...metadata("edit"),
      kind: "core.objects.replace",
      originals: [object],
      replacements: [replacement],
    });
    expect(edited.ok).toBe(true);
    if (!edited.ok) return;
    const serialized = serializeBoardDocument(edited.document);
    expect(serialized.ok).toBe(true);
    if (!serialized.ok) return;
    expect(deserializeBoardDocument(serialized.json)).toMatchObject({
      status: "ok",
      document: { objects: { [object.id]: replacement } },
    });
    expect(
      serializeBoardDocument15ForCompatibility(edited.document),
    ).toBeNull();
    expect(
      deserializeBoardDocument(
        JSON.stringify({ ...edited.document, schemaVersion: "1.5" }),
      ),
    ).toMatchObject({
      status: "incompatible-object",
      objectKinds: ["widget.html"],
    });
  });
  for (const html of [
    "",
    "  ",
    "x".repeat(maximumHtmlWidgetSourceLength + 1),
  ]) {
    it(`rejects invalid HTML source (length ${html.length}) without changing the document`, () => {
      const current = emptyDocument();
      const result = reduceBoardDocument(current, {
        ...metadata("bad"),
        kind: "core.objects.add",
        objects: [{ ...widget(), html }],
      });
      expect(result.ok).toBe(false);
      expect(result.document).toBe(current);
    });
  }
  it("maps reversed screen drag to world coordinates and rejects tiny selections", () => {
    const viewport = { offset: { x: 20, y: 40 }, zoom: 2 };
    expect(
      htmlWidgetPlacement({ x: 220, y: 240 }, { x: 20, y: 40 }, viewport),
    ).toEqual({
      position: { x: 0, y: 0 },
      size: { width: 100, height: 100 },
    });
    expect(
      htmlWidgetPlacement({ x: 0, y: 0 }, { x: 1, y: 80 }, viewport),
    ).toBeNull();
  });
});
