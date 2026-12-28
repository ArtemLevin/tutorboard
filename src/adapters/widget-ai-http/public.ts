import { z } from "zod";

const providerSchema = z.object({
  id: z.enum(["ollama", "yandex"]),
  model: z.string(),
  configured: z.boolean(),
  vision: z.boolean(),
});
const statusSchema = z.object({
  token: z.string().min(1),
  providers: z.array(providerSchema),
});
export type AiProvider = z.infer<typeof providerSchema>;
export type AiStatus = z.infer<typeof statusSchema>;
export type AiImage = { readonly mime: string; readonly base64: string };
export type AiRequest = {
  readonly provider: AiProvider["id"];
  readonly prompt: string;
  readonly format: "auto" | "html" | "svg";
  readonly image: AiImage | null;
  readonly cloudConsent: boolean;
  readonly contextSource?: string;
};
export const maximumAiImageBytes = 3 * 1024 * 1024;
export const maximumAiPromptLength = 8000;
const api = "/api/solo/widget-ai";

export async function loadAiStatus(signal: AbortSignal): Promise<AiStatus> {
  const response = await fetch(`${api}/status`, {
    headers: { "X-TutorBoard-AI": "1" },
    signal,
    cache: "no-store",
    redirect: "error",
  });
  if (!response.ok)
    throw new Error("AI-шлюз недоступен. Запустите Solo через Start-Solo.cmd.");
  return statusSchema.parse(await response.json());
}

export async function generateAiMarkup(
  request: AiRequest,
  token: string,
  signal: AbortSignal,
): Promise<string> {
  const response = await fetch(`${api}/generate`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-TutorBoard-AI": token,
    },
    body: JSON.stringify(request),
    signal: AbortSignal.any([signal, AbortSignal.timeout(150_000)]),
    cache: "no-store",
    redirect: "error",
  });
  const body: unknown = await response.json();
  if (!response.ok) {
    const error = z.object({ error: z.string() }).safeParse(body);
    throw new Error(error.success ? error.data.error : "Генерация не удалась.");
  }
  const { source } = z.object({ source: z.string() }).parse(body);
  return source;
}
