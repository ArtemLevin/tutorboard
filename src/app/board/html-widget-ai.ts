import {
  generateAiMarkup,
  maximumAiImageBytes,
  type AiImage,
  type AiRequest,
} from "../../adapters/widget-ai-http/public";
import { widgetSourceError } from "./html-widget-source";
export {
  loadAiStatus,
  maximumAiPromptLength,
  type AiImage,
  type AiRequest,
  type AiStatus,
} from "../../adapters/widget-ai-http/public";

export async function readAiImage(file: File): Promise<AiImage> {
  if (
    !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
    !file.size ||
    file.size > maximumAiImageBytes
  )
    throw new Error("Выберите PNG, JPEG или WebP до 3 МБ.");
  const url = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      typeof reader.result === "string"
        ? resolve(reader.result)
        : reject(new Error("Не удалось прочитать изображение."));
    reader.onerror = () =>
      reject(new Error("Не удалось прочитать изображение."));
    reader.readAsDataURL(file);
  });
  const prefix = `data:${file.type};base64,`;
  if (!url.startsWith(prefix))
    throw new Error("Не удалось прочитать изображение.");
  return { mime: file.type, base64: url.slice(prefix.length) };
}

export async function generateAiSource(
  request: AiRequest,
  token: string,
  signal: AbortSignal,
): Promise<string> {
  const source = await generateAiMarkup(request, token, signal);
  const error = widgetSourceError(source);
  if (error !== null) throw new Error(error);
  return source;
}
