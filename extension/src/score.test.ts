import { afterEach, describe, expect, it, vi } from "vitest";
import { ServerError, score } from "./score";

const page = { title: "Cyclist struck", text: "A cyclist was struck.", lang: "en" };

afterEach(() => vi.unstubAllGlobals());

describe("score", () => {
  it("posts the page and returns the sentences", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ sentences: [{ text: "x" }] })));
    vi.stubGlobal("fetch", fetchMock);
    expect(await score(page, "https://example.test/score")).toEqual([{ text: "x" }]);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://example.test/score");
    expect(JSON.parse(init.body)).toEqual(page);
  });

  it("raises ServerError on a non-OK status", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status: 503 })));
    await expect(score(page, "https://example.test/score")).rejects.toThrow(ServerError);
  });

  it("raises ServerError when the server cannot be reached", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    await expect(score(page, "https://example.test/score")).rejects.toThrow(/could not reach/);
  });
});
