import type { ReactElement } from "react";
import { Ellipse, Group, Line, Path, Rect, Text } from "react-konva";

import {
  resolveVectorInkData,
  resolveTextTypography,
  wrapBoardText,
  vectorInkCenterlinePathData,
  type BoardObject,
  type BoardObjectKind,
  type BoardMediaContentSource,
  type MediaAssetObject,
  type Vec2,
} from "../../core/public";
import { createPenStrokeRenderPaths } from "../../core/public";
import { renderSafeMathLabel } from "../../shared/safe-math-label";
import {
  buildSmoothStrokePoints,
  flattenStrokePoints,
} from "../../shared/stroke-smoothing";
import { CoordinatePlotRenderer } from "./coordinate-plot-renderer";
import { EmbeddedImageRenderer } from "./embedded-image-renderer";
import { MediaAssetRenderer } from "./media-asset-renderer";
import { MediaAssetPlaceholderRenderer } from "./media-asset-placeholder-renderer";
import { MediaSourceCache } from "./media-source-cache";
import { rasterDecodeCache } from "./raster-decode-cache";
import { SvgRenderer } from "./svg-renderer";
import {
  KonvaRendererRegistry,
  type KonvaObjectRenderer,
} from "./renderer-registry";
import {
  createEllipseContour,
  createHandDrawnSegment,
  createRectangleContour,
  createSketchPath,
  createWavySegment,
  isSketchStrokeStyle,
  resolveSketchPasses,
  resolveStrokeStyle,
  type SketchPass,
} from "./stroke-style";

function expectKind<Kind extends BoardObjectKind>(
  object: BoardObject,
  kind: Kind,
): Extract<BoardObject, { readonly kind: Kind }> {
  if (object.kind !== kind)
    throw new Error(`Renderer ${kind} received ${object.kind}.`);
  return object as Extract<BoardObject, { readonly kind: Kind }>;
}

function commonTransformProps(object: BoardObject) {
  return {
    rotation: object.rotation,
    scaleX: object.scale.x,
    scaleY: object.scale.y,
    visible: object.visible,
    x: object.position.x,
    y: object.position.y,
  } as const;
}

function contourStrokeProps(object: BoardObject) {
  const resolved = resolveStrokeStyle(
    object.style.strokeStyle,
    object.style.strokeWidth,
  );
  return {
    ...(resolved.dash === undefined ? {} : { dash: [...resolved.dash] }),
    hitStrokeWidth: Math.max(14, resolved.strokeWidth),
    lineCap: resolved.lineCap,
    lineJoin: "round" as const,
    opacity: object.style.opacity * resolved.opacityMultiplier,
    strokeWidth: resolved.strokeWidth,
  } as const;
}

function commonShapeProps(object: BoardObject) {
  return {
    ...commonTransformProps(object),
    ...contourStrokeProps(object),
    name: "board-transform-target",
  } as const;
}

function fillProps(object: BoardObject) {
  return object.style.fill === null ? {} : { fill: object.style.fill };
}

function strokeProps(object: BoardObject) {
  return object.style.stroke === null ? {} : { stroke: object.style.stroke };
}

function linePoints(
  object: Extract<BoardObject, { readonly kind: "drawing.line" }>,
  zoom: number,
): readonly number[] {
  return object.style.strokeStyle === "wavy"
    ? createWavySegment(object.end, zoom)
    : [0, 0, object.end.x, object.end.y];
}

function pointPairs(points: readonly number[]): readonly Vec2[] {
  const output: Vec2[] = [];
  for (let index = 0; index + 1 < points.length; index += 2) {
    output.push({ x: points[index]!, y: points[index + 1]! });
  }
  return output;
}

function smoothFlatPoints(
  points: readonly number[],
  zoom: number,
): readonly number[] {
  return flattenStrokePoints(
    buildSmoothStrokePoints(pointPairs(points), { zoom }),
  );
}

function sketchPassLine(
  object: BoardObject,
  pass: SketchPass,
  points: readonly number[],
  index: number,
  closed: boolean,
): ReactElement {
  return (
    <Line
      {...strokeProps(object)}
      {...(pass.dash === undefined ? {} : { dash: [...pass.dash] })}
      closed={closed}
      hitStrokeWidth={index === 0 ? Math.max(14, pass.strokeWidth) : 0}
      key={`${pass.seed}-${index}`}
      lineCap="round"
      lineJoin="round"
      listening={index === 0}
      opacity={object.style.opacity * pass.opacityMultiplier}
      perfectDrawEnabled
      points={[...points]}
      strokeWidth={pass.strokeWidth}
      tension={0}
    />
  );
}

function renderSketchPath(
  object: BoardObject,
  pointsForPass: (pass: SketchPass) => readonly number[],
  closed: boolean,
  fill: ReactElement | null = null,
): ReactElement {
  const passes = resolveSketchPasses(
    object.style.strokeStyle,
    object.style.strokeWidth,
  );
  return (
    <Group {...commonTransformProps(object)} name="board-transform-target">
      {fill}
      {passes.map((pass, index) =>
        sketchPassLine(object, pass, pointsForPass(pass), index, closed),
      )}
    </Group>
  );
}

function sketchPoints(
  source: readonly Vec2[],
  pass: SketchPass,
  closed: boolean,
  zoom = 1,
): readonly number[] {
  const renderPoints = closed
    ? source
    : buildSmoothStrokePoints(source, { zoom });
  return createSketchPath(renderPoints, pass.intensity, pass.seed, closed);
}

const renderers: readonly KonvaObjectRenderer[] = [
  {
    kind: "drawing.pen-stroke",
    render(object) {
      const stroke = expectKind(object, "drawing.pen-stroke");
      const ink = resolveVectorInkData(stroke);
      const centerline = vectorInkCenterlinePathData(ink);
      const strokeColor = stroke.style.stroke;
      const strokePaths =
        strokeColor === null
          ? []
          : createPenStrokeRenderPaths(
              ink,
              stroke.style.strokeStyle,
              stroke.style.strokeWidth,
            );
      return (
        <Group {...commonTransformProps(stroke)} name="board-transform-target">
          {ink.closed && stroke.style.fill !== null && centerline.length > 0 ? (
            <Path
              data={centerline}
              fill={stroke.style.fill}
              listening={false}
              opacity={stroke.style.opacity}
              perfectDrawEnabled
            />
          ) : null}
          {strokeColor === null
            ? null
            : strokePaths.map((path, index) => (
                <Path
                  data={path.data}
                  fill={strokeColor}
                  key={index}
                  opacity={stroke.style.opacity * path.opacityMultiplier}
                  perfectDrawEnabled
                />
              ))}
        </Group>
      );
    },
  },
  {
    kind: "drawing.line",
    render(object, context) {
      const line = expectKind(object, "drawing.line");
      if (isSketchStrokeStyle(line.style.strokeStyle)) {
        return renderSketchPath(
          line,
          (pass) =>
            smoothFlatPoints(
              createHandDrawnSegment(
                line.end,
                pass.intensity,
                pass.seed,
                context.zoom,
              ),
              context.zoom,
            ),
          false,
        );
      }
      return (
        <Line
          {...commonShapeProps(line)}
          {...strokeProps(line)}
          {...(line.lineStyle === "dashed" &&
          line.style.strokeStyle === undefined
            ? { dash: [10, 6] }
            : {})}
          perfectDrawEnabled
          points={[...linePoints(line, context.zoom)]}
        />
      );
    },
  },
  {
    kind: "widget.html",
    render(object, context) {
      const widget = expectKind(object, "widget.html");
      return (
        <Group
          {...commonTransformProps(widget)}
          name="board-transform-target"
          opacity={widget.style.opacity}
        >
          <Rect
            width={widget.size.width}
            height={widget.size.height}
            fill="#ffffff"
            stroke="#87908b"
            strokeWidth={1 / context.zoom}
          />
          <Text
            text="</>  HTML"
            width={widget.size.width}
            height={widget.size.height}
            align="center"
            verticalAlign="middle"
            fill="#343a36"
            fontSize={Math.min(
              14 / context.zoom,
              widget.size.width / 7,
              widget.size.height / 2,
            )}
            listening={false}
          />
        </Group>
      );
    },
  },
  {
    kind: "drawing.rectangle",
    render(object) {
      const rectangle = expectKind(object, "drawing.rectangle");
      if (isSketchStrokeStyle(rectangle.style.strokeStyle)) {
        const contour = createRectangleContour(rectangle.size);
        return renderSketchPath(
          rectangle,
          (pass) => sketchPoints(contour, pass, true),
          true,
          <Rect
            {...fillProps(rectangle)}
            cornerRadius={8}
            height={rectangle.size.height}
            listening={false}
            opacity={rectangle.style.opacity}
            width={rectangle.size.width}
          />,
        );
      }
      return (
        <Group
          {...commonTransformProps(rectangle)}
          name="board-transform-target"
        >
          {rectangle.style.fill === null ? null : (
            <Rect
              {...fillProps(rectangle)}
              cornerRadius={8}
              height={rectangle.size.height}
              listening={false}
              opacity={rectangle.style.opacity}
              width={rectangle.size.width}
            />
          )}
          <Rect
            {...contourStrokeProps(rectangle)}
            {...strokeProps(rectangle)}
            cornerRadius={8}
            fillEnabled={false}
            height={rectangle.size.height}
            width={rectangle.size.width}
          />
        </Group>
      );
    },
  },
  {
    kind: "drawing.ellipse",
    render(object) {
      const ellipse = expectKind(object, "drawing.ellipse");
      if (isSketchStrokeStyle(ellipse.style.strokeStyle)) {
        const contour = createEllipseContour(ellipse.radius);
        return renderSketchPath(
          ellipse,
          (pass) => sketchPoints(contour, pass, true),
          true,
          <Ellipse
            {...fillProps(ellipse)}
            listening={false}
            opacity={ellipse.style.opacity}
            radiusX={ellipse.radius.x}
            radiusY={ellipse.radius.y}
          />,
        );
      }
      return (
        <Group {...commonTransformProps(ellipse)} name="board-transform-target">
          {ellipse.style.fill === null ? null : (
            <Ellipse
              {...fillProps(ellipse)}
              listening={false}
              opacity={ellipse.style.opacity}
              radiusX={ellipse.radius.x}
              radiusY={ellipse.radius.y}
            />
          )}
          <Ellipse
            {...contourStrokeProps(ellipse)}
            {...strokeProps(ellipse)}
            fillEnabled={false}
            radiusX={ellipse.radius.x}
            radiusY={ellipse.radius.y}
          />
        </Group>
      );
    },
  },
  {
    kind: "math.coordinate-plot",
    render(object, context) {
      const plot = expectKind(object, "math.coordinate-plot");
      const interaction = context.coordinatePlot;
      const editing = interaction?.activeObjectId === plot.id;
      const renderedPlot =
        editing && interaction.definitionOverride !== undefined
          ? { ...plot, definition: interaction.definitionOverride }
          : plot;
      return (
        <CoordinatePlotRenderer
          editing={editing}
          object={renderedPlot}
          zoom={context.zoom}
          zoomAxis={interaction?.zoomAxis ?? "both"}
          {...(interaction?.onSettingsRequest === undefined
            ? {}
            : {
                onSettingsRequest: () =>
                  interaction.onSettingsRequest?.(plot.id),
              })}
          {...(interaction?.onViewportCommit === undefined
            ? {}
            : {
                onViewportCommit: (viewport) =>
                  interaction.onViewportCommit?.(plot.id, viewport) ?? false,
              })}
          {...(!editing
            ? {}
            : {
                onSelectedSeriesChange: (seriesId) =>
                  interaction?.onSelectedSeriesChange?.(plot.id, seriesId),
                onViewportChange: (viewport) =>
                  interaction?.onViewportChange?.(plot.id, viewport),
                selectedSeriesId: interaction?.selectedSeriesId ?? null,
              })}
        />
      );
    },
  },
  {
    kind: "image.embedded",
    render(object, context) {
      return (
        <EmbeddedImageRenderer
          object={expectKind(object, "image.embedded")}
          visualScale={context.visualScale ?? 1}
          zoom={context.zoom}
        />
      );
    },
  },
  {
    kind: "svg-import.svg",
    render(object) {
      return <SvgRenderer object={expectKind(object, "svg-import.svg")} />;
    },
  },
  {
    kind: "drawing.text",
    render(object) {
      const text = expectKind(object, "drawing.text");
      const label = renderSafeMathLabel(text.text);
      const typography = resolveTextTypography(text.style);
      return (
        <Text
          {...commonShapeProps(text)}
          fill={text.style.fill ?? text.style.stroke ?? "#17202a"}
          fontFamily={typography.fontFamily}
          fontSize={typography.fontSize}
          fontStyle={typography.fontStyle}
          lineHeight={typography.lineHeight}
          text={wrapBoardText(label.displayText)}
        />
      );
    },
  },
];

export interface DefaultKonvaRendererOptions {
  readonly mediaAssetSourceResolver?: (
    asset: MediaAssetObject,
  ) => BoardMediaContentSource;
}

export function createDefaultKonvaRendererRegistry(
  options: DefaultKonvaRendererOptions = {},
): KonvaRendererRegistry {
  const cachedSources = new MediaSourceCache();
  return new KonvaRendererRegistry(
    [
      ...renderers,
      {
        kind: "media.asset",
        render(object, context) {
          const asset = expectKind(object, "media.asset");
          if (
            options.mediaAssetSourceResolver === undefined ||
            asset.mimeType === "video/mp4"
          ) {
            return <MediaAssetPlaceholderRenderer object={asset} />;
          }
          try {
            const source = cachedSources.resolve(
              asset,
              options.mediaAssetSourceResolver,
            );
            return (
              <MediaAssetRenderer
                object={asset}
                source={source}
                visualScale={context.visualScale ?? 1}
                zoom={context.zoom}
              />
            );
          } catch {
            cachedSources.delete(asset.assetId);
            return <MediaAssetPlaceholderRenderer object={asset} />;
          }
        },
      },
    ],
    {
      reconcileMediaAssets: (ids) => {
        cachedSources.retain(ids);
        for (const key of cachedSources.drainRetiredSourceKeys()) {
          rasterDecodeCache.discardSourceWhenUnused(key);
        }
      },
      dispose: () => {
        cachedSources.clear();
        for (const key of cachedSources.drainRetiredSourceKeys()) {
          rasterDecodeCache.discardSourceWhenUnused(key);
        }
      },
    },
  );
}
