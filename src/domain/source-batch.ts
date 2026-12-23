// Per-document model input budget. This does not bound local reading or storage.
export const COMPARISON_TEXT_LIMIT = 16000;

// Capturing discovered web pages is independent of reading saved documents.
export const WEB_CAPTURE_LIMIT = 5;

// One interactive reading/comparison batch. Catalog size and multi-round research are independent.
export const SOURCE_BATCH_LIMIT = 4;

// The local readers return up to four excerpts per document for small batches.
export const localExcerptLimit = (count: number) => (count <= 2 ? 4 : 3);
export const MAX_LOCAL_PASSAGES = SOURCE_BATCH_LIMIT * localExcerptLimit(SOURCE_BATCH_LIMIT);

// Imports fill vacant slots only. Never displace a selection made before or during a refresh.
export function addToSelection(current: string[], additions: string[]) {
  const selected = new Set(current);
  for (const id of additions) {
    if (selected.size >= SOURCE_BATCH_LIMIT) break;
    selected.add(id);
  }
  return [...selected];
}
