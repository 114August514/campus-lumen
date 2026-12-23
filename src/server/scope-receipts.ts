import { createHash } from "node:crypto";
import { access, mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { Field, type OpportunityScope } from "../domain/opportunity-evidence";
import type { OpportunityMention } from "../domain/opportunities";

type ScopeRecord = Pick<OpportunityMention, "title" | "kind"> & { scope: OpportunityScope };

/** Public span provenance only. The immutable version fixes the text at each
 * offset. Never store goals, conditions, alias decisions or model credentials. */
function fingerprint({ kind, title, scope }: ScopeRecord) {
  const fields = Field.options.map((key) => {
    const e = scope.fields[key];
    return e ? [key, e.start, e.end] : null;
  });
  const record = [
    title.sourceVersionId,
    kind,
    title.start,
    title.end,
    scope.start,
    scope.end,
    fields,
  ];
  return createHash("sha256").update(JSON.stringify(record)).digest("hex");
}

export interface ScopeReceipts {
  issue(record: ScopeRecord): Promise<void>;
  has(record: ScopeRecord): Promise<boolean>;
}

/** Re-creatable receipts bind prose requests to the precise excerpts emitted
 * by the resolver. Tables can be reconstructed without a receipt. */
export function scopeReceipts(directory?: string): ScopeReceipts {
  const issued = new Set<string>();
  return {
    async issue(record) {
      const id = fingerprint(record);
      if (!directory) {
        issued.add(id);
        return;
      }
      await mkdir(directory, { recursive: true, mode: 0o700 });
      await writeFile(join(directory, id), "", { flag: "a", mode: 0o600 });
    },
    async has(record) {
      const id = fingerprint(record);
      if (!directory) return issued.has(id);
      try {
        await access(join(directory, id));
        return true;
      } catch {
        return false;
      }
    },
  };
}
