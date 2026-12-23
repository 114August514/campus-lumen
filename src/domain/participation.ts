/** Identity safety only. These are literal date shapes in version labels,
 * not a parser for requirements or evidence of eligibility. Never infer
 * equivalence between different free-text periods. */
const yearToken = /(?<!\d)20\d{2}(?!\d)/gu;
const edition = /^(20\d{2})\s*年?(?:\s*[-–—/至到~～]\s*(20\d{2})\s*年?)?$/u;
const normalized = (text: string) =>
  text.normalize("NFKC").trim().replace(/\s+/gu, " ").toLowerCase();

export function calendarYears(label: string) {
  return normalized(label).match(yearToken) ?? [];
}
function interval(label: string) {
  const match = edition.exec(label);
  if (match) return [Number(match[1]), Number(match[2] ?? match[1])] as const;
}

type Identity = { title: string; period?: string | undefined; timing?: string | undefined };

function compatibleLabels(labels: (string | undefined)[]) {
  const values = [...new Set(labels.filter((p): p is string => !!p).map(normalized))];
  if (values.length < 2) return true;
  const opaque = values.filter((v) => !interval(v));
  return opaque.length <= 1 && opaque.every((v) => calendarYears(v).length === 1);
}

// Distinct precise windows cannot be hidden by a shared, shorter label.
// Numeric anchors can veto a link, but can never establish one.
export function compatiblePeriods(items: Identity[]) {
  if (
    !compatibleLabels(items.map((e) => e.period)) ||
    !compatibleLabels(items.map((e) => e.timing)) ||
    !compatibleLabels(items.map((e) => e.timing ?? e.period))
  )
    return false;
  const ranges = new Set<string>(),
    years = new Set<number>(),
    undated = new Set<string>();
  for (const item of items) {
    for (const value of [item.title, item.period, item.timing]) {
      if (!value) continue;
      const label = normalized(value);
      // A title is not a participation field. Only literal date forms
      // and standalone version markers can veto grouping, not arbitrary
      // embedded numbers. A cohort label cannot mask two precise dates.
      const inTitle = value === item.title;
      const dates = inTitle
        ? [...label.matchAll(yearToken)]
            .filter((m) => {
              const next = label[m.index + 4];
              return !next || !next.trim() || "年-–—/.至~".includes(next);
            })
            .map((m) => m[0])
        : calendarYears(label);
      if (!dates.length) continue;
      // With only a year for both options, different dated titles lack
      // sufficiently precise identity evidence. Leave them for review.
      const coarse = item.timing ?? item.period;
      if (
        inTitle &&
        (!coarse || (calendarYears(coarse).length === 1 && interval(normalized(coarse))))
      )
        undated.add(label);
      const span = interval(
        label.slice(label.indexOf(dates[0]!), label.lastIndexOf(dates.at(-1)!) + 4),
      );
      if (span && span[0] !== span[1]) {
        if (span[0] > span[1]) return false;
        ranges.add(span.join("-"));
      } else for (const y of dates) years.add(Number(y));
    }
  }
  if (ranges.size > 1 || years.size > 1 || undated.size > 1) return false;
  const range = ranges.values().next().value;
  const year = years.values().next().value;
  if (!range || !year) return true;
  const [start, end] = range.split("-").map(Number);
  return start! <= year && year <= end!;
}
