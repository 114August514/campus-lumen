<script setup>
const verify =
  "export function verifiesEvidence(e: Evidence, version: SourceVersion): boolean {\n  return e.sourceVersionId === version.id && e.start >= 0 &&\n    e.end > e.start && e.end <= version.content.length &&\n    version.content.slice(e.start, e.end) === e.quote;\n}";
const proof =
  'const proof=interpretation.counterevidence;\n  if (status==="violated") {\n    if (!proof || !condition.includes(proof.conditionQuote) ||\n        !cited.some(q=>q.includes(proof.sourceQuote))) return "unknown";\n  } else if (proof) return "unknown";\n  return status;';
</script>
<template>
  <div class="checks">
    <section>
      <div>
        <h2>引用定位</h2>
        <p>同一版本、有效区间、逐字相符。</p>
      </div>
      <pre>{{ verify }}</pre>
    </section>
    <section>
      <div>
        <h2>条件冲突</h2>
        <p>核对需求和引文中的两处片段。依据不足，保留待核验。</p>
      </div>
      <pre>{{ proof }}</pre>
    </section>
  </div>
</template>
