import { describe, expect, it } from "vitest";
import { readJsonObject } from "./json-request";

function request(body: string, type = "application/json") {
  return new Request("http://localhost/api/register", {
    method: "POST",
    headers: { "Content-Type": type },
    body,
  });
}

describe("JSON account requests", () => {
  it("accepts a UTF-8 JSON object with a charset parameter", async () => {
    expect(await readJsonObject(request('{"text":"тест"}', "application/json; charset=utf-8"))).toEqual({ text: "тест" });
  });

  it("rejects plaintext, malformed JSON, non-object bodies and oversized objects", async () => {
    for (const input of [
      request('{"email":"learn@example.test"}', "text/plain"),
      request("{"),
      request("[]"),
      request(JSON.stringify({ value: "я".repeat(2048) })),
    ]) {
      expect(await readJsonObject(input)).toBeNull();
    }
  });
});
