import { describe, expect, it, vi } from "vitest";
import { createHtmlWidgetViewportStore } from "../../../src/app/board/html-widget-viewport";

describe("HTML widget visual viewport", () => {
  it("publishes the live camera to the overlay and releases subscriptions", () => {
    const store = createHtmlWidgetViewportStore();
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);
    expect(store.getSnapshot()).toBeNull();
    const viewport = { offset: { x: 60, y: 20 }, zoom: 2 };
    store.publish(viewport);
    expect(store.getSnapshot()).toBe(viewport);
    expect(listener).toHaveBeenCalledTimes(1);
    store.publish(viewport);
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
    store.publish({ offset: { x: 0, y: 0 }, zoom: 1 });
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
