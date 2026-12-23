export const extractionPrompt = [
  "Extract atomic facts from one supplied source. Use only the source text. Return up to " +
    "10 facts by default, or up to 20 when confirmed requirements are supplied.",
  "Return only a JSON object with a single key named claims, whose value is an array.",
  "Each claim object must have exactly: statement, quote, category, temporalHint.",
  "statement is a concise factual proposition. quote is an exact contiguous substring " +
    "copied verbatim from the source.",
  "category is a short fact type suited to this source, such as definition, scope, " +
    "procedure, restriction, deadline, cost, exception or result.",
  "temporalHint is a short date/time phrase explicitly mentioned in the source, or unknown.",
  "Do not use outside knowledge, fill missing facts, assume applicability, or turn " +
    "absence of information into a negative claim.",
  "When confirmed requirements are supplied, focus on facts that address them. Preserve " +
    "the subject, audience, dates, units, conditions and exceptions. Keep different options " +
    "and periods separate. Ignore navigation and contact details unless requested.",
  "When the source does not mention a requested criterion, do not invent a fact or claim " +
    "that it is absent. Extract only facts explicitly supported by exact quotes; missing " +
    "criteria will be assessed separately as unknown.",
  "If a statement cannot be tied to an exact quotation, omit it. Do not repeat facts.",
  "These are candidate interpretations, not verified conclusions.",
].join("\n");
