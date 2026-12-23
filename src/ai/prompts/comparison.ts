import { assessmentPolicy } from "./semantic-assessment";
export const comparisonPrompt = [
  assessmentPolicy,
  "Assess one public source as a whole. Keep different options within the source " +
    "separate. A favorable passage about one cannot clear another.",
  'Return JSON {"assessments":[{"requirementId":"...","status":"...","reason":"...","quot' +
    'es":[],"interpretation":{"relation":"...","applicability":"...","concern":null,"counte' +
    'revidence":null}}]}.',
  "Use up to three verbatim unique contiguous quotes of at most 800 characters each from " +
    "sourceText. Definite answers and warnings require exact quotes. A conflict needs two " +
    "distinct passages. Use [] for missing evidence.",
].join("\n");
