export interface PageText {
  title: string;
  text: string;
  lang: string;
}

// Runs inside the page through chrome.scripting.executeScript, so it must not use
// imports or anything outside its own body.
export function pageText(): PageText {
  const root = document.querySelector("article") || document.querySelector("main") || document.body;
  const h1 = document.querySelector("h1");
  return {
    title: (h1 && h1.innerText.trim()) || document.title,
    text: root.innerText,
    lang: (document.documentElement.lang || "en").slice(0, 2).toLowerCase(),
  };
}
