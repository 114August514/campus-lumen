import { browserPath } from "./browser.mjs";
import { chromium } from "playwright-chromium";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const evidence = JSON.parse(fs.readFileSync("data/evidence.json", "utf8"));
const team = JSON.parse(fs.readFileSync("data/team.json", "utf8"));
const shots = process.env.CL_QA || "qa";
fs.mkdirSync(shots, { recursive: true });
const browser = await chromium.launch({ executablePath: browserPath, headless: true });
const pg = await browser.newPage({
  viewport: { width: 1280, height: 720 },
  offline: true,
  reducedMotion: "no-preference",
});
const errors = [];
pg.on("request", (r) => {
  if (/^https?:/.test(r.url())) errors.push("Unexpected network request");
});
pg.on("filechooser", () => console.log("File chooser opened"));
pg.on("pageerror", (e) => {
  errors.push(e.message.slice(-140));
  console.log("pageerror", e.message.slice(-140));
});
pg.on("requestfailed", (req) => {
  if (!req.url().startsWith("blob:")) console.log("request failed", req.url().slice(0, 90));
});
pg.on("console", (msg) => {
  if (msg.type() === "error") console.log("console", msg.text().slice(0, 150));
});
pg.setDefaultTimeout(13500);
const key = (k) => pg.keyboard.press(k);
const wait = (ms) => pg.waitForTimeout(ms);
const sheet = (n) => pg.locator('[data-sheet="' + n + '"]').first();
const capture = (name) => pg.screenshot({ path: path.join(shots, name + ".png") });
async function shown(i) {
  await sheet(i).waitFor({ state: "visible" });
  await wait(420);
  await pg.evaluate(async () => {
    await document.fonts.ready;
  });
}
try {
  await pg.goto(pathToFileURL(path.resolve("Campus-Lumen.html")).href + "#/1");
  await pg.mouse.move(1230, 90);
  for (let i = 1; i <= 19; i++) {
    if (i > 1) await key("ArrowRight");
    await shown(i);
    if (i === 6) {
      const video = sheet(i).locator("video");
      await video.waitFor({ state: "attached" });
      if (!(await video.getAttribute("src"))) {
        assert.notEqual(process.env.CL_FULL_RUN, "1", "完整播放检查需要重新构建带影片的放映版。");
        const pick = sheet(6).getByRole("button", { name: "选择本地影片" });
        await pick.waitFor({ state: "visible" });
        const [dialog] = await Promise.all([pg.waitForEvent("filechooser"), pick.click()]);
        await dialog.setFiles([]);
        assert(await video.evaluate((el) => el.paused && !el.error));
      } else {
        const meta = () =>
          video.evaluate((v) => ({
            duration: v.duration,
            w: v.videoWidth,
            h: v.videoHeight,
            paused: v.paused,
            mute: v.muted,
            rate: v.playbackRate,
            t: v.currentTime,
            error: v.error?.message,
            decoded: v.webkitAudioDecodedByteCount,
            frames: v.getVideoPlaybackQuality().totalVideoFrames,
          }));
        await wait(950);
        const info = await meta();
        console.log("Movie started", JSON.stringify(info));
        if (info.paused) console.log("Slide state", (await sheet(6).innerText()).slice(0, 140));
        assert(info.w === 1920 && info.h === 1080 && Math.abs(info.duration - 70) < 0.1);
        assert(!info.paused && !info.mute && info.rate === 1 && info.t > 0);
        await key("Space");
        await wait(180);
        assert((await meta()).paused);
        await key("Space");
        await wait(300);
        assert(!(await meta()).paused);
        if (process.env.CL_FULL_RUN === "1") {
          for (const seconds of [15.6, 26, 40, 53, 61.4, 68.7]) {
            await pg.waitForFunction(
              (n) => document.querySelector('[data-sheet="6"] video').currentTime >= n,
              seconds,
              { timeout: 30000 },
            );
            await capture("film-" + Math.floor(seconds));
            console.log("Played to", JSON.stringify(await meta()));
          }
        } else {
          await video.evaluate((v) => (v.currentTime = v.duration - 1.2));
        }
        await pg.waitForFunction(
          () => document.querySelector('[data-sheet="6"] video').ended,
          null,
          { timeout: 7000 },
        );
        const end = await meta();
        console.log("Movie complete", JSON.stringify(end));
        assert(end.paused && end.frames > 15);
        await capture("film-ended");
        await key("Space");
        await wait(760);
        assert(!(await meta()).paused && (await meta()).t < 3);
        await key("Space");
        await wait(120);
      }
    }
    if (i === 7) {
      assert.equal(await sheet(i).locator(".decision.reveal").count(), 1);
      assert(
        await pg.evaluate(() =>
          Array.from(document.querySelectorAll("video")).every((v) => v.paused),
        ),
      );
    }
    if (i === 9) {
      assert.equal(await sheet(i).locator(".reveal").count(), 0);
      await capture("step-" + i);
      await key("ArrowRight");
      await sheet(i).locator(".reveal").waitFor();
      await wait(350);
    }
    if ([2, 5, 11].includes(i)) await wait(720);
    const facts = await sheet(i).innerText();
    const figures = {
      2: evidence.survey.items.map(([, rate]) => rate + "%"),
      5: [evidence.campus.count.toLocaleString("en-US"), evidence.release.netSources],
      9: [evidence.task.anchors, evidence.task.references, evidence.evidenceCheck.anchors],
      10: [evidence.semantics.regression.updated, evidence.semantics.independent.passed],
      11: [evidence.release.unit, evidence.release.browser],
      14: [evidence.campus.raw.toLocaleString("en-US")],
    };
    for (const value of figures[i] || [])
      assert(facts.includes(String(value)), "page " + i + " figure missing: " + value);
    if (i === 12) {
      for (const member of team) {
        const lane = sheet(i).locator(".team-lanes section").filter({ hasText: member.role });
        await lane.waitFor({ state: "visible" });
        for (const task of member.responsibilities) assert((await lane.innerText()).includes(task));
      }
    }
    if (i !== 6) await capture("p" + String(i).padStart(2, "0"));
    const info = await sheet(i).evaluate((s) => {
      const r = (el) => el.getBoundingClientRect(),
        result = [];
      if (r(s).width !== 1280 || r(s).height !== 720)
        result.push(["size", r(s).width, r(s).height]);
      for (const e of s.querySelectorAll("img"))
        if (e.naturalWidth < 1) result.push(["image", e.alt]);
      for (const el of s.querySelectorAll(
        "p,h1,h2,h3,section,figure,td,dt,dd,span,li,figcaption,b,th,.content>div,.deck-note,.page-chain i,pre,blockquote",
      )) {
        const v = r(el),
          f = s.querySelector("footer");
        if (
          v.top < r(s).top - 1 ||
          v.right > r(s).right + 1 ||
          v.left < r(s).left - 1 ||
          v.bottom > r(s).bottom + 1 ||
          (f && el.closest("main") && v.bottom > r(f).top - 2)
        )
          result.push(["overflow", el.className || el.innerText.slice(0, 15), v.bottom, v.right]);
      }
      return result;
    });
    console.log("slide", i, JSON.stringify(info));
    if (info.length) errors.push(i);
  }
  await key("0");
  await shown(13);
  for (let i = 1; i <= 6; i++) {
    await key("" + i);
    await shown(13 + i);
    await key("0");
    await shown(13);
  }
  console.log("Six jumps OK");
  assert.deepEqual(errors, []);
} catch (e) {
  await capture("error");
  console.log("failure", pg.url().slice(0, 100), String(e.stack).slice(0, 440));
  process.exitCode = 1;
} finally {
  await browser.close();
}
