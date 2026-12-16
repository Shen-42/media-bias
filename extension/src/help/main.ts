import reference from "../../../analysis/tables/score_reference.csv?raw";
import accuracy from "../accuracy.json";
import { type Accuracy, referenceFromCsv } from "../copy";
import { render } from "./content";
import "./help.css";

// Bundled with the extension; nothing is fetched from the network. The figures come from
// the data files: the accuracy check and the study's table.
render(document.getElementById("root")!, accuracy as Accuracy, referenceFromCsv(reference), chrome.runtime.getManifest().version);
