import { describe, expect, it } from "vitest";
import {
  readWidgetFile,
  svgWidgetRootOffset,
  widgetSourceError,
} from "../../../src/app/board/html-widget-source";
import { maximumHtmlWidgetSourceLength } from "../../../src/core/public";

describe("HTML/SVG widget input", () => {
  it.each([
    "",
    " \n",
    "\ufeff<?xml version='1.0' encoding='UTF-8'?>\n<!-- drawing -->\n",
    "<!DOCTYPE svg PUBLIC '-//W3C//DTD SVG 1.1//EN' 'example.dtd'>\n",
    '<!DOCTYPE svg [<!-- comment ] > --><!ENTITY name "x > y">]>\n',
  ])("recognizes an SVG root with prefix %j", (prefix) => {
    const source = prefix + '<svg viewBox="0 0 10 10"></svg>';
    expect(svgWidgetRootOffset(source)).toBe(prefix.length);
  });
  it.each([
    "<!doctype html><svg/>",
    "<html><body><svg/></body></html>",
    "<div><svg/></div>",
    "<svg-icon/>",
    "<!-- <svg/>",
    "<?xml version='1.0' <svg/>",
    "<!DOCTYPE svg [<svg/>",
    "",
  ])("keeps other source in HTML mode: %j", (source) => {
    expect(svgWidgetRootOffset(source)).toBeNull();
  });
  it("enforces the source size and rejects empty code", () => {
    expect(widgetSourceError(" \n")).not.toBeNull();
    expect(
      widgetSourceError("x".repeat(maximumHtmlWidgetSourceLength)),
    ).toBeNull();
    expect(
      widgetSourceError("x".repeat(maximumHtmlWidgetSourceLength + 1)),
    ).not.toBeNull();
  });
  function file(name: string, bytes: Uint8Array) {
    // File.arrayBuffer is available in browsers; define it explicitly for
    // jsdom's older File implementation, leaving decoding/validation real.
    const real = new File([new Uint8Array(bytes)], name);
    Object.defineProperty(real, "arrayBuffer", {
      value: () => Promise.resolve(new Uint8Array(bytes).buffer),
    });
    return real;
  }
  it("loads the whole UTF-8 SVG source and HTML regardless of MIME", async () => {
    const svg = '<?xml version="1.0"?><svg><text>Окружность</text></svg>';
    expect(
      await readWidgetFile(file("drawing.SVG", new TextEncoder().encode(svg))),
    ).toEqual({ ok: true, source: svg });
    expect(
      await readWidgetFile(
        file("lesson.htm", new TextEncoder().encode("<p>Урок</p>")),
      ),
    ).toEqual({ ok: true, source: "<p>Урок</p>" });
  });
  it("decodes a UTF-16 BOM without corrupting Cyrillic labels", async () => {
    const svg = "<svg><text>Куб</text></svg>";
    const bytes = Uint8Array.from([
      0xff,
      0xfe,
      ...Array.from(svg).flatMap((c) => [
        c.charCodeAt(0) & 255,
        c.charCodeAt(0) >> 8,
      ]),
    ]);
    expect(await readWidgetFile(file("cube.svg", bytes))).toEqual({
      ok: true,
      source: svg,
    });
  });
  it("rejects unsupported, invalid, empty, oversized and mislabelled files", async () => {
    const enc = new TextEncoder();
    for (const candidate of [
      file("cube.png", enc.encode("<svg/>")),
      file("bad.svg", enc.encode("<html/>")),
      file("empty.html", enc.encode(" ")),
      file("broken.html", Uint8Array.of(0xff)),
      file(
        "long.svg",
        enc.encode(
          "<svg>" + "x".repeat(maximumHtmlWidgetSourceLength) + "</svg>",
        ),
      ),
      file("huge.svg", new Uint8Array(300004)),
    ]) {
      expect((await readWidgetFile(candidate)).ok).toBe(false);
    }
  });
});
