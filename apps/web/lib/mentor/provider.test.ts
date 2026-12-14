import { afterEach, describe, expect, it, vi } from "vitest";
import { generateMentorReply, MentorProviderError } from "./provider";

const request = {
  system: "Дай наводящий вопрос.",
  context: "Как проверить состояние службы?",
  mockReply: "Как можно узнать, запущена ли служба?",
};
const testKey = "test-key-not-for-production";

function configureProvider(base = "https://api.example.test/v1/") {
  vi.stubEnv("AI_PROVIDER", "openai");
  vi.stubEnv("AI_BASE_URL", base);
  vi.stubEnv("AI_API_KEY", testKey);
  vi.stubEnv("AI_MODEL_FAST", "fast-model");
  vi.stubEnv("AI_MODEL_SMART", "smart-model");
  vi.stubEnv("AI_REASONING_EFFORT", undefined);
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("mentor provider", () => {
  it.each([undefined, "mock"])("returns the supplied mock reply in %s mode without a network request", async (mode) => {
    configureProvider();
    vi.stubEnv("AI_PROVIDER", mode);
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(generateMentorReply(request)).resolves.toBe(request.mockReply);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([["fast", "fast-model", 768], ["smart", "smart-model", 1_536]] as const)(
    "uses the configured %s model, keeps the API key in the auth header, and bounds output tokens",
    async (model, expectedModel, maxTokens) => {
      configureProvider();
      const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(Response.json({
        choices: [{ finish_reason: "stop", message: { content: " Что показывает состояние службы? " } }],
      }));
      vi.stubGlobal("fetch", fetchMock);

      await expect(generateMentorReply({ ...request, model })).resolves.toBe("Что показывает состояние службы?");
      const [url, options] = fetchMock.mock.calls[0];
      expect(String(url)).toBe("https://api.example.test/v1/chat/completions");
      expect(options).toMatchObject({
        method: "POST",
        headers: { Authorization: `Bearer ${testKey}`, "Content-Type": "application/json" },
        redirect: "error",
      });
      expect(JSON.parse(String(options?.body))).toEqual({
        model: expectedModel,
        messages: [{ role: "system", content: request.system }, { role: "user", content: request.context }],
        max_completion_tokens: maxTokens,
        stream: false,
      });
    },
  );

  it("requests the configured reasoning effort and returns only the final content", async () => {
    configureProvider();
    vi.stubEnv("AI_REASONING_EFFORT", " low ");
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(Response.json({
      choices: [{
        finish_reason: "stop",
        message: { content: '{"source":0,"focus":1}', reasoning: "Internal reasoning" },
      }],
    }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(generateMentorReply(request)).resolves.toBe('{"source":0,"focus":1}');
    const [, options] = fetchMock.mock.calls[0];
    expect(JSON.parse(String(options?.body))).toMatchObject({ reasoning_effort: "low" });
  });

  it.each([["http://api.example.test/v1"], ["https://api.example.test/v1?query=value"]])(
    "rejects the base URL %s before making a request",
    async (base) => {
      configureProvider(base);
      const fetchMock = vi.fn();
      vi.stubGlobal("fetch", fetchMock);

      await expect(generateMentorReply(request)).rejects.toMatchObject({ code: "configuration" });
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it.each([[400, "unavailable"], [401, "unavailable"], [403, "unavailable"], [429, "rate_limited"], [500, "unavailable"]])(
    "sanitizes an upstream status %i without reading its body",
    async (status, code) => {
      configureProvider();
      const upstream = new Response(`upstream details mentioning ${testKey}`, { status });
      const getReader = vi.spyOn(upstream.body!, "getReader");
      const fetchMock = vi.fn().mockResolvedValue(upstream);
      vi.stubGlobal("fetch", fetchMock);

      const result = await generateMentorReply(request).catch((error: unknown) => error);
      expect(result).toBeInstanceOf(MentorProviderError);
      expect(result).toMatchObject({ code, status });
      expect(String(result)).not.toContain(testKey);
      expect(result).not.toHaveProperty("cause");
      expect(getReader).not.toHaveBeenCalled();
      expect(fetchMock).toHaveBeenCalledTimes(1);
    },
  );

  it("sanitizes errors thrown by fetch", async () => {
    configureProvider();
    const fetchMock = vi.fn().mockRejectedValue(new Error(testKey));
    vi.stubGlobal("fetch", fetchMock);

    const result = await generateMentorReply(request).catch((error: unknown) => error);
    expect(result).toMatchObject({ code: "unavailable" });
    expect(String(result)).not.toContain(testKey);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([502, 503, 504])("recovers from upstream status %i with one retry", async (status) => {
    configureProvider();
    const fetchMock = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status }))
      .mockResolvedValueOnce(Response.json({ choices: [{ message: { content: "Recovered" } }] }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(generateMentorReply(request)).resolves.toBe("Recovered");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][1]?.signal).toBe(fetchMock.mock.calls[1][1]?.signal);
  });

  it("retries a transient network failure at most once and strips the cause", async () => {
    configureProvider();
    const cause = Object.assign(new Error(testKey), { code: "ECONNRESET" });
    const fetchMock = vi.fn().mockRejectedValue(new TypeError("fetch failed", { cause }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await generateMentorReply(request).catch((error: unknown) => error);
    expect(result).toMatchObject({ code: "unavailable" });
    expect(String(result)).not.toContain(testKey);
    expect(result).not.toHaveProperty("cause");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["malformed JSON", () => new Response("{")],
    ["unexpected shape", () => Response.json({ choices: [{ message: { content: 3 } }] })],
    ["truncated reply", () => Response.json({ choices: [{ finish_reason: "length", message: { content: "Открой" } }] })],
    ["token budget spent on reasoning", () => Response.json({
      choices: [{ finish_reason: "length", message: { content: "", reasoning: "Internal reasoning" } }],
    })],
    ["oversize body", () => new Response("Я".repeat(17_000))],
  ] as const)("rejects an invalid upstream response with %s", async (_, response) => {
    configureProvider();
    const fetchMock = vi.fn().mockResolvedValue(response());
    vi.stubGlobal("fetch", fetchMock);

    await expect(generateMentorReply(request)).rejects.toMatchObject({ code: "invalid_response" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("aborts a stalled response body after the timeout", async () => {
    configureProvider();
    vi.useFakeTimers();
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (_, options) => {
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          options?.signal?.addEventListener("abort", () => controller.error(new Error(testKey)));
        },
      });
      return new Response(stream);
    });
    vi.stubGlobal("fetch", fetchMock);

    const check = expect(generateMentorReply(request)).rejects.toMatchObject({ code: "timeout" });
    await vi.advanceTimersByTimeAsync(12_000);
    await check;
    expect(fetchMock.mock.calls[0][1]?.signal?.aborted).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
