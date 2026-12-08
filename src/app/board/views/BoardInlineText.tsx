import {
  resolveTextTypography,
  type ObjectStyle,
  type Vec2,
} from "../../../core/public";
import { useTextEditorKeyboardSession } from "../text-editor-keyboard";

export interface InlineBoardTextEditorProps {
  readonly label: string;
  readonly onCancel: () => void;
  readonly onChange: (value: string) => void;
  readonly onCommit: (value: string) => void;
  readonly screenPoint: Vec2;
  readonly objectStyle: ObjectStyle;
  readonly zoom: number;
  readonly value: string;
  readonly rotation?: number;
  readonly scale?: Vec2;
}

/** One native editing surface at the same origin and typography as the canvas. */
export function InlineBoardTextEditor({
  label,
  onCancel,
  onChange,
  onCommit,
  screenPoint,
  objectStyle,
  zoom,
  value,
  rotation = 0,
  scale = { x: 1, y: 1 },
}: InlineBoardTextEditorProps) {
  const typography = resolveTextTypography(objectStyle);
  const left = Math.max(0, screenPoint.x);
  const top = Math.max(0, screenPoint.y);
  const keyboard = useTextEditorKeyboardSession({
    onCancel: () => onCancel(),
    onCommit,
  });

  return (
    <div
      className="board-inline-text-frame"
      style={{
        left: screenPoint.x,
        top: screenPoint.y,
        maxWidth: `max(1px, calc(100% - ${left}px - 8px))`,
        maxHeight: `max(1px, calc(100% - ${top}px - 8px))`,
        color: objectStyle.fill ?? objectStyle.stroke ?? "#17202a",
        fontFamily: typography.fontFamily,
        fontSize: typography.fontSize * zoom,
        fontStyle: typography.italic ? "italic" : "normal",
        fontWeight: typography.fontWeight,
        lineHeight: typography.lineHeight,
        transform: `rotate(${rotation}deg) scale(${scale.x}, ${scale.y})`,
      }}
    >
      {/* Invisible layout mirror grows with raw text, including trailing newlines. */}
      <span aria-hidden="true" className="board-inline-text-measure">
        {value + "\u200b"}
      </span>
      <textarea
        aria-label={label}
        autoFocus
        className="board-inline-text-editor"
        data-testid="board-inline-text-editor"
        maxLength={100_000}
        onBlur={keyboard.onBlur}
        onChange={(event) => onChange(event.currentTarget.value)}
        onCompositionEnd={keyboard.onCompositionEnd}
        onCompositionStart={keyboard.onCompositionStart}
        onFocus={(event) => {
          keyboard.onFocus();
          event.currentTarget.select();
        }}
        onKeyDown={keyboard.onKeyDown}
        style={{ opacity: objectStyle.opacity }}
        value={value}
      />
    </div>
  );
}

interface BoardTextToolbarProps {
  readonly onEdit: () => void;
  readonly onStyleChange: (patch: Partial<ObjectStyle>) => void;
  readonly screenPoint: Vec2;
  readonly style: ObjectStyle;
}

/** Lightweight object-local formatting; changes use the existing style command. */
export function BoardTextToolbar({
  onEdit,
  onStyleChange,
  screenPoint,
  style,
}: BoardTextToolbarProps) {
  const color = style.fill ?? style.stroke ?? "#17202a";
  return (
    <div
      aria-label="Форматирование выделенного текста"
      className="board-text-toolbar"
      role="toolbar"
      style={{
        left: `clamp(8px, ${screenPoint.x}px, calc(100% - 350px))`,
        top: `clamp(8px, ${screenPoint.y}px, calc(100% - 70px))`,
      }}
    >
      <button
        type="button"
        onClick={onEdit}
        aria-label="Редактировать текст на полотне"
      >
        ✎
      </button>
      <select
        aria-label="Шрифт выделенного текста"
        value={style.fontFamily ?? "sans"}
        onChange={(event) => {
          const fontFamily = event.currentTarget.value;
          if (
            fontFamily === "sans" ||
            fontFamily === "serif" ||
            fontFamily === "mono"
          ) {
            onStyleChange({ fontFamily });
          }
        }}
      >
        <option value="sans">Sans</option>
        <option value="serif">Serif</option>
        <option value="mono">Mono</option>
      </select>
      <input
        aria-label="Размер шрифта выделенного текста"
        min={8}
        max={96}
        step={1}
        type="number"
        value={style.fontSize ?? 22}
        onChange={(event) => {
          const fontSize = event.currentTarget.valueAsNumber;
          if (Number.isFinite(fontSize) && fontSize >= 8 && fontSize <= 96) {
            onStyleChange({ fontSize });
          }
        }}
      />
      <input
        aria-label="Цвет выделенного текста"
        type="color"
        value={/^#[0-9a-f]{6}$/i.test(color) ? color : "#17202a"}
        onChange={(event) => onStyleChange({ fill: event.currentTarget.value })}
      />
      <button
        aria-label="Полужирный выделенный текст"
        aria-pressed={style.fontWeight === "bold"}
        onClick={() =>
          onStyleChange({
            fontWeight: style.fontWeight === "bold" ? "normal" : "bold",
          })
        }
        type="button"
      >
        <strong>Ж</strong>
      </button>
      <button
        aria-label="Курсив выделенного текста"
        aria-pressed={style.fontStyle === "italic"}
        onClick={() =>
          onStyleChange({
            fontStyle: style.fontStyle === "italic" ? "normal" : "italic",
          })
        }
        type="button"
      >
        <em>К</em>
      </button>
    </div>
  );
}
