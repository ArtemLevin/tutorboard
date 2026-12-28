import { maximumHtmlWidgetSourceLength } from "../../core/public";

/** Find the root of a standalone SVG without parsing untrusted markup in the host. */
export function svgWidgetRootOffset(source: string): number | null {
  let offset = source.charCodeAt(0) === 0xfeff ? 1 : 0;
  while (offset < source.length) {
    while (offset < source.length && /\s/.test(source.charAt(offset))) offset++;
    if (source.startsWith("<!--", offset)) {
      const end = source.indexOf("-->", offset + 4);
      if (end === -1) return null;
      offset = end + 3;
    } else if (source.startsWith("<?", offset)) {
      const end = source.indexOf("?>", offset + 2);
      if (end === -1) return null;
      offset = end + 2;
    } else if (
      /^<!DOCTYPE\s+svg(?=[\s[>])/i.test(source.slice(offset, offset + 40))
    ) {
      // Quoted '>' and internal subsets are legal in an XML prolog. Never
      // resolve a DTD or its entities; the sandbox only receives the root.
      let quote = "";
      let depth = 0;
      let end = offset + 9;
      for (; end < source.length; end++) {
        const ch = source[end];
        if (quote) {
          if (ch === quote) quote = "";
        } else if (ch === '"' || ch === "'") {
          quote = ch;
        } else if (source.startsWith("<!--", end)) {
          const close = source.indexOf("-->", end + 4);
          if (close === -1) return null;
          end = close + 2;
        } else if (ch === "[") {
          depth++;
        } else if (ch === "]") {
          depth--;
        } else if (ch === ">" && depth === 0) {
          break;
        }
      }
      if (end === source.length) return null;
      offset = end + 1;
    } else {
      return /^<svg(?=[\s/>])/.test(source.slice(offset, offset + 5))
        ? offset
        : null;
    }
  }
  return null;
}

export type WidgetFileResult =
  | { readonly ok: true; readonly source: string }
  | { readonly ok: false; readonly error: string };

export function widgetSourceError(source: string): string | null {
  if (source.length > maximumHtmlWidgetSourceLength)
    return `Размер кода превышает ${maximumHtmlWidgetSourceLength.toLocaleString("ru-RU")} символов.`;
  if (!source.trim()) return "Вставьте HTML- или SVG-код.";
  return null;
}

export async function readWidgetFile(file: File): Promise<WidgetFileResult> {
  const extension = file.name.split(".").pop()?.toLowerCase();
  if (extension !== "html" && extension !== "htm" && extension !== "svg")
    return { ok: false, error: "Выберите файл .html, .htm или .svg." };
  // Each UTF-16 code unit uses at most three UTF-8 bytes. Bound allocation
  // before reading and still enforce the source limit after decoding.
  if (file.size > maximumHtmlWidgetSourceLength * 3 + 3)
    return { ok: false, error: "Файл слишком большой для виджета." };
  let source: string;
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const encoding =
      bytes[0] === 0xff && bytes[1] === 0xfe
        ? "utf-16le"
        : bytes[0] === 0xfe && bytes[1] === 0xff
          ? "utf-16be"
          : "utf-8";
    source = new TextDecoder(encoding, { fatal: true }).decode(bytes);
  } catch {
    return {
      ok: false,
      error: "Не удалось прочитать файл. Используйте UTF-8 или UTF-16 с BOM.",
    };
  }
  const error = widgetSourceError(source);
  if (error !== null) return { ok: false, error };
  if (extension === "svg" && svgWidgetRootOffset(source) === null)
    return {
      ok: false,
      error: "В SVG-файле отсутствует корневой элемент <svg>.",
    };
  return { ok: true, source };
}
