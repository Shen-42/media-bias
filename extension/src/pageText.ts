// What the popup reads from the tab. The reading itself is done by the injected highlighter
// (content/highlighter.ts, `read`), which also marks the page, so both use the same text.
export interface PageText {
  title: string;
  text: string;
  lang: string;
  kind: "html" | "pdf";
}

// A page the popup could not read. `restricted` and `pdf`: Chrome refused. `failed`: the
// reading itself threw. The error's own text is never kept: it can hold the page's address.
export class PageError extends Error {
  constructor(readonly kind: "restricted" | "pdf" | "failed") {
    super(kind);
  }
}

// Pages Chrome will not let an extension read, known from the address alone.
export function restricted(url: string): boolean {
  return !/^(https?|file):/i.test(url) || /^https?:\/\/chromewebstore\.google\.com(\/|$)/i.test(url);
}

// The address without the part after "#": the same page for saving and marking. A part that
// starts with "#/" or "#!" stays: some sites keep the page's own address there.
export const pageOf = (url: string) => url.split(/#(?![/!])/)[0];
