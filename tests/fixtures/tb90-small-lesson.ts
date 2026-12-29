import { createDenseBoardDocument } from "./dense-board.js";

/** Fixed synthetic input shared by the TB90 lesson and resource profiles. */
export function createTb90SmallLesson() {
  const dense = createDenseBoardDocument({
    strokeCount: 100,
    staticCount: 0,
    strokeGeometry: "varied",
  });
  const labels = [
    { id: "object:tb90:proportion", x: 120, text: "Пропорция: x/12 = 3/4" },
    { id: "object:tb90:check", x: 420, text: "Проверка: 4x = 36" },
  ].map(({ id, x, text }) => ({
    id,
    kind: "drawing.text",
    groupId: null,
    locked: false,
    position: { x, y: 110 },
    rotation: 0,
    scale: { x: 1, y: 1 },
    source: { kind: "user" },
    style: {
      fill: "#111111",
      opacity: 1,
      stroke: null,
      strokeWidth: 0,
      fontSize: 11,
    },
    text,
    visible: true,
  }));
  const seed = {
    ...dense,
    objects: {
      ...dense.objects,
      ...Object.fromEntries(labels.map((label) => [label.id, label])),
    },
    order: [...dense.order, ...labels.map((label) => label.id)],
  };
  return { seed, labels };
}
