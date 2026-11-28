import "./rules.css";

// Content is built from codebook.md and the accuracy report by scripts/build-rules.mjs
// (HTML-escaped there). Bundled with the extension; nothing is fetched from the network.
interface Section {
  id: string;
  title: string;
  html: string;
}

async function render() {
  const root = document.getElementById("root")!;
  const sections: Section[] = await (await fetch("/rules/content.json")).json();
  const nav = sections.map((s) => `<li><a href="#${s.id}">${s.title.replace(/</g, "&lt;")}</a></li>`).join("");
  root.innerHTML =
    `<h1>Crash framing labels: how it works</h1><nav aria-label="Contents"><ul>${nav}</ul></nav>` +
    sections.map((s) => `<section id="${s.id}"><h2>${s.title.replace(/</g, "&lt;")}</h2>${s.html}</section>`).join("");
  const target = location.hash && document.getElementById(location.hash.slice(1));
  if (target) {
    target.scrollIntoView();
    target.classList.add("target");
  }
}

render();
