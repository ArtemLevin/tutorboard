import {
  maximumHtmlWidgetDimension,
  screenToWorld,
  type Size2,
  type Vec2,
  type ViewportState,
} from "../../core/public";

export interface Placement {
  readonly position: Vec2;
  readonly size: Size2;
}

export function htmlWidgetPlacement(
  start: Vec2,
  finish: Vec2,
  viewport: ViewportState,
): Placement | null {
  if (Math.abs(start.x - finish.x) < 48 || Math.abs(start.y - finish.y) < 48)
    return null;
  const position = screenToWorld(
    { x: Math.min(start.x, finish.x), y: Math.min(start.y, finish.y) },
    viewport,
  );
  const end = screenToWorld(
    { x: Math.max(start.x, finish.x), y: Math.max(start.y, finish.y) },
    viewport,
  );
  const size = { width: end.x - position.x, height: end.y - position.y };
  return size.width > maximumHtmlWidgetDimension ||
    size.height > maximumHtmlWidgetDimension
    ? null
    : { position, size };
}
