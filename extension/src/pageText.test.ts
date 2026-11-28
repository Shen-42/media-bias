import { expect, it } from "vitest";
import { pageText } from "./pageText";

it("prefers the article element, the h1 and the page language", () => {
  document.documentElement.lang = "fr-CA";
  document.body.innerHTML = "<nav>Menu</nav><h1> Un cycliste happé </h1><article>Corps de l'article</article>";
  // jsdom has no layout, so innerText is undefined; mirror textContent for the test
  for (const el of document.querySelectorAll<HTMLElement>("h1, article")) {
    Object.defineProperty(el, "innerText", { value: el.textContent });
  }
  expect(pageText()).toEqual({ title: "Un cycliste happé", text: "Corps de l'article", lang: "fr" });
});
