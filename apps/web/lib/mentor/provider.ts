import { env } from "node:process";
import { setTimeout as delay } from "node:timers/promises";

type ProviderErrorCode = "configuration" | "timeout" | "rate_limited" | "unavailable" | "invalid_response";

const errorMessages: Record<ProviderErrorCode, string> = {
  configuration: "Наставник не настроен.",
  timeout: "Наставник не успел ответить.",
  rate_limited: "Лимит облачного наставника исчерпан. Попробуйте позже.",
  unavailable: "Наставник временно недоступен.",
  invalid_response: "Наставник вернул некорректный ответ.",
};

export class MentorProviderError extends Error {
  constructor(readonly code: ProviderErrorCode, readonly status?: number) {
    super(errorMessages[code]);
    this.name = "MentorProviderError";
  }
}

type MentorReplyRequest = {
  system: string;
  context: string;
  model?: "fast" | "smart";
  mockReply: string;
};

const timeoutMs = 12_000;
const retryDelayMs = 250;
const transientStatuses = new Set([502, 503, 504]);
const transientNetworkCodes = new Set([
  "EAI_AGAIN", "ECONNRESET", "ECONNREFUSED", "ETIMEDOUT", "EPIPE", "UND_ERR_SOCKET",
  "UND_ERR_CONNECT_TIMEOUT", "UND_ERR_HEADERS_TIMEOUT", "UND_ERR_BODY_TIMEOUT",
]);
const maxResponseBytes = 32 * 1024;
const maxCompletionTokens = { fast: 768, smart: 1_536 };

function getEndpoint(baseUrl: string) {
  const url = URL.parse(baseUrl);
  if (!url || url.protocol !== "https:" || url.username || url.password || url.search || url.hash) {
    throw new MentorProviderError("configuration");
  }
  url.pathname = `${url.pathname.replace(/\/+$/, "")}/chat/completions`;
  return url;
}

async function readReply(response: Response) {
  if (!response.ok) {
    void response.body?.cancel().catch(() => undefined);
    throw new MentorProviderError(response.status === 429 ? "rate_limited" : "unavailable", response.status);
  }

  const reader = response.body?.getReader();
  if (!reader) throw new MentorProviderError("invalid_response");

  const decoder = new TextDecoder();
  let bytes = 0;
  let json = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxResponseBytes) {
        void reader.cancel().catch(() => undefined);
        throw new MentorProviderError("invalid_response");
      }
      json += decoder.decode(value, { stream: true });
    }
    json += decoder.decode();
  } finally {
    reader.releaseLock();
  }

  try {
    const data = JSON.parse(json) as { choices?: { finish_reason?: unknown; message?: { content?: unknown } }[] } | null;
    const choice = Array.isArray(data?.choices) ? data.choices[0] : undefined;
    const content = choice?.message?.content;
    if (choice?.finish_reason !== undefined && choice.finish_reason !== "stop") {
      throw new MentorProviderError("invalid_response");
    }
    if (typeof content === "string" && content.trim()) return content.trim();
  } catch {
    throw new MentorProviderError("invalid_response");
  }
  throw new MentorProviderError("invalid_response");
}

function shouldRetry(error: unknown) {
  if (error instanceof MentorProviderError) {
    return error.code === "unavailable" && error.status !== undefined && transientStatuses.has(error.status);
  }
  if (!(error instanceof Error)) return false;
  const cause = error.cause instanceof Error ? error.cause : error;
  return "code" in cause && typeof cause.code === "string" && transientNetworkCodes.has(cause.code);
}

export async function generateMentorReply({ system, context, model = "fast", mockReply }: MentorReplyRequest) {
  const provider = env.AI_PROVIDER ?? "mock";
  if (provider === "mock") return mockReply;
  if (provider !== "openai") throw new MentorProviderError("configuration");

  const key = env.AI_API_KEY?.trim();
  const baseUrl = env.AI_BASE_URL?.trim();
  const modelName = (model === "fast" ? env.AI_MODEL_FAST : env.AI_MODEL_SMART)?.trim();
  const reasoningEffort = env.AI_REASONING_EFFORT?.trim() || undefined;
  if (!key || !baseUrl || !modelName) throw new MentorProviderError("configuration");
  const endpoint = getEndpoint(baseUrl);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const options = {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: modelName,
      messages: [{ role: "system", content: system }, { role: "user", content: context }],
      max_completion_tokens: maxCompletionTokens[model],
      reasoning_effort: reasoningEffort,
      stream: false,
    }),
    cache: "no-store",
    redirect: "error",
    signal: controller.signal,
  } satisfies RequestInit;
  const request = async () => readReply(await fetch(endpoint, options));
  try {
    try {
      return await request();
    } catch (error) {
      if (controller.signal.aborted || !shouldRetry(error)) throw error;
      await delay(retryDelayMs, undefined, { signal: controller.signal });
      return await request();
    }
  } catch (error) {
    if (controller.signal.aborted) throw new MentorProviderError("timeout");
    if (error instanceof MentorProviderError) throw error;
    throw new MentorProviderError("unavailable");
  } finally {
    clearTimeout(timer);
  }
}
