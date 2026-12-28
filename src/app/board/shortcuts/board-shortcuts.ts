import type { StrokeStyle } from "../../../core/public";

export type BoardShortcutAction =
  | "tool.pan"
  | "tool.select"
  | "tool.lasso"
  | "tool.pen"
  | "tool.smart-ink"
  | "tool.line"
  | "tool.rectangle"
  | "tool.ellipse"
  | "tool.eraser"
  | "tool.polygon"
  | "tool.text"
  | "tool.handwritten-function"
  | "tool.laser"
  | "tool.spotlight"
  | "plot.create"
  | "widget.html.create"
  | "document.export-pdf"
  | "viewport.fit-all"
  | "viewport.fit-selection"
  | "pen.preset.toggle"
  | "color.1"
  | "color.2"
  | "color.3"
  | "color.4"
  | "color.5"
  | `stroke-style.${StrokeStyle}`;

export const strokeStyleShortcuts = [
  { digit: 1, style: "thin", label: "Тонкая" },
  { digit: 2, style: "dashed", label: "Пунктирная" },
  { digit: 3, style: "dash-dot", label: "Точка-пунктир" },
  { digit: 4, style: "wavy", label: "Волнистая" },
  { digit: 5, style: "thick", label: "Толстая" },
  { digit: 6, style: "hand-pencil", label: "Карандаш — скетчбук" },
  { digit: 7, style: "hand-pen", label: "Ручка — скетчбук" },
  { digit: 8, style: "marker", label: "Маркер" },
  { digit: 9, style: "oil-paint", label: "Масляная кисть" },
] as const satisfies readonly {
  digit: number;
  style: StrokeStyle;
  label: string;
}[];

export interface BoardShortcutBinding {
  readonly action: BoardShortcutAction;
  readonly code: string;
  readonly display: string;
  readonly requiresWrite: boolean;
  readonly shift?: boolean;
  readonly allowRepeat?: boolean;
}

export const boardShortcutBindings: readonly BoardShortcutBinding[] = [
  { action: "tool.pan", code: "KeyH", display: "H", requiresWrite: false },
  { action: "tool.select", code: "KeyV", display: "V", requiresWrite: false },
  {
    action: "tool.lasso",
    code: "KeyV",
    display: "Shift+V",
    requiresWrite: false,
    shift: true,
  },
  { action: "tool.pen", code: "KeyP", display: "P", requiresWrite: true },
  {
    action: "pen.preset.toggle",
    code: "KeyP",
    shift: true,
    display: "Shift+P",
    requiresWrite: true,
  },
  {
    action: "tool.smart-ink",
    code: "KeyI",
    display: "I",
    requiresWrite: true,
  },
  { action: "tool.line", code: "KeyL", display: "L", requiresWrite: true },
  {
    action: "tool.rectangle",
    code: "KeyR",
    display: "R",
    requiresWrite: true,
  },
  {
    action: "tool.ellipse",
    code: "KeyE",
    display: "E",
    requiresWrite: true,
  },
  {
    action: "tool.eraser",
    code: "KeyX",
    display: "X",
    requiresWrite: true,
  },
  {
    action: "tool.polygon",
    code: "KeyN",
    display: "N",
    requiresWrite: true,
  },
  { action: "tool.text", code: "KeyT", display: "T", requiresWrite: true },
  {
    action: "tool.handwritten-function",
    code: "KeyF",
    display: "F",
    requiresWrite: true,
  },
  { action: "tool.laser", code: "KeyK", display: "K", requiresWrite: false },
  {
    action: "tool.spotlight",
    code: "KeyK",
    display: "Shift+K",
    requiresWrite: false,
    shift: true,
  },
  {
    action: "viewport.fit-all",
    code: "KeyH",
    display: "Shift+H",
    requiresWrite: false,
    shift: true,
  },
  {
    action: "viewport.fit-selection",
    code: "KeyF",
    display: "Shift+F",
    requiresWrite: false,
    shift: true,
  },
  {
    action: "plot.create",
    code: "KeyG",
    display: "G",
    requiresWrite: true,
  },
  {
    action: "widget.html.create",
    code: "KeyW",
    display: "W",
    requiresWrite: true,
  },
  {
    action: "document.export-pdf",
    code: "KeyS",
    display: "Shift+S",
    requiresWrite: false,
    shift: true,
  },
  { action: "color.1", code: "Digit1", display: "1", requiresWrite: true },
  { action: "color.2", code: "Digit2", display: "2", requiresWrite: true },
  { action: "color.3", code: "Digit3", display: "3", requiresWrite: true },
  { action: "color.4", code: "Digit4", display: "4", requiresWrite: true },
  { action: "color.5", code: "Digit5", display: "5", requiresWrite: true },
  ...strokeStyleShortcuts.map(({ digit, style }) => ({
    action: `stroke-style.${style}` as const,
    code: `Digit${digit}`,
    display: `Shift+${digit}`,
    requiresWrite: true,
    shift: true,
  })),
];

export interface BoardShortcutEventLike {
  readonly altKey: boolean;
  readonly code: string;
  readonly ctrlKey: boolean;
  readonly key?: string;
  readonly metaKey: boolean;
  readonly repeat: boolean;
  readonly shiftKey: boolean;
}

export interface ResolveBoardShortcutOptions {
  readonly readOnly: boolean;
}

function legacyCodeFromKey(key: string | undefined): string | null {
  if (key === undefined || key.length !== 1) return null;
  if (/^[a-z]$/iu.test(key)) return `Key${key.toUpperCase()}`;
  if (/^[1-9]$/u.test(key)) return `Digit${key}`;
  return null;
}

export function resolveBoardShortcut(
  event: BoardShortcutEventLike,
  options: ResolveBoardShortcutOptions,
): BoardShortcutAction | null {
  if (event.altKey || event.ctrlKey || event.metaKey) return null;

  const code = event.code || legacyCodeFromKey(event.key);
  if (code === null) return null;
  const binding = boardShortcutBindings.find(
    (candidate) =>
      candidate.code === code && Boolean(candidate.shift) === event.shiftKey,
  );
  if (binding === undefined) return null;
  if (event.repeat && binding.allowRepeat !== true) return null;
  if (options.readOnly && binding.requiresWrite) return null;
  return binding.action;
}

const toolActionById: Readonly<Record<string, BoardShortcutAction>> = {
  "navigation.pan": "tool.pan",
  "selection.select": "tool.select",
  "selection.lasso": "tool.lasso",
  "drawing.pen": "tool.pen",
  "drawing.smart-ink": "tool.smart-ink",
  "drawing.line": "tool.line",
  "drawing.rectangle": "tool.rectangle",
  "drawing.ellipse": "tool.ellipse",
  "editing.eraser": "tool.eraser",
  "drawing.polygon": "tool.polygon",
  "drawing.text": "tool.text",
  "math.handwritten-function": "tool.handwritten-function",
  "presentation.laser": "tool.laser",
  "presentation.spotlight": "tool.spotlight",
};

export function shortcutLabelForTool(toolId: string): string {
  const action = toolActionById[toolId];
  return action === undefined ? "" : shortcutLabel(action);
}

export function shortcutLabel(action: BoardShortcutAction): string {
  return (
    boardShortcutBindings.find((candidate) => candidate.action === action)
      ?.display ?? ""
  );
}

export function shortcutConflicts(
  bindings: readonly BoardShortcutBinding[] = boardShortcutBindings,
): readonly string[] {
  const seen = new Set<string>();
  const conflicts: string[] = [];
  for (const binding of bindings) {
    const chord = `${binding.shift ? "Shift+" : ""}${binding.code}`;
    if (seen.has(chord)) conflicts.push(chord);
    seen.add(chord);
  }
  return conflicts;
}
