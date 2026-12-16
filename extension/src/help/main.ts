import accuracy from "../accuracy.json";
import type { Accuracy } from "../copy";
import { render } from "./content";
import "./help.css";

// Bundled with the extension; nothing is fetched from the network.
render(document.getElementById("root")!, accuracy as Accuracy);
const target = location.hash && document.getElementById(location.hash.slice(1));
if (target) target.scrollIntoView();
