import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
// Explicit flags protect the offline release from inherited .env settings.
const env = {
  ...process.env,
  VITE_APP_STAGE: "production",
  VITE_APP_PROFILE: "full",
  VITE_BASE_PATH: "/",
  VITE_BOARD_API_BASE_URL: "/api/v1",
  VITE_GEOMETRYOS_BASE_URL: "/api/v1/geometryos/",
  VITE_MATH_INK_API_BASE_URL: "/api/v1/formula-recognition",
  VITE_FEATURE_DEV_DIAGNOSTICS: "false",
  VITE_FEATURE_DOCUMENT_SNAPSHOTS: "true",
  VITE_FEATURE_GEOMETRY_PROMPT: "false",
  VITE_FEATURE_HANDWRITTEN_FUNCTIONS: "true",
  VITE_FEATURE_MATH_INK_RECOGNITION: "false",
  VITE_FEATURE_MEDIA_ASSET_IMPORT: "false",
  VITE_FEATURE_SERVER_SYNC: "false",
  VITE_FEATURE_WIDGET_AI: "true",
  VITE_FEATURE_SHARED_HTML_WIDGETS: "false",
  VITE_FEATURE_SMART_INK: "true",
  VITE_FEATURE_SMART_INK_DIAGNOSTICS: "false",
  VITE_FEATURE_SOLID_3D: "true",
  VITE_FEATURE_SOLID_3D_LEARNING: "false",
};

for (const args of [
  ["node_modules/typescript/bin/tsc", "-b"],
  ["node_modules/vite/bin/vite.js", "build", "--emptyOutDir"],
]) {
  const result = spawnSync(process.execPath, args, {
    cwd: root,
    env,
    stdio: "inherit",
  });
  if (result.error) {
    console.error(result.error);
    process.exit(1);
  }
  if (result.status !== 0) process.exit(result.status ?? 1);
}
writeFileSync(
  new URL("../dist/solo-release.json", import.meta.url),
  JSON.stringify({
    profile: "solo",
    serverSync: false,
    sharedHtmlWidgets: false,
  }) + "\n",
);
