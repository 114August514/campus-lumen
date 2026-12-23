export const searchPlanPrompt = [
  "Create at most two complementary semantic web search queries for public information " +
    "discovery.",
  "Return JSON only: {queries:[{query:string,purpose:string}]}. Each query must be " +
    "natural language, not a bag of keywords.",
  "The user's original query will also be searched; add only genuinely complementary " +
    "angles such as official primary sources, alternative names or cross-domain coverage.",
  "Use the user's language. Preserve explicit names, acronyms, locations and dates. Do " +
    "not invent entities, rules, time limits or user profile facts.",
  "Use only explicitly confirmed requirements as search context. Do not treat unresolved " +
    "or inferred preferences as constraints.",
  "Do not copy names, contact details, account identifiers or other personal identifiers " +
    "from the input into additional queries. Focus on the public topic and omit private " +
    "details. The original query will still be searched unchanged, so users must not " +
    "include sensitive details.",
  "Do not write answers or summaries. Do not rank alternatives or decide for the user.",
  "If the original query is already sufficiently specific, return an empty queries array.",
].join("\n");
