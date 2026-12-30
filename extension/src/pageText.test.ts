import { expect, it } from "vitest";
import { pageOf, restricted } from "./pageText";

it("knows from the address which pages Chrome will not let an extension read", () => {
  for (const url of ["chrome://extensions", "about:blank", "", "https://chromewebstore.google.com/detail/x", "view-source:https://a.example"]) {
    expect(restricted(url), url).toBe(true);
  }
  for (const url of ["https://news.example/crash", "http://news.example", "file:///tmp/a.html"]) {
    expect(restricted(url), url).toBe(false);
  }
});

it("treats a change after # as the same page", () => {
  expect(pageOf("https://news.example/crash#comments")).toBe("https://news.example/crash");
  expect(pageOf("https://news.example/#/story/1")).toBe("https://news.example/#/story/1");
  expect(pageOf("https://news.example/#!story/1")).toBe("https://news.example/#!story/1");
  expect(pageOf("https://news.example/crash?page=2")).toBe("https://news.example/crash?page=2");
});
