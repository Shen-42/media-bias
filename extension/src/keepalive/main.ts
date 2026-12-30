// An offscreen page with no content. While it is open, the shared labeler stays loaded after
// the popup closes. It closes when the labeler ends: on a failure, or after sitting idle.
import { type FromWorker, connectLabeler } from "../labeler";

connectLabeler().onmessage = (e: MessageEvent<FromWorker>) => {
  if (e.data.type === "failed") window.close();
};
