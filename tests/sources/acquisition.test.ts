import { describe, expect, test } from "bun:test";
import {
  capturePublicSource,
  createSourceVersionFromText,
  extractText,
  findEvidence,
  verifiesCapture,
} from "../../src/domain/acquisition";
import { verifiesEvidence } from "../../src/domain/evidence";

const source = { title: "fixture", kind: "competition", url: "https://example.org/fixture" };
const allow = new Set([source.url]);
const html =
  "<html><body><nav>not evidence</nav><article><h1>Research and programming</h1><p>本科生可报名，年龄限制另行说明。</p><p>Applicants must read the full eligibility requirements before applying.</p><script>secret</script></article></body></html>";
const page = async () =>
  new Response(html, { headers: { "content-type": "text/html; charset=utf-8" } });

describe("public source pilot", () => {
  test("removes navigation and scripts from normalized evidence text", () => {
    const text = extractText(html);
    expect(text).toContain("本科生可报名");
    expect(text).not.toContain("not evidence");
    expect(text).not.toContain("secret");
  });
  test("keeps repeated choices and cells in their original sections", () => {
    const html =
      "<h2>Access</h2><ul><li>Members</li></ul><h2>Editing</h2><ul><li>Members</li></ul>" +
      "<table><tr><td>A</td><td>60</td></tr><tr><td>B</td><td>60</td></tr></table>";
    expect(extractText(html)).toBe("Access\nMembers\nEditing\nMembers\nA\n60\nB\n60");
  });
  test("version identity is stable for identical normalized content", async () => {
    const a = await capturePublicSource(source, allow, page);
    const b = await capturePublicSource(source, allow, page);
    expect(a.version.id).toBe(b.version.id);
    expect(a.contentHash).toBe(b.contentHash);
    expect(a.version.publishedAt).toBeNull();
    const changed = await capturePublicSource(
      source,
      allow,
      async () =>
        new Response(html.replace("本科生可报名", "研究生可报名"), {
          headers: { "content-type": "text/html" },
        }),
    );
    expect(changed.version.id).not.toBe(a.version.id);
  });
  test("replay detects corrupted content and mismatched origin", async () => {
    const capture = await capturePublicSource(source, allow, page);
    expect(verifiesCapture(capture)).toBe(true);
    expect(
      verifiesCapture({ ...capture, version: { ...capture.version, content: "tampered" } }),
    ).toBe(false);
    expect(
      verifiesCapture({ ...capture, source: { ...source, url: "https://example.org/other" } }),
    ).toBe(false);
  });
  test("matches literals and returns independently verifiable offsets", async () => {
    const a = await capturePublicSource(source, allow, page);
    const hits = findEvidence([a], ["本科生", "APPLICANTS", "absent", ".*"]);
    expect(hits).toHaveLength(1);
    expect(hits[0]!.matchedTerms).toEqual(["本科生", "APPLICANTS"]);
    expect(hits[0]!.evidence.every((e) => verifiesEvidence(e, a.version))).toBe(true);
  });
  test("rejects non-catalog URL, redirect, unsupported type and short content", async () => {
    await expect(
      capturePublicSource({ ...source, url: "https://example.org/other" }, allow, page),
    ).rejects.toThrow("trusted HTTPS");
    await expect(
      capturePublicSource(source, allow, async () => new Response(null, { status: 302 })),
    ).rejects.toThrow("HTTP 302");
    await expect(
      capturePublicSource(
        source,
        allow,
        async () => new Response("x", { headers: { "content-type": "application/json" } }),
      ),
    ).rejects.toThrow("Unsupported");
    await expect(
      capturePublicSource(
        source,
        allow,
        async () => new Response("x", { headers: { "content-type": "text/plain" } }),
      ),
    ).rejects.toThrow("Insufficient");
  });
  test("rejects oversized stream even without content-length", async () => {
    const large = new Response("a".repeat(2 * 1024 * 1024 + 1), {
      headers: { "content-type": "text/plain" },
    });
    await expect(capturePublicSource(source, allow, async () => large)).rejects.toThrow(
      "too large",
    );
  });
});

test("provider-extracted text becomes a deterministic, versioned public source", () => {
  const source = {
    title: "Selected notice",
    kind: "research",
    url: "https://example.org/notice#section",
  };
  const content = "Official notice\r\nEligibility details and application instructions.";
  const a = createSourceVersionFromText(source, content, { acquiredAt: "2026-12-17T00:00:00Z" });
  const b = createSourceVersionFromText(source, content, { acquiredAt: "2026-12-18T00:00:00Z" });
  const changed = createSourceVersionFromText(source, content + " Updated.");
  expect(a.source.url).toBe("https://example.org/notice");
  expect(a.version.id).toBe(b.version.id);
  expect(a.contentHash).toBe(b.contentHash);
  expect(a.version.id).not.toBe(changed.version.id);
  expect(a.version.scope).toEqual({ kind: "public" });
  expect(a.version.publishedAt).toBeNull();
});

test("leaf text blocks in an article retain inline notes once and exclude external UI", () => {
  const html =
    "<div>工具栏</div><article><div><p>工作日开放</p><div><strong>注：</strong>周三下午维护。</div></div>" +
    "<div><button>更多</button></div><nav><div>导航</div></nav><ul><li><div>东门</div></li></ul></article>";
  expect(extractText(html)).toBe("工作日开放\n注：周三下午维护。\n东门");
});
