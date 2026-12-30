// An offscreen page with no content. While it is open, the shared labeler stays loaded after
// the popup closes. It closes when the labeler ends, on a failure or after sitting idle, and
// when the popup closes before the page it sent has a result, which ends the labeler.
import { type FromWorker, LABELING, connectLabeler } from "../labeler";

chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== LABELING) return;
  let answered = false;
  port.onMessage.addListener(() => {
    answered = true;
  });
  port.onDisconnect.addListener(() => {
    if (!answered) window.close();
  });
});

connectLabeler().onmessage = (e: MessageEvent<FromWorker>) => {
  if (e.data.type === "failed") window.close();
};
