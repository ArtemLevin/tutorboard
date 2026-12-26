import { describe, expect, it } from "vitest";

import { readEnvironment } from "./environment";

describe("readEnvironment", () => {
  it.each(["development", "test", "production"] as const)(
    "accepts the %s stage",
    (stage) => {
      expect(readEnvironment(stage)).toEqual({
        boardApiBaseUrl: "/api/v1",
        features: {
          developmentDiagnostics: stage !== "production",
          documentSnapshots: true,
          geometryPrompt: true,
          handwrittenFunctions: stage !== "production",
          mathInkRecognition: false,
          mediaAssetImport: false,
          sharedHtmlWidgets: false,
          serverSync: stage === "production",
          smartInk: stage !== "production",
          smartInkDiagnostics: stage !== "production",
          solid3D: stage !== "production",
          solid3DLearning: false,
        },
        geometryOsBaseUrl: `${window.location.origin}/api/v1/geometryos`,
        mathInkApiBaseUrl: "/api/v1/formula-recognition",
        profile: "full",
        stage,
      });
    },
  );

  it("requires explicit rollout of shared HTML widgets", () => {
    expect(readEnvironment("production").features.sharedHtmlWidgets).toBe(
      false,
    );
    expect(
      readEnvironment("production", undefined, { sharedHtmlWidgets: "true" })
        .features.sharedHtmlWidgets,
    ).toBe(true);
    expect(() =>
      readEnvironment("production", undefined, { sharedHtmlWidgets: "maybe" }),
    ).toThrow("VITE_FEATURE_SHARED_HTML_WIDGETS");
  });

  it("fails fast for an unknown stage", () => {
    expect(() => readEnvironment("preview")).toThrow(
      "Unsupported VITE_APP_STAGE: preview",
    );
  });

  it("enforces the minimal board-only feature contract", () => {
    expect(
      readEnvironment(
        "production",
        undefined,
        {},
        undefined,
        undefined,
        "board",
      ),
    ).toMatchObject({
      features: {
        documentSnapshots: true,
        geometryPrompt: false,
        handwrittenFunctions: false,
        mathInkRecognition: false,
        mediaAssetImport: false,
        sharedHtmlWidgets: false,
        serverSync: true,
        smartInk: false,
        smartInkDiagnostics: false,
      },
      profile: "board",
    });

    expect(() =>
      readEnvironment(
        "production",
        undefined,
        { geometryPrompt: "true", serverSync: "false" },
        undefined,
        undefined,
        "board",
      ),
    ).toThrow(
      "Board profile feature conflict: VITE_FEATURE_SERVER_SYNC=false, VITE_FEATURE_GEOMETRY_PROMPT=true.",
    );
    expect(() =>
      readEnvironment(
        "production",
        undefined,
        {},
        undefined,
        undefined,
        "unknown",
      ),
    ).toThrow("Unsupported VITE_APP_PROFILE: unknown");
  });

  it("accepts only public HTTP(S) GeometryOS URLs", () => {
    expect(readEnvironment("test", "https://geometry.example.test")).toEqual({
      boardApiBaseUrl: "/api/v1",
      features: {
        developmentDiagnostics: true,
        documentSnapshots: true,
        geometryPrompt: true,
        handwrittenFunctions: true,
        mathInkRecognition: false,
        mediaAssetImport: false,
        sharedHtmlWidgets: false,
        serverSync: false,
        smartInk: true,
        smartInkDiagnostics: true,
        solid3D: true,
        solid3DLearning: false,
      },
      geometryOsBaseUrl: "https://geometry.example.test",
      mathInkApiBaseUrl: "/api/v1/formula-recognition",
      profile: "full",
      stage: "test",
    });
    expect(() =>
      readEnvironment("test", "https://user:secret@example.test"),
    ).toThrow("VITE_GEOMETRYOS_BASE_URL");
  });

  it("parses explicit feature flags and rejects ambiguous values", () => {
    expect(
      readEnvironment("production", undefined, {
        developmentDiagnostics: "1",
        documentSnapshots: "false",
        geometryPrompt: "0",
        handwrittenFunctions: "true",
        mathInkRecognition: "true",
        serverSync: "true",
        smartInk: "true",
        smartInkDiagnostics: "true",
        solid3D: "false",
      }).features,
    ).toEqual({
      developmentDiagnostics: true,
      documentSnapshots: false,
      geometryPrompt: false,
      handwrittenFunctions: true,
      mathInkRecognition: true,
      mediaAssetImport: false,
      sharedHtmlWidgets: false,
      serverSync: true,
      smartInk: true,
      smartInkDiagnostics: true,
      solid3D: false,
      solid3DLearning: false,
    });
    expect(() =>
      readEnvironment("test", undefined, { geometryPrompt: "perhaps" }),
    ).toThrow("VITE_FEATURE_GEOMETRY_PROMPT");
    expect(() =>
      readEnvironment("test", undefined, { handwrittenFunctions: "perhaps" }),
    ).toThrow("VITE_FEATURE_HANDWRITTEN_FUNCTIONS");
    expect(() =>
      readEnvironment("test", undefined, { mathInkRecognition: "perhaps" }),
    ).toThrow("VITE_FEATURE_MATH_INK_RECOGNITION");
    expect(
      readEnvironment("test", undefined, { mediaAssetImport: "true" }).features
        .mediaAssetImport,
    ).toBe(true);
    expect(() =>
      readEnvironment("test", undefined, { mediaAssetImport: "perhaps" }),
    ).toThrow("VITE_FEATURE_MEDIA_ASSET_IMPORT");
    expect(() =>
      readEnvironment("test", undefined, { smartInk: "perhaps" }),
    ).toThrow("VITE_FEATURE_SMART_INK");
    expect(() =>
      readEnvironment("test", undefined, {
        smartInkDiagnostics: "perhaps",
      }),
    ).toThrow("VITE_FEATURE_SMART_INK_DIAGNOSTICS");
    expect(() =>
      readEnvironment("test", undefined, { solid3D: "perhaps" }),
    ).toThrow("VITE_FEATURE_SOLID_3D");
  });

  it("suspends 3D exercises even when a stale deployment requests them", () => {
    for (const stage of ["development", "test", "production"] as const) {
      const features = readEnvironment(stage, undefined, {
        solid3D: "true",
        solid3DLearning: "true",
      }).features;
      expect(features.solid3D).toBe(true);
      expect(features.solid3DLearning).toBe(false);
    }
    expect(() =>
      readEnvironment("test", undefined, { solid3DLearning: "perhaps" }),
    ).toThrow("VITE_FEATURE_SOLID_3D_LEARNING");
  });

  it("keeps diagnostics subordinate to the Smart Ink release flag", () => {
    expect(
      readEnvironment("test", undefined, {
        smartInk: "false",
        smartInkDiagnostics: "true",
      }).features,
    ).toMatchObject({
      smartInk: false,
      smartInkDiagnostics: false,
    });
  });

  it("accepts only same-origin board and formula recognition API paths", () => {
    const configured = readEnvironment(
      "test",
      undefined,
      {},
      "/platform/api/v1",
      "/platform/api/v1/formula-recognition",
    );
    expect(configured.boardApiBaseUrl).toBe("/platform/api/v1");
    expect(configured.mathInkApiBaseUrl).toBe(
      "/platform/api/v1/formula-recognition",
    );
    expect(() =>
      readEnvironment(
        "test",
        undefined,
        {},
        "https://boards.example.test/api/v1",
      ),
    ).toThrow("VITE_BOARD_API_BASE_URL");
    expect(() =>
      readEnvironment(
        "test",
        undefined,
        {},
        "/api/v1",
        "https://ocr.example/v1",
      ),
    ).toThrow("VITE_MATH_INK_API_BASE_URL");
    expect(() =>
      readEnvironment(
        "test",
        undefined,
        {},
        "/api/v1",
        "/api/v1/formula-recognition?token=secret",
      ),
    ).toThrow("VITE_MATH_INK_API_BASE_URL");
  });
});
