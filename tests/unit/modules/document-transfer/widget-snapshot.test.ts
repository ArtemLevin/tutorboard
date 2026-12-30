import { describe, expect, it } from "vitest";
import {
  renderBoardSnapshotSvg,
  isWidgetSnapshotPng,
} from "../../../../src/modules/document-transfer/public";
import { emptyDocument, rectangle } from "../../core/helpers";
import type { HtmlWidgetObject } from "../../../../src/core/public";

const png =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGNgAAAAAgABSK+kcQAAAABJRU5ErkJggg==";
const widget: HtmlWidgetObject = {
  ...rectangle("widget"),
  kind: "widget.html",
  source: { kind: "user" },
  html: "<script>throw new Error('must never execute')</script>",
  rotation: 30,
};

describe("widget snapshot raster contract", () => {
  it("uses a supplied PNG in the widget's existing scene geometry without modifying the source", () => {
    const document = {
      ...emptyDocument(),
      objects: { [widget.id]: widget },
      order: [widget.id],
    };
    const snapshot = renderBoardSnapshotSvg(document, {
      widgetImages: new Map([[widget.id, png]]),
    });
    expect(snapshot).toContain(`href="${png}"`);
    expect(snapshot).toContain("rotate(30)");
    expect(snapshot).not.toContain("must never execute");
    expect(document.objects[widget.id]).toBe(widget);
    expect(renderBoardSnapshotSvg(document)).not.toContain(png);
  });

  it("rejects HTML, SVG, remote resources, malformed PNG and unbounded dimensions", () => {
    const oversized = png.replace("AAAAEAAAAB", "AAB9AAAAAB");
    expect(isWidgetSnapshotPng(png)).toBe(true);
    for (const unsafe of [
      "data:image/svg+xml,<svg onload='alert(1)'/>",
      "https://example.com/image.png",
      "data:image/png;base64,AAAA",
      oversized,
      png + '" onload="bad',
    ]) {
      expect(isWidgetSnapshotPng(unsafe)).toBe(false);
      const document = {
        ...emptyDocument(),
        objects: { [widget.id]: widget },
        order: [widget.id],
      };
      expect(
        renderBoardSnapshotSvg(document, {
          widgetImages: new Map([[widget.id, unsafe]]),
        }),
      ).not.toContain("href=");
    }
  });
});
