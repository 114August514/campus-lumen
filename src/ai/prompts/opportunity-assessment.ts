import { assessmentPolicy } from "./semantic-assessment";
export const scopedAssessmentPrompt = [
  assessmentPolicy,
  "Assess ONE opportunity. Only the named fields are in scope. Never import facts from " +
    "the surrounding document. For a group assessment, respond for this member alone.",
  'Return JSON {"assessments":[{"requirementId":"...","status":"...","reason":"...","cita' +
    'tions":[],"interpretation":{"relation":"...","applicability":"...","concern":null,"cou' +
    'nterevidence":null}}]}.',
  "citations contains up to five distinct evidence keys. Cite the fields bearing the " +
    "actual statement, including relevant exceptions. Every definite answer needs support. " +
    "A conflict needs two distinct passages. Use [] if no supplied passage is relevant.",
].join("\n");
