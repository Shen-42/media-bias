import type { Block } from "./content";

// "What the experiments found": the two experiments' own figures, as approved in
// docs/designs/extension-newcomer.md, Appendix A. This is the only file in the extension
// that holds typed percentages (copy.test.ts). None of them is a Toronto figure.
export const PAPERS = ["https://doi.org/10.1016/j.trip.2019.100073", "https://doi.org/10.55329/oyoz9269"];

export const STUDIES: Block[] = [
  "Two experiments gave people one of three versions of a made-up crash story. Each reader then split 100% of the responsibility for the crash between the driver, the pedestrian and “other”.",
  [
    { text: "Goddard and colleagues (2019) tested 999 adults in the United States.", link: PAPERS[0] },
    { text: "von Schneidemesser and Caviola (2025) tested 1,537 adults in Germany.", link: PAPERS[1] },
  ],
  "The figures below compare the first two versions: the original wording and a rewrite. In both studies, people who read the rewrite gave the driver more of the responsibility and the pedestrian less.",
  [
    "United States: the driver went from 50% to 66%, and the pedestrian from 43% to 30%.",
    "Germany: the driver went from 44% to 48%, and the pedestrian from 49% to 44%.",
  ],
  "What to keep in mind:",
  [
    "Each rewrite changed several things at once. No study tested one of this tool's patterns alone.",
    "The US rewrite also removed a detail about the pedestrian's dark clothing, so it changed more than wording.",
    "The third version added context about road safety. In the US study it lowered the driver's share to 55% and raised “other” from 5% to 17%. In the German study the driver's share rose to 55%, but that version also removed the statement that the driver “overlooked” the pedestrian, so its result can't be credited to context alone.",
    "The stories were written for the experiments. This tool has not measured its own readers, and it does not check for context.",
  ],
];
