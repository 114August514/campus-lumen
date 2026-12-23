import { test, expect } from "bun:test";
import { createSourceVersionFromText } from "../../src/domain/acquisition";
import { verifiesEvidence } from "../../src/domain/evidence";
import {
  appendOpportunityPage,
  deriveOpportunityCandidates,
  mentionKey,
  OpportunityCheckpoint,
  OpportunityResolution,
} from "../../src/domain/opportunities";
import { targetFor } from "../../src/domain/opportunity-assessment";
import { verifiesTarget } from "../../src/server/services/opportunity-assessment";
import { createApp } from "../../src/server/app";
import { resolveOpportunities } from "../../src/server/services/opportunities";

const save = (name: string, text: string) =>
  createSourceVersionFromText(
    { url: "https://example.org/" + name, title: name, kind: "notice" },
    text,
  );
const header =
  "| No. | Host Professor | Research Field | Internship Project | Requirements | Period |\n| --- | --- | --- | --- | --- | --- |";
const row = (n: number) =>
  "| " +
  n +
  " | Mentor " +
  n +
  " | Biology | Project " +
  n +
  " | " +
  (n % 2 ? "CS preferred" : "") +
  " | Summer 2027 |";
const position = (titleQuote: string, fields: Record<string, string> = {}) => ({
  kind: "position",
  titleQuote,
  organizerQuote: null,
  periodQuote: null,
  fields,
});
const all = (r: OpportunityResolution) => r.proposals.flatMap((p) => p.mentions);

test("structured rows have exact local spans even with repeated text, blank cells, UTF-16 and malformed rows", async () => {
  const source = save(
    "table",
    ["𠮷 2024 招募", header, row(1), row(2), "2 / 6", header, row(3), row(4).slice(0, -12)].join(
      "\n",
    ),
  );
  let calls = 0;
  const page = await resolveOpportunities([source], async () => {
    calls++;
  });
  expect(calls).toBe(0);
  expect(page.sources[0]?.coverage).toEqual({
    unit: "rows",
    from: 0,
    through: 4,
    total: 4,
    skipped: 1,
    possiblyTruncated: true,
  });
  expect(all(page)).toHaveLength(3);
  for (const [i, m] of all(page).entries()) {
    const scope = m.scope!;
    expect(source.version.content.slice(scope.start, scope.end)).toBe(row(i + 1));
    expect(scope.fields.supervisor?.quote).toBe("Mentor " + (i + 1));
    expect(scope.fields.eligibility?.quote).toBe(i === 1 ? undefined : "CS preferred");
    expect(scope.fields.timing?.quote).toBe("Summer 2027");
    expect(
      [m.title, ...Object.values(scope.fields)].every(
        (e) => e.start >= scope.start && e.end <= scope.end && verifiesEvidence(e, source.version),
      ),
    ).toBe(true);
  }
});

test("duplicate job names, placeholder cells and invalid column counts do not merge or borrow facts", async () => {
  const c = save(
    "jobs",
    "| 岗位名称 | 导师 | 申请条件 |\n| :--- | --- | ---: |\n| 课题 | 甲 | Python |\n| 课题 | 乙 | — |\n| 课题 | 错列 | 额外 | C++ |",
  );
  const result = await resolveOpportunities([c]);
  expect(result.proposals).toHaveLength(2);
  expect(all(result)[1]?.scope?.fields).toEqual({
    supervisor: expect.objectContaining({ quote: "乙" }),
  });
  expect(result.sources[0]?.coverage?.skipped).toBe(1);
});

test("continuations use the selected immutable version only and retain checkpoint coverage", async () => {
  const c = save("table", [header, ...Array.from({ length: 25 }, (_, i) => row(i + 1))].join("\n"));
  const app = createApp({
    comparisonSources: {
      list: async () => [c],
      get: async (id) => (id === c.version.id ? c : null),
    },
  });
  const request = (cursor?: number, versionIds = [c.version.id]) =>
    app.request("/api/opportunities/resolve", {
      method: "POST",
      body: JSON.stringify({ cursor, versionIds }),
      headers: { "content-type": "application/json" },
    });
  expect((await request(1, [c.version.id, "a".repeat(64)])).status).toBe(400);
  expect((await request(25)).status).toBe(400);
  expect((await request(-1)).status).toBe(400);
  const first = OpportunityResolution.parse(await (await request()).json());
  const second = OpportunityResolution.parse(await (await request(12)).json());
  const last = OpportunityResolution.parse(await (await request(24)).json());
  const state = OpportunityCheckpoint.parse(
    JSON.parse(JSON.stringify(appendOpportunityPage({ resolution: first, reviews: {} }, second))),
  );
  expect(() => appendOpportunityPage(state, second)).toThrow();
  expect(() => appendOpportunityPage({ resolution: first, reviews: {} }, last)).toThrow();
  const completed = appendOpportunityPage(state, last);
  expect(completed.resolution.sources[0]?.coverage?.through).toBe(25);
  expect(all(completed.resolution).map((m) => m.title.quote)).toEqual(
    Array.from({ length: 25 }, (_, i) => "Project " + (i + 1)),
  );
});

test("prose proposals reject invented, ambiguous and adjacent fields, including shared lines", async () => {
  const a = save("prose", "Project A: Alpha. Alpha.\nProject B: Beta. Biology.");
  const b = save("same-line", "Project A: Alpha. Project B: Beta.");
  const r = await resolveOpportunities([a, b], async () => ({
    opportunities: [
      position("Project A", { supervisor: "Beta", eligibility: "made up", topic: "Alpha" }),
      position("Project B", { supervisor: "Beta", topic: "Biology" }),
    ],
  }));
  expect(
    all(r)
      .filter((m) => m.title.quote === "Project A")
      .every((m) => m.scope?.rejectedCount === 3),
  ).toBe(true);
  expect(
    all(r).find((m) => m.source.versionId === a.version.id && m.title.quote === "Project B")?.scope
      ?.fields.supervisor?.quote,
  ).toBe("Beta");
  expect(
    all(r)
      .filter((m) => m.source.versionId === b.version.id)
      .every((m) => m.scope?.rejectedCount),
  ).toBe(true);
  const forged = structuredClone(r);
  all(forged)[0]!.scope!.fields.topic = all(forged)[3]!.title;
  expect(OpportunityResolution.safeParse(forged).success).toBe(false);
});

test("bounded prose windows and the mention cap both allow forward progress at absolute offsets", async () => {
  const names = Array.from({ length: 13 }, (_, i) => "Position #" + (100 + i));
  const c = save("cap", names.join("\n"));
  const first = await resolveOpportunities([c], async () => ({
    opportunities: names.slice(0, 12).map((n) => position(n)),
  }));
  const through = first.sources[0]!.coverage!.through;
  expect(through).toBeLessThan(c.version.content.length);
  const more = await resolveOpportunities(
    [c],
    async (v) => {
      expect(v.content).toBe("\nPosition #112");
      return { opportunities: [position("Position #112")] };
    },
    undefined,
    through,
  );
  expect(
    all(appendOpportunityPage({ resolution: first, reviews: {} }, more).resolution),
  ).toHaveLength(13);
  const long = save("long", "a".repeat(15999) + "𠮷\nLate role: August");
  const a = await resolveOpportunities([long], async () => ({ opportunities: [] }));
  const b = await resolveOpportunities(
    [long],
    async (v) => {
      expect(v.content).toStartWith("𠮷");
      return { opportunities: [position("Late role", { timing: "August" })] };
    },
    undefined,
    a.sources[0]?.coverage?.through,
  );
  expect(all(b)[0]?.scope?.fields.timing?.start).toBe(long.version.content.indexOf("August"));
});

test("manual aliases are reversible, disjoint, cross-source and never override contradictory cycles", async () => {
  const c = [
    save("one", [header, row(1), row(2)].join("\n")),
    save("two", [header, row(3)].join("\n")),
    save("three", [header, row(4).replace("2027", "2026")].join("\n")),
  ];
  const resolution = await resolveOpportunities(c);
  const [a, b, d, e] = [1, 2, 3, 4].map((n) =>
    mentionKey(all(resolution).find((m) => m.title.quote === "Project " + n)!),
  );
  const group = (aliases: unknown) =>
    OpportunityCheckpoint.parse({ resolution, reviews: {}, aliases });
  expect(() => group([[a, b]])).toThrow();
  expect(() => group([[a, e]])).toThrow();
  expect(() =>
    group([
      [a, d],
      [b, d],
    ]),
  ).toThrow();
  expect(() => group([[a, "missing"]])).toThrow();
  const state = group([[a, d]]);
  const candidates = deriveOpportunityCandidates(state);
  expect(candidates).toHaveLength(3);
  expect(candidates[0]?.mentions.map((m) => m.scope?.fields.supervisor?.quote).sort()).toEqual([
    "Mentor 1",
    "Mentor 3",
  ]);
  expect(deriveOpportunityCandidates({ ...state, aliases: [] })).toHaveLength(4);
});

test("aborting prose extraction discards late results and stops the queue", async () => {
  const controller = new AbortController();
  let calls = 0;
  const run = resolveOpportunities(
    [1, 2, 3].map((n) => save(String(n), "Project")),
    async () => {
      calls++;
      controller.abort();
      return { opportunities: [position("Project")] };
    },
    controller.signal,
  );
  await expect(run).rejects.toThrow();
  expect(calls).toBe(1);
});

test("repeated headings work without a new delimiter and unrelated tables reset the schema", async () => {
  const heading = "| 岗位 | 导师 |";
  const c = save(
    "mixed",
    [
      heading,
      "| --- | --- |",
      "| A | Jia |",
      heading,
      "| B | Yi |",
      "| 日期 | 活动 |",
      "| --- | --- |",
      "| 6月1日 | 报到 |",
      "",
      heading,
      "| C | Bing |",
      "",
      "| 姓名 | 城市 |",
      "| --- | --- |",
      "| 名 | 城 |",
    ].join("\n"),
  );
  const r = await resolveOpportunities([c]);
  expect(all(r).map((m) => m.title.quote)).toEqual(["A", "B", "C"]);
  expect(r.sources[0]?.coverage?.total).toBe(3);
});

test("repeated titles need disambiguation and adjacent identity cannot create a suggested match", async () => {
  const a = save("repeat", "AI 助理 甲\nAI 助理 乙");
  const drafts = ["甲", "乙"].map((supervisor) => position("AI 助理", { supervisor }));
  const r = await resolveOpportunities([a], async () => ({ opportunities: drafts }));
  expect(all(r).map((m) => m.scope?.fields.supervisor?.quote)).toEqual(["甲", "乙"]);
  const ambiguous = await resolveOpportunities([a], async () => ({
    opportunities: [position("AI 助理")],
  }));
  expect(ambiguous.sources[0]?.unanchoredCount).toBe(1);
  const b = save("bleed", "A 甲\nB 乙 西湖 2026");
  const isolated = await resolveOpportunities([b], async () => ({
    opportunities: [
      { ...position("A"), organizerQuote: "西湖", periodQuote: "2026" },
      position("B"),
    ],
  }));
  expect(all(isolated)[0]).toMatchObject({ organizer: null, period: null });
});

test("aliases never override explicit different seasons in one year", async () => {
  const captures = ["春", "秋"].map((season) =>
    save(
      encodeURIComponent(season),
      [header, row(1).replace("Summer 2027", "2027年" + season)].join("\n"),
    ),
  );
  const resolution = await resolveOpportunities(captures);
  expect(
    OpportunityCheckpoint.safeParse({
      resolution,
      reviews: {},
      aliases: [all(resolution).map(mentionKey)],
    }).success,
  ).toBe(false);
});

test("all-unanchored intermediate pages remain observable and allow later pages", async () => {
  const c = save("long", "A".repeat(32000) + "Last");
  const read = (from: number, title: string) =>
    resolveOpportunities([c], async () => ({ opportunities: [position(title)] }), undefined, from);
  const first = await read(0, "missing");
  const next = appendOpportunityPage(
    { resolution: first, reviews: {} },
    await read(16000, "missing"),
  );
  const last = appendOpportunityPage(next, await read(32000, "Last"));
  expect(last.resolution.sources[0]).toMatchObject({
    mentionCount: 1,
    unanchoredCount: 2,
    state: "complete",
  });
  expect(all(last.resolution)[0]?.title.start).toBe(32000);
});

test("missing model is explicit and never discards independently readable tables", async () => {
  const a = save("plain", "Plain text");
  const b = save("table", header + "\n" + row(1));
  const app = createApp({
    comparisonSources: {
      list: async () => [a, b],
      get: async (id) => (id === a.version.id ? a : b),
    },
  });
  const request = (versionIds: string[]) =>
    app.request("/api/opportunities/resolve", {
      method: "POST",
      body: JSON.stringify({ versionIds }),
      headers: { "content-type": "application/json" },
    });
  expect((await request([a.version.id])).status).toBe(503);
  const mixed = OpportunityResolution.parse(
    await (await request([a.version.id, b.version.id])).json(),
  );
  expect(mixed.sources[0]?.failure).toBe("model-unconfigured");
  expect(mixed.sources[1]?.mentionCount).toBe(1);
});

test("one unambiguous notice heading survives a repeated body title without loosening position identity", async () => {
  for (const heading of ["# Summer Camp", "关于举办Summer Camp的通知", "Summer Camp"]) {
    const c = save("notice", [heading, "The Summer Camp accepts applicants."].join("\n"));
    const draft = {
      ...position("Summer Camp", { eligibility: "accepts applicants" }),
      kind: "program",
    };
    const r = await resolveOpportunities([c], async () => ({ opportunities: [draft] }));
    expect(all(r)[0]?.title.start).toBe(heading.indexOf("Summer Camp"));
    expect(all(r)[0]?.scope?.fields.eligibility?.quote).toBe("accepts applicants");
  }
  const ambiguous = save("two", "# Summer Camp\nOne\n# Summer Camp\nTwo");
  const r = await resolveOpportunities([ambiguous], async () => ({
    opportunities: [{ ...position("Summer Camp"), kind: "program" }],
  }));
  expect(all(r)).toHaveLength(0);
});

test("a shifted count cell with an intact column count stays visible but cannot enter assessment", async () => {
  const text =
    "| Position | Supervisor | Number of Interns |\n| --- | --- | --- |\n| Synthesis of | A | crystals Two |\n| Growth | B | Two |";
  const c = save("shift", text);
  const resolution = await resolveOpportunities([c]);
  const [first, second] = all(resolution);
  const value = { resolution, reviews: {} };
  expect(first?.scope?.rejectedCount).toBe(1);
  expect(first?.scope?.fields.capacity).toBeUndefined();
  expect(targetFor(first!, value)).toBeNull();
  expect(targetFor(second!, value)?.scope.fields.capacity?.quote).toBe("Two");
  expect(
    verifiesTarget(c, {
      kind: "position",
      title: first!.title,
      scope: { ...first!.scope!, rejectedCount: 0 },
      proseReviewed: false,
    }),
  ).toBe(false);
});

test("user alias may connect a coarse edition with a date inside it but cannot cross editions", async () => {
  const cases = ["2026-2027年", "2027年3月26日", "2028年3月26日"].map((cycle, i) =>
    save("time" + i, [header, row(i + 1).replace("Summer 2027", cycle)].join("\n")),
  );
  const resolution = await resolveOpportunities(cases);
  const keys = [1, 2, 3].map((n) =>
    mentionKey(all(resolution).find((m) => m.title.quote === "Project " + n)!),
  );
  const valid = (other: number) =>
    OpportunityCheckpoint.safeParse({ resolution, reviews: {}, aliases: [[keys[0], keys[other]]] })
      .success;
  expect(valid(1)).toBe(true);
  expect(valid(2)).toBe(false);
});

test("aliases compare whole editions, dates within a range and years across title and period", async () => {
  async function compatible(a: string, b: string, titleA = "First", titleB = "Second") {
    const resolution = await resolveOpportunities(
      [a, b].map((cycle, i) =>
        save(
          "t" + i,
          [
            header,
            row(i + 1)
              .replace("Summer 2027", cycle)
              .replace("Project " + (i + 1), i ? titleB : titleA),
          ].join("\n"),
        ),
      ),
    );
    return OpportunityCheckpoint.safeParse({
      resolution,
      reviews: {},
      aliases: [all(resolution).map(mentionKey)],
    }).success;
  }
  expect(await compatible("2025–2026 年", "2026–2027 年")).toBe(false);
  expect(await compatible("2026 年至 2028 年", "2027 年 3 月 1 日")).toBe(true);
  expect(await compatible("2026-2028", "2028/2029")).toBe(false);
  expect(await compatible("", "2026年3月", "2025年暑研")).toBe(false);
  expect(await compatible("", "", "2026年寒假", "2027年寒假")).toBe(false);
  expect(await compatible("2026年秋", "2026年秋", "项目甲", "2027年项目乙")).toBe(false);
  expect(
    await compatible("2026–2027年", "2027年03月26日", "2026-2027年大赛", "2026-2027年比赛"),
  ).toBe(true);
});

test("a possible match needs independent and consistent identity evidence", async () => {
  const a = save("first", header + "\n" + row(1)),
    b = save("second", header + "\n" + row(2));
  const r = await resolveOpportunities([a, b]);
  const forged = {
    ...r,
    proposals: [{ ...r.proposals[0]!, status: "possible-match", mentions: all(r) }],
  };
  expect(OpportunityResolution.safeParse(forged).success).toBe(false);
  const table =
    "| Position | School | Period |\n| --- | --- | --- |\n| Summer 2027 | University | 2026 |";
  const conflicting = await resolveOpportunities([save("first", table), save("second", table)]);
  expect(conflicting.proposals.every((p) => p.status === "single-source")).toBe(true);
});

test("capacity checks the whole cell, including when shifted text starts with a number", async () => {
  const values = [
    "2D materials Two",
    "One project fragment Two",
    "二氧化硅 2",
    "2–4",
    "最多 3 名",
    "Two",
    "up to 5 interns",
    "若干人",
  ];
  const c = save(
    "counts",
    [
      "| 岗位 | 名额 |",
      "| --- | --- |",
      ...values.map((v, i) => "| Job " + i + " | " + v + " |"),
    ].join("\n"),
  );
  const resolution = await resolveOpportunities([c]);
  expect(all(resolution)).toHaveLength(values.length);
  for (const [i, m] of all(resolution).entries()) {
    expect(targetFor(m, { resolution, reviews: {} })?.scope.fields.capacity?.quote).toBe(
      i < 3 ? undefined : values[i],
    );
    expect(
      verifiesTarget(c, {
        kind: "position",
        title: m.title,
        scope: { ...m.scope!, rejectedCount: 0 },
        proseReviewed: false,
      }),
    ).toBe(i >= 3);
  }
});

test("repeated headers tolerate cell spacing and case across page breaks without changing offsets", async () => {
  const c = save(
    "headers",
    [
      "| Position | Host Professor |",
      "| --- | --- |",
      "| A | First |",
      "|position|HOST  PROFESSOR|",
      "| B | Second |",
      "Page 2",
      "|  Position|Host Professor|",
      "| C | Third |",
    ].join("\n"),
  );
  const page = await resolveOpportunities([c]);
  expect(page.sources[0]?.coverage).toMatchObject({ total: 3, through: 3, skipped: 0 });
  expect(all(page).map((m) => m.title.quote)).toEqual(["A", "B", "C"]);
  expect(all(page).every((m) => verifiesEvidence(m.scope!.fields.supervisor!, c.version))).toBe(
    true,
  );
});

test("provider abort keeps independently resolved opportunity sources and the queue", async () => {
  const captures = [
    save("stopped", "Network failure"),
    save("table", header + "\n" + row(1)),
    save("later", "Continue"),
  ];
  const page = await resolveOpportunities(
    captures,
    async (source) => {
      if (source.content === "Network failure") throw new DOMException("upstream", "AbortError");
      return { opportunities: [position("Continue")] };
    },
    new AbortController().signal,
  );
  expect(page.sources.map((s) => s.state)).toEqual(["failed", "complete", "complete"]);
  expect(page.sources[0]?.failure).toBe("analysis-failed");
  expect(
    all(page)
      .map((m) => m.title.quote)
      .sort(),
  ).toEqual(["Continue", "Project 1"]);
});

test("a broad edition cannot bridge conflicting titles, seasons or prose participation dates", async () => {
  const valid = async (titles: string[], times: string[]) => {
    const captures = titles.map((title, i) => save("edition" + i, title + " " + (times[i] ?? "")));
    const resolution = await resolveOpportunities(captures, async (v) => {
      const i = captures.findIndex((c) => c.version.id === v.id);
      return { opportunities: [position(titles[i]!, times[i] ? { timing: times[i]! } : {})] };
    });
    expect(all(resolution)).toHaveLength(titles.length);
    return OpportunityCheckpoint.safeParse({
      resolution,
      reviews: {},
      aliases: [all(resolution).map(mentionKey)],
    }).success;
  };
  expect(await valid(["A", "B"], ["2026年暑期", "2027年暑期"])).toBe(false);
  expect(await valid(["2026年暑期", "2027年暑期", "2026-2027年"], [])).toBe(false);
  expect(await valid(["2026年暑期", "2026年寒假"], [])).toBe(false);
  expect(await valid(["2026 Winter School", "冬令营"], ["", "2026年冬季"])).toBe(true);
  expect(await valid(["A", "B"], ["2026年3月", "2026年11月"])).toBe(false);
});

test("an ambiguous notice identity does not point to the first of repeated dates or organizers", async () => {
  const c = save(
    "notice",
    "Open project\nUniversity A deadline 2027\nUniversity A study period 2027",
  );
  const page = await resolveOpportunities([c], async () => ({
    opportunities: [
      {
        kind: "program",
        titleQuote: "Open project",
        organizerQuote: "University A",
        periodQuote: "2027",
        fields: { timing: "study period 2027" },
      },
    ],
  }));
  expect(all(page)[0]).toMatchObject({ organizer: null, period: null });
  expect(all(page)[0]?.scope?.fields.timing?.quote).toBe("study period 2027");
});

test("a model-supplied complete list retains exact bounds and a partial quote is never expanded", async () => {
  const list = "- Transcript\n- Letter\n- Passport copy\n- Consent form";
  const draft = { ...position("Program", { documents: "Transcript\n- Letter" }), kind: "program" };
  for (const heading of [
    "Please upload the following documents to complete your application:",
    "申请材料：",
  ]) {
    const c = save(
      "materials",
      "Program\n" + heading + "\n\n" + list + "\n\nNext program\n- Other documents",
    );
    const partial = await resolveOpportunities([c], async () => ({ opportunities: [draft] }));
    expect(all(partial)[0]?.scope?.fields.documents?.quote).toBe("Transcript\n- Letter");
    const resolution = await resolveOpportunities([c], async () => ({
      opportunities: [{ ...draft, fields: { documents: list } }],
    }));
    const m = all(resolution)[0]!;
    expect(m.scope!.fields.documents!.quote).toBe(list);
    expect(verifiesEvidence(m.scope!.fields.documents!, c.version)).toBe(true);
    expect(targetFor(m, { resolution, reviews: {} })).toBeNull();
    expect(
      targetFor(m, { resolution, reviews: {}, accepted: [mentionKey(m)] })?.scope.fields.documents
        ?.quote,
    ).toBe(list);
  }
  for (const body of [
    "Program\nOther details:\n" + list,
    "Program\nApplication documents:\n- Transcript\n- Letter\n\n- Other details",
    "Program\n申请材料：\n" + list + "\n- " + "x".repeat(801),
  ]) {
    const c = save("other", body);
    const r = await resolveOpportunities([c], async () => ({ opportunities: [draft] }));
    expect(all(r)[0]?.scope?.fields.documents?.quote?.replace(/^- /u, "")).toBe(
      "Transcript\n- Letter",
    );
  }
  const c = save("two", "Program\nApplication documents:\n" + list + "\nOther");
  const r = await resolveOpportunities([c], async () => ({
    opportunities: [draft, position("Other")],
  }));
  expect(all(r)[0]?.scope?.fields.documents).toBeUndefined();
});

test("a partial list never absorbs another applicant's document, a waiver or an indented qualification", async () => {
  const documents = async (body: string, quote = "成绩单", applicability = "applies") => {
    const c = save("roles", "甲项目\n" + body);
    const r = await resolveOpportunities([c], async () => ({
      opportunities: [
        {
          ...position("甲项目"),
          kind: "program",
          fields: { documents: { quote, applicability } },
        },
      ],
    }));
    return all(r)[0]!.scope!;
  };
  for (const label of [
    "申请材料：\n- 甲项目申请者提交成绩单\n- 乙项目申请者提交护照",
    "申请材料：\n- 成绩单\n- 乙项目另需护照",
    "申请材料：\n- 成绩单\n- 护照\n  仅限国际访客",
    "申请材料：\n- 成绩单\n- 护照（仅限来访人员）",
    "申请材料：\n- 成绩单\n- 护照\n其他项目",
  ]) {
    expect((await documents(label)).fields.documents?.quote).not.toContain("护照");
  }
  // Keep the original proposal and verify exclusion by the attribution contract.
  const waived = await documents("无需提交的申请材料：\n- 成绩单\n- 护照", "成绩单", "different");
  expect(waived.fields.documents).toBeUndefined();
  expect(waived.rejectedCount).toBe(1);
  const bounded = await documents(
    "请提交以下申请材料：\n- 成绩单\n- 护照复印件\n- 乙项目要求推荐信",
    "- 成绩单\n- 护照复印件",
  );
  expect(bounded.fields.documents?.quote).toBe("- 成绩单\n- 护照复印件");
});
