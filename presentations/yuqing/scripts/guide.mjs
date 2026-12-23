import { browserPath } from "./browser.mjs";
import fs from "node:fs";
import { chromium } from "playwright-chromium";
const md = fs.readFileSync("slides.md", "utf8");
const slides = Array.from(
  md.matchAll(
    /\ntitle: ("[^"]*")[\s\S]*?<!--\n([^\n]*)\n\n([\s\S]*?)\n\n资料出处\n([\s\S]*?)\n-->/g,
  ),
  ([, t, slot, body, source], index) => {
    const [say, hint] = body.split("\n\n");
    return {
      title: JSON.parse(t),
      num: String(index + 1).padStart(2, "0"),
      slot,
      say: say.replaceAll("[click]", '<span class="press">按 →</span>'),
      hint,
      source: source.split("\n"),
    };
  },
);
if (slides.length !== 19) throw Error("Check slide note fields");
const logo = fs.readFileSync("../../public/campus-lumen-mark.svg", "utf8");
const refs = JSON.parse(fs.readFileSync("data/references.json", "utf8"));
const a = (key, txt) => '<a href="' + refs[key] + '">' + txt + "</a>";
const style = `
*{box-sizing:border-box}
@page{size:A4;margin:0}
body{font:400 11pt/1.65 Arial,"Noto Sans CJK SC","PingFang SC","Microsoft YaHei",sans-serif;background:#dbe4eb;color:#10263e;margin:0;font-variant-numeric:tabular-nums}
section{position:relative;width:210mm;height:297mm;background:#fff;margin:0 auto;padding:13mm 15mm;break-after:page;-webkit-print-color-adjust:exact;print-color-adjust:exact}
section:last-child{break-after:auto}
@media screen{section{margin:20px auto}}
header,footer{display:flex;justify-content:space-between;align-items:center;color:#496279;font-size:10pt}
header{height:10mm;padding-bottom:3mm;border-bottom:1px solid #9fb5c8}
header span:first-child{display:flex;align-items:center;gap:2mm;font-size:13pt;color:#10263e;font-weight:700}
header svg{height:7.5mm;width:7.5mm}
footer{position:absolute;bottom:10mm;left:15mm;right:15mm;border-top:1px solid #9fb5c8;padding-top:2.4mm;font-size:9.5pt}
h1,h2,p{padding:0;margin:0}
h1{font-size:21pt;line-height:1.3;letter-spacing:-.02em;margin:5mm 0}
h1 span{font-size:13pt;color:#075ecc;padding-left:2.5mm}
h2{font-size:13pt}
a,b,.c{color:#065fc8}
a{text-decoration:underline;text-underline-offset:2px}
b{font-weight:700}
article{padding:2.45mm 0;border-top:1px solid #d3dfe9;break-inside:avoid}
article h2{display:flex;align-items:baseline;gap:3mm;margin-bottom:1mm;line-height:1.46}
article h2 em{font:600 10.5pt Arial;color:#075ecc;margin-left:auto}
article p{font-size:11.5pt;line-height:1.65}
aside{color:#536b80;margin-top:1.2mm;font-size:9.8pt;line-height:1.5}
.press{font-size:9pt;display:inline-block;background:#e6f1ff;color:#0356bf;border-radius:3px;padding:0 1.6mm;vertical-align:.5mm;margin-right:1mm;font-weight:700}
table{width:100%;font-size:10.5pt;text-align:left;border-collapse:collapse}
td,th{padding:1.9mm .8mm 1.9mm 0;border-bottom:1px solid #d3dfe9}
td:first-child{color:#075ecc;font-weight:700}
th{color:#486078;border-bottom:1.5px solid #0c62c8}
h2.topic{margin:4mm 0 1mm;font-size:13pt;color:#075ecc}
.timing{display:flex;width:100%;height:9mm;margin-top:4mm}
.timing div{display:flex;align-items:center;justify-content:center;color:white;font-size:10pt}
.front p{font-size:10.8pt;line-height:1.52}
.front .intro{font-size:12pt}
.tight article{padding:2mm 0}
.tight article p{font-size:11pt;line-height:1.57}
.quick article{padding:2.15mm 0}
.quick article h2{font-size:12.8pt}
.quick article p{font-size:10.8pt;line-height:1.54}
.citations p{font-size:10.3pt;line-height:1.53}
.citations h2{font-size:12pt}
.citations article{padding:1.88mm 0}
`;
let count = 0;
function page(klass, title, part, body, foot) {
  count++;
  return (
    '<section class="' +
    klass +
    '"><header><span>' +
    logo +
    "Campus Lumen</span><span>余庆杯　/　主讲手册</span></header><main><h1>" +
    title +
    "<span>" +
    part +
    "</span></h1>" +
    body +
    "</main><footer><span>" +
    foot +
    "</span><b>0" +
    count +
    " / 05</b></footer></section>"
  );
}
const lines = (start, end) =>
  slides
    .slice(start, end)
    .map(
      (s) =>
        "<article><h2><b>" +
        s.num +
        "</b>" +
        s.title +
        "<em>" +
        s.slot +
        "</em></h2><p>" +
        (s.num === "06"
          ? "演示片自动播放，保留配乐。片尾出现 Campus Lumen 标志后，按 → 进入手机端简报。"
          : s.say) +
        "</p>" +
        (s.hint && s.num !== "06" ? "<aside>" + s.hint + "</aside>" : "") +
        "</article>",
    )
    .join("");
const marks = [
  ["创新性和实用性", "25", "02–05、09、10", "从校园资料出发，支持连续研究、查证和复用。"],
  ["功能完整性", "20", "04、06、07", "从提出需求、检索分析到追问、保存成果。"],
  ["用户界面设计", "15", "06、07", "桌面比较表、引文核查和手机端追问。"],
  ["性能和效率", "15", "11、备答 F", "请求用时、本机对照、内存与超时恢复。"],
  ["代码质量和可维护性", "10", "08–11、备答 B", "授权边界、证据核对、真实模型实验与回归。"],
  ["文档和演示", "10", "06、备答 E", "演示实录与需求、架构、产品使用文档。"],
  ["团队合作和沟通", "5", "05、12", "从试用反馈讲到并行分工与联合验收。"],
];
const first = page(
  "front",
  "现场速查",
  "6 分钟展示 · 3 分钟提问",
  `
  <p class="intro">从探索兴趣、寻找机会，到处理生活中的具体选择，学生可以直接查清一件事，也能比较不同方案。课程选型贯穿演示，租房案例展示跨领域判断，结尾讲社群协作与信息复利。</p>
  <div class="timing">${[
    ["背景与定位", 55, "#113859"],
    ["设计与资料", 45, "#246b87"],
    ["演示 70″", 70, "#075fcb"],
    ["应用", 15, "#1f7396"],
    ["工程贡献", 55, "#113859"],
    ["实验验证", 55, "#075fcb"],
    ["协作与收束", 45, "#315776"],
    ["20″", 20, "#64778a"],
  ]
    .map(([s, w, c]) => '<div style="flex:' + w + ";background:" + c + '">' + s + "</div>")
    .join("")}</div>
  <aside>1:40 开始演示　·　3:05 进入架构　·　4:00 讲模型验证　·　5:40 结束，留 20 秒机动</aside>
  <h2 class="topic">开场前</h2>
  <p>用桌面 Chrome 或 Edge 打开 <b>Campus-Lumen.html</b>，按 F11 全屏。提前试放第 6 页，未内嵌影片时按 V 选择本地视频。用左方向键回到封面。</p>
  <h2 class="topic">放映</h2>
  <p>从第 5 页翻入第 6 页时，已载入的影片会自动播放。按空格或点击画面暂停、继续。片尾按 → 进入第 7 页。第 9 页多按一次 → 看引文。第 13 页按 1 至 6 打开备答，按 0 回到总结。</p>
  <h2 class="topic">播放备用方案</h2>
  <p>浏览器拦截自动播放时，按空格启动。也可用播放器单独打开本地的 Campus-Lumen-1080p.mp4。静态稿第 6 页是影片封面，第 7 页可以直接讲方案变化。</p>
  <h2 class="topic">评审关注点与证据</h2>
  <table><thead><tr><th>评分项</th><th>分值</th><th>对应页</th><th>可展示的证据</th></tr></thead><tbody>${marks.map((r) => "<tr>" + r.map((t) => "<td>" + t + "</td>").join("") + "</tr>").join("")}</tbody></table>
  <h2 class="topic">两人核对</h2>
  <p>设计成员主讲，介绍视觉与交互工作。研发成员负责产品架构与核心研发。第 12 页沿双泳道图，从共同目标讲到联合验收，第 13 页从个人决策延伸到开放主题社群的愿景。</p>`,
  "时间为排练预算。评分项及分值取自《余庆杯奖项设计及评分规则》。",
);
const second = page(
  "tight",
  "主讲稿　需求、产品与应用",
  "0:00 – 3:05",
  lines(0, 7),
  "第 6 页完整播放 70 秒。第 7 页用 15 秒概括方案变化及手机端的阅读体验。",
);
const third = page(
  "tight",
  "主讲稿　工程贡献、验证与团队",
  "3:05 – 5:40",
  lines(7, 13),
  "第 9 页按一次方向键 → 展开原文。第 10 页模型样本与第 11 页工程测试分别说明。",
);
const qs = [
  "USTC-Know 是谁的项目，这次完成了什么？",
  "怎样避免错误引用，能保证结论正确吗？",
  "研究的轮数、阅读量和成本怎么控制？",
  "哪些内容会发送给模型？",
  "如何核查团队协作和工程交付？",
  "研究超时后，学生需要从头开始吗？",
];
const qlist = slides
  .slice(13)
  .map(
    (s, i) =>
      "<article><h2><b>按 " +
      (i + 1) +
      "</b>" +
      qs[i] +
      "<em>" +
      s.num +
      " / " +
      String.fromCharCode(65 + i) +
      "</em></h2><p>" +
      s.say +
      "</p></article>",
  )
  .join("");
const fourth = page(
  "quick",
  "提问速查",
  "第 13 页按 1 – 6，按 0 返回",
  qlist +
    "<article><h2>开放社群为什么能带来信息复利？</h2><p>用户可以自愿公开有价值的资料和判断，其他人分享不同经验、补充证据并指出变化。后来者从更新过的成果出发，再把新发现带回来。个人研究方法已可复用，开放社群是用户规模扩大后的应用愿景。</p></article><article><h2>如何分别验证模型判断和用户体验？</h2><p>这 18 项检验了六类合成场景中的条件判断。真实任务还要求资料可追溯、选择能保留、研究可恢复。我们通过公开资料实测、浏览器回归和同学试用反馈分别验证这些环节。</p></article>",
  "每题先用一两句话回应。备答页右上角也能点回总结。",
);
const notes = [
  [
    "需求与研究范围",
    a("s1", "中科大软件学院就业提醒") +
      "提及 20 多家单位、300 多个岗位。" +
      a("s3", "Head 与 Eisenberg 的 2010 年调查") +
      "覆盖美国 25 所高校，共 8,353 份自愿回复。41% 与 18% 对应判断相关性与寻找来源，不能推算本校比例。",
  ],
  [
    "同类产品与典型用法",
    [
      a("gpt", "ChatGPT"),
      a("gemini", "Gemini"),
      a("perplex", "Perplexity"),
      a("deep", "Deep Research"),
      a("notebook", "NotebookLM / Gemini Notebook"),
    ].join("、") +
      "。按官方介绍选取典型任务，与" +
      a("mid", "中期需求分析") +
      "对照。对比聚焦学生如何在不同任务间衔接。",
  ],
  [
    "信息资源与贡献边界",
    a("know", "USTC-Know") +
      " 是研发成员另行开发的项目。" +
      a("store", "校内公开子集") +
      "共 6,339 份，其中 1,845 份文件占 29.1%。" +
      a("catalog", "校外目录") +
      "按网址去重得到 172 项。早期 140 项目录的跨校检索另见" +
      a("obs", "调研记录") +
      "。" +
      a("guide", "Campus Lumen") +
      "将发现、比较、核查与复用接入工作台。",
  ],
  [
    "课程选型与原文证据",
    a("review", "候选分支 #78") +
      "，提交 cf706c3。视频使用合成身份和测试邮件通道，真实检索与模型调用，剪去等待。下面的引文数量来自同一题目的另一次实测。4 份资料、27 段不同摘录、44 处引用标记。第 9 页取自" +
      a("source4", "工具说明") +
      "的引文 4.6。另一次" +
      a("fields", "公开表格核查") +
      "覆盖 55 个岗位和 358 处文本位置。",
  ],
  [
    "条件判断与独立实验",
    a("semantic", "实验记录") +
      "、" +
      a("regression", "已知样本") +
      "、" +
      a("holdout", "首次独立样本") +
      "。固定实现后由未见提示词和代码的评审编写 6 例。示例取自第四例租房条件核查，分别对应冲突、不符合和未知。核对" +
      a("quote", "引文位置") +
      "及" +
      a("match", "冲突依据") +
      "的代码节选见备答 B。",
  ],
  [
    "性能与恢复",
    "课程任务取一次走查的五个成功请求。" +
      a("bench", "本机实验") +
      "使用公开快照 002f5f41cb，按六组中位数计算，读取与恢复耗时降幅为 28.2% 和 49.2%。85.2 秒来自另一次单独汇总。",
  ],
  [
    "试用、协作与回归",
    a("issue", "原反馈 #56") +
      "只显示首批 10 条，" +
      a("fix", "修复 #63") +
      "按同一关键词读到去重后的 257 份。测试数量见" +
      a("review", "版本记录") +
      "及" +
      a("quality", "自动检查") +
      "。可查" +
      a("team", "中期汇报") +
      "、" +
      a("design", "设计约定") +
      "和" +
      a("src", "模块文档") +
      "。",
  ],
  [
    "跨任务应用",
    "第 4 页为需求示例。第 8 页五种成果见" +
      a("guide", "使用指南") +
      "。" +
      a("bench", "校内通知对照") +
      "和" +
      a("obs", "跨学科文献调研") +
      "提供不同任务的走查记录。第 13 页的开放社群为应用愿景。",
  ],
  [
    "汇报参考",
    "参考所供《完整故事线版》与" +
      a("uw", "华盛顿大学六分钟结项要求") +
      "、" +
      a("merced", "加州大学默塞德分校检查表") +
      "、" +
      a("sibyl", "Sibyl") +
      "和" +
      a("forta", "FortaKnight") +
      "。",
  ],
];
const fifth = page(
  "citations",
  "资料出处与核对口径",
  "蓝色文字可打开对应资料",
  notes
    .map(([title, para]) => "<article><h2>" + title + "</h2><p>" + para + "</p></article>")
    .join(""),
  "部分仓库链接需要访问权限。研究走查与学生反馈分开陈述。",
);
if (count !== 5) throw Error("Booklet length changed");
const html =
  '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>Campus Lumen · 主讲手册</title><style>' +
  style +
  "</style></head><body>" +
  first +
  second +
  third +
  fourth +
  fifth +
  "</body></html>";
fs.writeFileSync("Campus-Lumen-Guide.html", html);
const browser = await chromium.launch({ executablePath: browserPath, headless: true });
try {
  const p = await browser.newPage({ offline: true });
  await p.setContent(html);
  await p.emulateMedia({ media: "print" });
  await p.evaluate(() => document.fonts.ready);
  const gaps = await p.evaluate(() =>
    Array.from(document.querySelectorAll("section"), (s) =>
      Math.round(
        s.querySelector("footer").getBoundingClientRect().top -
          s.querySelector("main").getBoundingClientRect().bottom,
      ),
    ),
  );
  console.log("Page content to footer gaps (px)", gaps);
  if (gaps.some((v) => v < 6)) throw Error("Booklet overflow");
  await p.pdf({ path: "Campus-Lumen-Guide.pdf", preferCSSPageSize: true, printBackground: true });
} finally {
  await browser.close();
}
