import type { BoardObjectId } from "../../core/public";

/** Export-only raster data. Never persist it in the document or command log. */
export type BoardWidgetSnapshotImages = ReadonlyMap<BoardObjectId, string>;

const prefix = "data:image/png;base64,";
const maximumLength = 14 * 1024 * 1024;
const maximumEdge = 1536;

/** The runner executes arbitrary user code. Accept only bounded PNG data, not
 * SVG, HTML, external URLs, or an image with an unbounded decoded size. */
export function isWidgetSnapshotPng(value: unknown): value is string {
  if (
    typeof value !== "string" ||
    value.length > maximumLength ||
    !value.startsWith(prefix)
  )
    return false;
  const encoded = value.slice(prefix.length);
  if (
    encoded.length < 44 ||
    encoded.length % 4 !== 0 ||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)
  )
    return false;
  const header = atob(encoded.slice(0, 32));
  if (header.slice(0, 16) !== "\x89PNG\r\n\x1a\n\x00\x00\x00\x0dIHDR")
    return false;
  const uint32 = (offset: number) =>
    header.charCodeAt(offset) * 2 ** 24 +
    header.charCodeAt(offset + 1) * 2 ** 16 +
    header.charCodeAt(offset + 2) * 2 ** 8 +
    header.charCodeAt(offset + 3);
  const width = uint32(16);
  const height = uint32(20);
  return (
    width > 0 && height > 0 && width <= maximumEdge && height <= maximumEdge
  );
}
