import type { ViewportState } from "../../core/public";

/** Local visual camera only: subscribers never mutate the canonical document. */
export function createHtmlWidgetViewportStore() {
  let viewport: ViewportState | null = null;
  const listeners = new Set<() => void>();
  return {
    getSnapshot: () => viewport,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    publish: (next: ViewportState) => {
      if (viewport === next) return;
      viewport = next;
      for (const listener of listeners) listener();
    },
  };
}

export type HtmlWidgetViewportStore = ReturnType<
  typeof createHtmlWidgetViewportStore
>;
