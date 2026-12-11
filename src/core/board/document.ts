import type { BoardGroup } from "./groups";
import type { GeometryImportRecord } from "./geometry-imports";
import type {
  BoardObjectId,
  DocumentId,
  GeometryImportId,
  GroupId,
  SolidLearningAttemptId,
} from "./identifiers";
import type { BoardObject } from "./objects";
import type { Solid3DRecord } from "../solid-3d/definitions";
import type { Solid3DId } from "./identifiers";
import type { Solid3DLearningAttempt } from "../solid-3d-learning/types";
import {
  boardZoomBounds,
  defaultViewport,
  type ViewportState,
} from "./primitives";
import { isIsoTimestamp } from "./timestamps";

export const boardDocument14SchemaVersion = "1.4" as const;
export const boardDocument15SchemaVersion = "1.5" as const;
export const boardDocumentSchemaVersion = "1.6" as const;
export const boardDocument16SchemaVersion = boardDocumentSchemaVersion;

export interface BoardDocument {
  readonly createdAt: string;
  readonly geometryImports: Readonly<
    Partial<Record<GeometryImportId, GeometryImportRecord>>
  >;
  readonly groups: Readonly<Partial<Record<GroupId, BoardGroup>>>;
  readonly id: DocumentId;
  readonly objects: Readonly<Partial<Record<BoardObjectId, BoardObject>>>;
  readonly order: readonly BoardObjectId[];
  readonly solidModels: Readonly<Partial<Record<Solid3DId, Solid3DRecord>>>;
  readonly solidLearningAttempts: Readonly<
    Partial<Record<SolidLearningAttemptId, Solid3DLearningAttempt>>
  >;
  readonly schemaVersion: typeof boardDocumentSchemaVersion;
  readonly title: string;
  readonly updatedAt: string;
  readonly viewport: ViewportState;
}

export type BoardDocument15 = Omit<BoardDocument, "schemaVersion"> & {
  readonly schemaVersion: typeof boardDocument15SchemaVersion;
};
export type BoardDocument16 = BoardDocument;

export interface CreateBoardDocumentInput {
  readonly createdAt: string;
  readonly id: DocumentId;
  readonly title: string;
}

export function createEmptyBoardDocument(
  input: CreateBoardDocumentInput,
): BoardDocument {
  if (input.title.length === 0 || input.title.length > 256) {
    throw new RangeError("Board document title must contain 1–256 characters.");
  }

  if (!isIsoTimestamp(input.createdAt)) {
    throw new TypeError(
      "Board document creation time must be an ISO timestamp.",
    );
  }

  return {
    schemaVersion: boardDocumentSchemaVersion,
    id: input.id,
    title: input.title,
    createdAt: input.createdAt,
    updatedAt: input.createdAt,
    viewport: defaultViewport,
    objects: {},
    order: [],
    groups: {},
    geometryImports: {},
    solidModels: {},
    solidLearningAttempts: {},
  };
}

// A fresh user board starts fully zoomed in; neutral document seeds and
// existing snapshots keep their original viewport.
export function createNewBoardDocument(
  input: CreateBoardDocumentInput,
): BoardDocument {
  return {
    ...createEmptyBoardDocument(input),
    viewport: { ...defaultViewport, zoom: boardZoomBounds.maximum },
  };
}
