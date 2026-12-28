import { useEffect, useRef, useState } from "react";
import {
  loadAiStatus,
  maximumAiPromptLength,
  readAiImage,
  type AiImage,
  type AiRequest,
  type AiStatus,
} from "../html-widget-ai";

export function AiWidgetForm({
  onGenerate,
  onCancel,
  pending,
  revisionFormat,
}: {
  readonly onGenerate: (
    request: AiRequest,
    token: string,
    autoRun: boolean,
  ) => void;
  readonly onCancel: () => void;
  readonly pending: boolean;
  readonly revisionFormat?: "html" | "svg";
}) {
  const [status, setStatus] = useState<AiStatus | null>(null);
  const [statusError, setStatusError] = useState("");
  const [provider, setProvider] = useState<AiRequest["provider"]>("ollama");
  const [format, setFormat] = useState<AiRequest["format"]>(
    revisionFormat ?? "auto",
  );
  const [prompt, setPrompt] = useState("");
  const [image, setImage] = useState<AiImage | null>(null);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState("");
  const [cloudConsent, setCloudConsent] = useState(false);
  const [autoRun, setAutoRun] = useState(false);
  const imageRequest = useRef({ generation: 0 });
  useEffect(() => {
    const controller = new AbortController();
    const requests = imageRequest.current;
    void loadAiStatus(controller.signal).then(
      (value) => {
        if (!controller.signal.aborted) setStatus(value);
      },
      () => {
        if (!controller.signal.aborted)
          setStatusError(
            "AI-шлюз недоступен. Запустите Solo через Start-Solo.cmd.",
          );
      },
    );
    return () => {
      controller.abort();
      requests.generation++;
    };
  }, []);
  const config = status?.providers.find((item) => item.id === provider);
  const acceptImage = (file: File) => {
    const id = ++imageRequest.current.generation;
    setReading(true);
    setImage(null);
    setCloudConsent(false);
    setError("");
    void readAiImage(file).then(
      (value) => {
        if (id !== imageRequest.current.generation) return;
        setImage(value);
        setReading(false);
      },
      (reason: unknown) => {
        if (id !== imageRequest.current.generation) return;
        setReading(false);
        setError(reason instanceof Error ? reason.message : "Ошибка чтения.");
      },
    );
  };
  const ready =
    !pending &&
    !reading &&
    status !== null &&
    config?.configured &&
    (image === null || config.vision) &&
    (prompt.trim() !== "" || image !== null) &&
    (provider !== "yandex" || cloudConsent);
  return (
    <form
      className="html-widget-ai-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (ready && status)
          onGenerate(
            { provider, format, prompt, image, cloudConsent },
            status.token,
            autoRun,
          );
      }}
      onPaste={(event) => {
        const file = Array.from(event.clipboardData.files).find((item) =>
          item.type.startsWith("image/"),
        );
        if (file) {
          event.preventDefault();
          acceptImage(file);
        }
      }}
    >
      {revisionFormat ? (
        <>
          <h2>Доработка виджета с ИИ</h2>
          <p>
            Передаётся текущий исходный код выбранного виджета. Остальные
            объекты доски не отправляются.
          </p>
        </>
      ) : null}
      <div className="html-widget-ai-options">
        <label>
          Модель
          <select
            value={provider}
            onChange={(event) => {
              setProvider(
                event.target.value === "yandex" ? "yandex" : "ollama",
              );
              setCloudConsent(false);
            }}
          >
            <option value="ollama">Ollama · локально</option>
            <option value="yandex">Yandex AI Studio · облако</option>
          </select>
        </label>
        <label>
          Формат
          <select
            value={format}
            onChange={(event) => {
              const value = event.target.value;
              setFormat(value === "html" || value === "svg" ? value : "auto");
            }}
          >
            <option value="auto">Авто</option>
            <option value="html">HTML</option>
            <option value="svg">SVG</option>
          </select>
        </label>
      </div>
      <p role="status">
        {statusError ||
          (status === null
            ? "Проверка настроек…"
            : config?.configured
              ? `${config.model} · ${config.vision ? "текст и изображение" : "только текст"}`
              : "Модель не настроена. См. README.")}
      </p>
      <label>
        {revisionFormat ? "Что изменить?" : "Запрос"}
        <textarea
          autoFocus
          aria-label="Запрос для ИИ"
          maxLength={maximumAiPromptLength}
          value={prompt}
          onChange={(event) => {
            setPrompt(event.target.value);
            setCloudConsent(false);
          }}
          placeholder={
            revisionFormat
              ? "Например, добавь сечение, подпиши вершины или объясни решение по шагам"
              : "Например, построй интерактивный график или реши задачу на фото"
          }
        />
      </label>
      <div
        className="html-widget-ai-drop"
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          const file = event.dataTransfer.files[0];
          if (file) acceptImage(file);
        }}
      >
        {image ? (
          <img
            alt="Прикреплённое изображение"
            src={`data:${image.mime};base64,${image.base64}`}
          />
        ) : (
          <p>Вставьте фото Ctrl+V, перетащите или выберите файл.</p>
        )}
        <label className="html-widget-file">
          <span>Выбрать изображение</span>
          <input
            type="file"
            aria-label="Изображение для ИИ"
            accept="image/png,image/jpeg,image/webp"
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (file) acceptImage(file);
            }}
          />
        </label>
        {image || reading ? (
          <button
            type="button"
            onClick={() => {
              imageRequest.current.generation++;
              setImage(null);
              setReading(false);
              setCloudConsent(false);
            }}
          >
            Удалить изображение
          </button>
        ) : null}
        {reading ? <span role="status">Чтение…</span> : null}
      </div>
      {image && config?.configured && !config.vision ? (
        <p role="alert">Для фото нужна vision-модель. См. README.</p>
      ) : null}
      {error && <p role="alert">{error}</p>}
      {provider === "yandex" && (
        <label className="html-widget-ai-check">
          <input
            type="checkbox"
            checked={cloudConsent}
            onChange={(event) => setCloudConsent(event.target.checked)}
          />
          Разрешаю отправить запрос
          {revisionFormat ? ", текущий код виджета" : ""} и приложенное фото в
          Yandex AI Studio (возможна тарификация).
        </label>
      )}
      <label className="html-widget-ai-check">
        <input
          type="checkbox"
          checked={autoRun}
          onChange={(event) => setAutoRun(event.target.checked)}
        />
        Автоматически запустить сгенерированный код в изолированном фрейме
      </label>
      <div className="html-widget-editor-actions">
        <button type="button" onClick={onCancel}>
          Отмена
        </button>
        <button type="submit" disabled={!ready}>
          {revisionFormat ? "Доработать на доске" : "Сгенерировать на доске"}
        </button>
      </div>
    </form>
  );
}
