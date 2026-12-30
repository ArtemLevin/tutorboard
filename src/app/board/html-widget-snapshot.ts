import type {
  BoardDocument,
  BoardObjectId,
  DocumentId,
} from "../../core/public";
import {
  isWidgetSnapshotPng,
  type BoardWidgetSnapshotImages,
} from "../../modules/document-transfer/public";

export interface WidgetCaptureResult {
  readonly images: BoardWidgetSnapshotImages;
  readonly failed: number;
}

const maximumWidgets = 12;
const maximumTotalLength = 32 * 1024 * 1024;
const captureTimeoutMs = 5000;

function requestSnapshot(frame: HTMLIFrameElement): Promise<string | null> {
  const target = frame.contentWindow;
  if (
    !frame.isConnected ||
    target === null ||
    frame.clientWidth === 0 ||
    frame.clientHeight === 0
  )
    return Promise.resolve(null);
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    let decoder: HTMLImageElement | null = null;
    let done = false;
    const finish = (image: string | null) => {
      if (done) return;
      done = true;
      clearTimeout(timeout);
      channel.port1.close();
      if (decoder !== null) {
        decoder.onload = null;
        decoder.onerror = null;
        decoder.removeAttribute("src");
        decoder = null;
      }
      resolve(image);
    };
    const timeout = window.setTimeout(() => finish(null), captureTimeoutMs);
    channel.port1.onmessage = (event: MessageEvent<unknown>) => {
      if (!frame.isConnected || !isWidgetSnapshotPng(event.data)) {
        finish(null);
        return;
      }
      // A structurally plausible but corrupt PNG must not turn into a blank
      // rectangle in the exported document.
      const png = event.data;
      decoder = new Image();
      decoder.onload = () => finish(frame.isConnected ? png : null);
      decoder.onerror = () => finish(null);
      decoder.src = png;
      channel.port1.close();
    };
    try {
      target.postMessage({ kind: "tutorboard.html-widget.snapshot" }, "*", [
        channel.port2,
      ]);
    } catch {
      channel.port2.close();
      finish(null);
    }
  });
}

/** Per App (never global): only the current explicitly running frames may
 * answer a capture request. A replaced widget cannot supply a stale image. */
export function createHtmlWidgetSnapshotRegistry(boardId: DocumentId) {
  const frames = new Map<
    BoardObjectId,
    {
      readonly source: string;
      readonly frame: HTMLIFrameElement;
    }
  >();
  return {
    register(id: BoardObjectId, source: string, frame: HTMLIFrameElement) {
      const entry = { source, frame };
      frames.set(id, entry);
      return () => {
        if (frames.get(id) === entry) frames.delete(id);
      };
    },
    capture(document: BoardDocument): Promise<WidgetCaptureResult> | undefined {
      if (document.id !== boardId) return undefined;
      const entries = [...frames].filter(([id, entry]) => {
        const object = document.objects[id];
        return (
          object?.kind === "widget.html" &&
          object.visible &&
          object.html === entry.source
        );
      });
      if (entries.length === 0) return undefined;
      // Initiate captures now, before asynchronous media preparation/export.
      const selected = entries.slice(0, maximumWidgets);
      return Promise.all(
        selected.map(async ([id, entry]) => {
          const image = await requestSnapshot(entry.frame);
          return { id, image: frames.get(id) === entry ? image : null };
        }),
      ).then((results) => {
        const images = new Map<BoardObjectId, string>();
        let total = 0;
        for (const { id, image } of results) {
          if (image === null || total + image.length > maximumTotalLength)
            continue;
          total += image.length;
          images.set(id, image);
        }
        return { images, failed: entries.length - images.size };
      });
    },
  };
}

export type HtmlWidgetSnapshotRegistry = ReturnType<
  typeof createHtmlWidgetSnapshotRegistry
>;

export function widgetCaptureWarning(
  result: WidgetCaptureResult | undefined,
): string {
  return result && result.failed > 0
    ? ` Не удалось снять содержимое виджетов: ${result.failed}. В файле оставлены их рамки.`
    : "";
}
