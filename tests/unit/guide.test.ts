import { afterEach, describe, expect, it, vi } from "vitest";
import { geminiSuggest, guideFor } from "@/lib/server/guide";

/** A fetch stub answering like Gemini with `text` as the model output. */
function geminiReplies(text: string, ok = true) {
  return vi.fn(async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }), { status: ok ? 200 : 500 }));
}

describe("guideFor", () => {
  it("matches a known place by name, ignoring case and qualifiers", () => {
    expect(guideFor("Jaipur")).toMatchObject({ source: "guide", summary: expect.any(String) });
    expect(guideFor("jaipur, Rajasthan")?.places.length).toBeGreaterThan(0);
    expect(guideFor("Old Delhi")?.source).toBe("guide");
  });

  it("returns null for places it does not know", () => {
    expect(guideFor("Atlantis")).toBeNull();
  });
});

describe("geminiSuggest", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("returns null without an API key and never calls the network", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    expect(await geminiSuggest("Jaipur", "arriving by train")).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("parses and caps the model's JSON reply", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    const reply = {
      summary: "Pink City.",
      places: Array.from({ length: 10 }, (_, i) => `Place ${i}`),
      food: ["Dal baati"],
      tips: "not a list",
      stayHint: "2 days",
    };
    const fetchSpy = geminiReplies("```json\n" + JSON.stringify(reply) + "\n```");
    vi.stubGlobal("fetch", fetchSpy);
    const out = await geminiSuggest("Jaipur", "arriving by train");
    expect(out).toEqual({
      source: "gemini",
      summary: "Pink City.",
      places: reply.places.slice(0, 6),
      food: ["Dal baati"],
      tips: [],
      stayHint: "2 days",
    });
    const [, init] = fetchSpy.mock.calls[0] as unknown as [string, RequestInit];
    expect(new Headers(init.headers).get("x-goog-api-key")).toBe("test-key");
  });

  it("returns null when the service fails or replies with something unusable", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    vi.stubGlobal("fetch", geminiReplies("{}", false));
    expect(await geminiSuggest("Jaipur", "")).toBeNull();
    vi.stubGlobal("fetch", geminiReplies("not json"));
    expect(await geminiSuggest("Jaipur", "")).toBeNull();
    vi.stubGlobal("fetch", geminiReplies(JSON.stringify({ summary: "" })));
    expect(await geminiSuggest("Jaipur", "")).toBeNull();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Promise.reject(new Error("offline"))),
    );
    expect(await geminiSuggest("Jaipur", "")).toBeNull();
  });
});
