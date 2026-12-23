import type { Interpretation } from "../../src/domain/semantic-assessment";

// Protocol fixtures, independent of input text. These cover grounding,
// mismatched claims and recovery. Live semantic checks use the real provider.
export const entails: Interpretation = {
  relation: "entails",
  applicability: "applies",
  concern: null,
};
export const contradicts: Interpretation = {
  relation: "contradicts",
  applicability: "applies",
  concern: null,
};
export const both: Interpretation = {
  relation: "conflicting",
  applicability: "applies",
  concern: null,
};
export const insufficient: Interpretation = {
  relation: "insufficient",
  applicability: "uncertain",
  concern: null,
};
export const outside: Interpretation = { ...insufficient, concern: "scope" };
export const denial = (conditionQuote: string, sourceQuote: string): Interpretation => ({
  ...contradicts,
  counterevidence: { kind: "explicit-negation", conditionQuote, sourceQuote },
});
export const wrongPeriod = (conditionQuote: string, sourceQuote: string): Interpretation => ({
  ...contradicts,
  concern: "time",
  counterevidence: { kind: "incompatible-value", conditionQuote, sourceQuote },
});
