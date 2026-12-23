---
theme: none
canvasWidth: 1280
aspectRatio: 16/9
colorSchema: light
fonts:
  provider: none
routerMode: hash
monaco: false
preloadImages: false
twoslash: false
duration: 6min
transition: fade
record: false
htmlAttrs:
  lang: zh-CN
download: false
favicon: /campus-lumen-mark.svg
mcp: false
drawings:
  enabled: false
layout: none
title: "Campus Lumen"
part: ""
foot: ""
source: ""
clicks: 0
---

<section class="cover" data-sheet="1">
  <div class="cover-space"><img src="/campus-lumen-mark.svg" alt="开放罗盘"/><h1>Campus Lumen</h1></div>
</section>

<!--
0:00–0:05

各位老师好，我们的项目是 Campus Lumen。

资料出处
https://github.com/114August514/campus-lumen/blob/cf706c3436d54a0a657c3dc4924df36048233cd6/CONTEXT.md
-->

---
layout: talk
title: "项目背景与需求分析"
part: "需求与设计"
foot: ""
source: ""
clicks: 0
---

<div class="premise">信息分散在不同来源，学生围绕<span>个人目标</span>做选择。</div>
<div class="motivation">
  <div class="lead-stat">
    <div class="case-name">中科大软件学院就业提醒（2026 年）</div>
    <div class="hero-num">300<span>+</span></div>
    <h2>个岗位，来自 20 多家单位</h2>
    <p>面对几百个岗位，学生还要逐条核对专业要求和申请时间。</p>
  </div>
  <div class="survey-wrap">
    <EvidencePlot type="survey"/>
    <p>2010 年，Head 和 Eisenberg 调查了美国 25 所高校的 8,353 名学生。</p>
  </div>
</div>

<!--
0:05–0:30

学生做一个决定，常常要在官网、社交平台和个人笔记之间来回找资料。中科大软件学院的一份就业提醒就涉及三百多个岗位。哪些与我相关？一项美国高校调查也发现，判断相关性比找到来源更常让学生感到困难。

两组材料互相独立。41% 和 18% 描述 2010 年美国样本，不代表今天的科大学生。

资料出处
https://sse.ustc.edu.cn/2026/0916/c19741a753533/pagem.htm
https://firstmonday.org/ojs/index.php/fm/article/download/3484/2857?inline=1
-->

---
layout: talk
title: "同类产品分析与差异化定位"
part: "需求与设计"
foot: ""
source: ""
clicks: 0
---

<table class="matrix products">
<thead><tr><th>常用工具</th><th>典型用途</th><th>学生切换工具后的任务</th></tr></thead>
<tbody>
<tr><th>ChatGPT、Gemini</th><td>讨论方向，细化问题</td><td>将自己的条件带入后续检索和比较</td></tr>
<tr><th>Perplexity、Deep Research</th><td>搜索网页，综合线索</td><td>补齐遗漏的来源，核对时效和适用范围</td></tr>
<tr><th>NotebookLM</th><td>围绕所选资料研读</td><td>将新材料与原来的判断逐项对照</td></tr>
<tr><th>学校门户与机构官网</th><td>查阅正式通知</td><td>比较不同机构的要求，记录出处</td></tr>
</tbody></table>
<div class="position-line"><b>Campus Lumen</b><div><strong>面向大学生的智能信息研究与决策辅助工作台</strong><p>从查清一个事实到比较多种选择，学生都能回到原文核对依据。</p></div></div>

<!--
0:30–0:55

学生可以和对话助手讨论方向，用搜索工具寻找线索，用 NotebookLM 读材料。切换工具时，谁来记住我的条件？新资料会改变原来的判断吗？Campus Lumen 把个人目标、资料和结论出处保存在同一项目里。

只讨论一个常见的跨工具工作过程。避免断言某个产品缺少某项功能。

资料出处
https://help.openai.com/en/articles/9260256-chatgpt-capabilities-overview
https://support.google.com/gemini/answer/13278668?hl=en
https://www.perplexity.ai/help-center/en/articles/10352901-what-is-perplexity-pro
https://openai.com/index/introducing-deep-research/
https://support.google.com/notebooklm/answer/16215270?hl=en
https://github.com/114August514/campus-lumen/blob/7fe142bf8526a9174db0b485346091de71471b59/docs/product/requirements-handoff.md
https://github.com/114August514/campus-lumen/blob/cf706c3436d54a0a657c3dc4924df36048233cd6/docs/guide.md
-->

---
layout: talk
title: "探索、发现与信息处理"
part: "需求与设计"
foot: ""
source: ""
clicks: 0
---

<EntryFlow />

<!--
0:55–1:15

有人想探索人工智能的学习方向，有人想找实习，还有人已经拿到几份租房材料，只想把费用算清楚。学生可以从任何一个入口开始，也可以沿用之前选好的资料。

三句话代表不同的用户需求。它们可以独立完成，也能在一个项目里衔接。

资料出处
https://github.com/114August514/campus-lumen/blob/cf706c3436d54a0a657c3dc4924df36048233cd6/docs/guide.md
https://github.com/114August514/campus-lumen/blob/cf706c3436d54a0a657c3dc4924df36048233cd6/docs/experiments/guided-research.md
https://github.com/114August514/campus-lumen/blob/cf706c3436d54a0a657c3dc4924df36048233cd6/docs/experiments/campus-local.md
https://github.com/114August514/campus-lumen/blob/cf706c3436d54a0a657c3dc4924df36048233cd6/docs/design/student-journey/design-contract.md
-->

---
layout: talk
title: "多渠道信息获取与资料管理"
part: "资料与研究"
foot: ""
source: ""
clicks: 0
---

<ResourceBase />

<!--
1:15–1:40

学生可以搜索网页、粘贴网址，也能在本机导入文件。校内方面，我们接入了研发成员独立开发的另一个项目 USTC-Know，覆盖六十九个信源、六千多份公开资料。下面用一次课程选型，看看这些能力怎样配合。

1,845 份文件已包含在 6,339 份校内资料中。172 是去重后的校外网址数。

资料出处
https://github.com/114August514/ustc-know/tree/2f7b19e0c53a8a56716be81ec7185e8718fb0044
https://github.com/114August514/campus-lumen/blob/cf706c3436d54a0a657c3dc4924df36048233cd6/docs/experiments/continuous-research.md
https://github.com/114August514/campus-lumen/blob/cf706c3436d54a0a657c3dc4924df36048233cd6/src/search/research-catalog.ts
https://github.com/114August514/campus-lumen/blob/cf706c3436d54a0a657c3dc4924df36048233cd6/docs/public-sources.md
-->

---
layout: none
title: "产品演示"
part: ""
foot: ""
source: ""
clicks: 0
---

<Movie :live="$renderContext === 'slide'" />

<!--
1:40–2:50

播放完整演示，保留影片配乐。

从第 5 页翻入第 6 页自动播放。片尾停留在品牌画面，按右方向键继续。

资料出处
Campus-Lumen-1080p.mp4 · 70 秒，1920 × 1080，60 帧/秒。
cf706c3 隔离试用版。合成身份，测试邮件通道，实际检索和模型调用。剪辑略去等待。
-->

---
layout: talk
title: "条件变化与方案调整"
part: "应用价值"
foot: ""
source: ""
clicks: 0
---

<Decision />

<!--
2:50–3:05

交期缩短，老师只要求定位原文，就可以把时间留给检索和评测。手机上重开简报，新建议和原方案都能查到。

视频已演示期限变化。此处只点出手机端如何看新旧方案。图表和影片来自同一问题的两次实测。

资料出处
https://github.com/114August514/campus-lumen/pull/78
课堂选型实验原始简报及桌面、移动端实测截图，2026-12-23。
-->

---
layout: talk
title: "系统架构与成果生成"
part: "工程设计"
foot: ""
source: ""
clicks: 0
---

<Architecture />

<!--
3:05–3:30

如果只想核对一条规则，学生可以直接读到答案和出处。要比较多个选择，可以生成对照表。需要深入研究时，系统才按确认的范围去补查。模型理解材料，程序逐条核对授权、原文版本和引用位置。

五种成果按任务选择，不必走完固定步骤。补查示例可用心理学与神经科学课程调研，先做两轮网页检索，再用 Crossref 核对题录。

资料出处
https://github.com/114August514/campus-lumen/blob/cf706c3436d54a0a657c3dc4924df36048233cd6/src/README.md
https://github.com/114August514/campus-lumen/blob/cf706c3436d54a0a657c3dc4924df36048233cd6/docs/adr/0010-research-scope.md
https://github.com/114August514/campus-lumen/blob/cf706c3436d54a0a657c3dc4924df36048233cd6/src/server/investigation.ts
https://github.com/114August514/campus-lumen/blob/cf706c3436d54a0a657c3dc4924df36048233cd6/src/server/research.ts
https://github.com/114August514/campus-lumen/blob/cf706c3436d54a0a657c3dc4924df36048233cd6/docs/experiments/guided-research.md
https://github.com/114August514/campus-lumen/blob/cf706c3436d54a0a657c3dc4924df36048233cd6/docs/guide.md
https://github.com/114August514/campus-lumen/blob/cf706c3436d54a0a657c3dc4924df36048233cd6/docs/adr/0002-ai-runtime.md
-->

---
layout: talk
title: "核心创新与工程贡献"
part: "工程设计"
foot: "另一项实测 · 公开岗位表"
source: "55 个岗位，358 处原文均可定位"
clicks: 1
---

<Trace :step="$clicks" />

<!--
3:30–4:00

条件变了，可以沿着原来的资料继续判断。换个问题，也能复用研究方法。看这条引文，工具虽然在本机运行，问答时却可能把资料发出去。
[click] 编号四点六对应的原文写明了这一点。学生可以核对证据，再决定怎样使用工具。

展开引文 4.6。举例来自同题的另一份简报。发送行为属于被比较的工具。

资料出处
https://github.com/tutuhong2001/LLM-Learning-Notes
https://github.com/114August514/campus-lumen/pull/78
https://github.com/114August514/campus-lumen/blob/cf706c3436d54a0a657c3dc4924df36048233cd6/src/ai/research.ts
课程项目简报的“数据是否留在本机”一行与来源 4 的摘录 6。
https://github.com/114August514/campus-lumen/blob/cf706c3436d54a0a657c3dc4924df36048233cd6/docs/experiments/opportunity-acceptance.md
https://github.com/114August514/campus-lumen/blob/cf706c3436d54a0a657c3dc4924df36048233cd6/src/domain.ts#L70-L74
https://github.com/114August514/campus-lumen/blob/cf706c3436d54a0a657c3dc4924df36048233cd6/docs/adr/0010-research-scope.md
-->

---
layout: talk
title: "条件判断与跨领域验证"
part: "实验验证"
foot: "两组测试均由真实模型处理合成材料。独立样本由未看过代码和提示词的评审在实现固定后编写。"
source: ""
clicks: 0
---

<SemanticResults />

<!--
4:00–4:25

租房时，一处说能养猫，另一处却禁止。系统标出矛盾，也区分明确不符合和信息不足。要求模型给出冲突依据后，三十一项判断从二十九项通过提升到全部通过。六类独立合成案例的十八项判断也都通过。

租房示例取自独立合成样本。18 项是六个领域首次验证的总数，不代表真实用户任务准确率。

资料出处
https://github.com/114August514/campus-lumen/blob/cf706c3436d54a0a657c3dc4924df36048233cd6/docs/experiments/semantic-assessment.md#结果
https://github.com/114August514/campus-lumen/blob/cf706c3436d54a0a657c3dc4924df36048233cd6/experiments/semantic-assessment/regression.json
https://github.com/114August514/campus-lumen/blob/cf706c3436d54a0a657c3dc4924df36048233cd6/experiments/semantic-assessment/holdout.json
https://github.com/114August514/campus-lumen/blob/cf706c3436d54a0a657c3dc4924df36048233cd6/src/semantic-assessment.ts#L26-L33
https://github.com/114August514/campus-lumen/blob/cf706c3436d54a0a657c3dc4924df36048233cd6/docs/adr/0009-semantic-assessment.md
-->

---
layout: talk
title: "系统性能与工程质量"
part: "实验验证"
foot: ""
source: ""
clicks: 0
---

<Performance />

<!--
4:25–4:55

以一次课程选型为例，两轮检索和生成简报共用约七十四秒。改用索引定位校内资料后，恢复两份勾选的耗时中位数从八十毫秒降到四十毫秒。研究中断时可以保留已读资料，只重试汇总。

研究请求包括网络等待。校内实验按六组测量分别取耗时中位数和进程内存峰值。85.2 秒的恢复来自另一次运行。

资料出处
https://github.com/114August514/campus-lumen/blob/cf706c3436d54a0a657c3dc4924df36048233cd6/docs/experiments/campus-local.md
https://github.com/114August514/campus-lumen/pull/78
隔离走查最后一个注册会话中的五次请求，数据保留在 data/evidence.json。
https://github.com/114August514/campus-lumen/blob/cf706c3436d54a0a657c3dc4924df36048233cd6/src/server/campus.ts
https://github.com/114August514/campus-lumen/blob/cf706c3436d54a0a657c3dc4924df36048233cd6/src/ai/task-signal.ts
独立汇总 85,173 毫秒，另一次完整走查 73,904 毫秒。
https://github.com/114August514/campus-lumen/pull/78
https://github.com/114August514/campus-lumen/actions/runs/51131661999
-->

---
layout: talk
title: "团队分工与协作"
part: "项目交付"
foot: ""
source: ""
clicks: 0
---

<TeamRoles />

<!--
4:55–5:20

我们先一起梳理学生需求，确定产品方向。研发成员负责产品架构和核心研发。设计成员负责视觉与交互设计。设计和开发过程中，我们一起核对用户的操作路径，最后共同验收，再根据试用反馈调整产品。

按图从上往下介绍共同职责、个人分工和协作方式。

资料出处
https://github.com/114August514/campus-lumen/blob/7fe142bf8526a9174db0b485346091de71471b59/presentations/midterm/slides.md
https://github.com/114August514/campus-lumen/blob/cf706c3436d54a0a657c3dc4924df36048233cd6/docs/design/student-journey/design-contract.md
-->

---
layout: none
title: "从个人信息决策到社群协作"
part: "项目交付"
foot: ""
source: ""
clicks: 0
---

<section class="closing community" data-sheet="13">
<header class="close-head"><div class="mini-brand"><img src="/campus-lumen-mark.svg" alt=""/>Campus Lumen</div></header>
<h1 class="closing-text">从个人信息决策到<em>社群协作</em></h1>
<div class="close-columns">
  <section class="delivered">
    <h2>个人信息工作台</h2>
    <p>从查清一个事实，到作出有依据的选择。</p>
    <dl>
      <div><dt>探索</dt><dd>从模糊的兴趣中理出值得追问的问题</dd></div>
      <div><dt>发现</dt><dd>围绕个人目标，从不同来源找到线索</dd></div>
      <div><dt>决策</dt><dd>比较方案、核对出处，标明哪些信息待确认</dd></div>
    </dl>
  </section>
  <section class="vision">
    <h2>应用愿景 <span>·</span> <em>信息复利</em></h2>
    <p>随着用户规模扩大，我们希望开放主题社群。</p>
    <dl>
      <div><dt>分享</dt><dd>成员自愿分享有价值的资料和研究成果</dd></div>
      <div><dt>讨论</dt><dd>补充不同视角和亲身经验，交叉核对证据</dd></div>
      <div><dt>更新</dt><dd>修正过时信息，让后来者接着探索</dd></div>
    </dl>
  </section>
</div>
<div class="end-foot"><span>让一个人的发现，成为更多人的研究起点。</span><span>谢谢各位老师</span></div>
</section>

<!--
5:20–5:40

从探索兴趣、寻找机会，到日常生活中的选择，学生都能找到判断的依据。随着用户规模扩大，我们希望开放主题社群，让信息在分享、讨论和核查中产生复利。让一个人的发现，成为更多人的研究起点。谢谢各位老师。

收在“更多人的研究起点”。个人研究和方法复用已可使用，开放主题社群是愿景。按 1 至 6 查看备答，按 0 返回。

资料出处
https://github.com/114August514/campus-lumen
https://github.com/114August514/campus-lumen/blob/cf706c3436d54a0a657c3dc4924df36048233cd6/docs/guide.md
https://github.com/114August514/campus-lumen/blob/cf706c3436d54a0a657c3dc4924df36048233cd6/docs/adr/0010-research-scope.md
https://github.com/114August514/campus-lumen/blob/cf706c3436d54a0a657c3dc4924df36048233cd6/docs/experiments/continuous-research.md
-->

---
layout: talk
title: "校内资料筛选与校外目录"
part: "资料口径"
foot: "跨校检索实测"
source: "早期目录收录 140 个网址。一次调研取得的 6 份资料中，5 份来自目录外。"
clicks: 0
---

<div class="sources-detail">
<section><h2>校内公开资料</h2>
  <dl><dt>USTC-Know 提供原始资料</dt><dd>原有 8,169 条记录，按访问权限、网址和解析完整性筛选。排除全部 84 条明确受限记录。</dd>
  <dt>Campus Lumen 只读接入</dt><dd>69 个信源，6,339 份公开资料。保留原始索引和每份资料的出处。</dd>
  <dt>分别核对两项权限</dt><dd>资料是否允许访问，所选内容能否交给外部模型处理。</dd></dl></section>
<section><h2>校外目录（网址数）</h2><CatalogBands /><p>150 项普通入口与 25 项聚合线索去重后共 172 个网址，目录外可继续用 Exa 检索。</p></section>
</div>

<!--
备答 A

研发成员独立开发的 USTC-Know 提供正文和解析结果。我们通过独立索引接入获准的公开资料。校外目录是研究起点。早期目录有一百四十个地址时，我们做过一次跨校检索，六个结果里有五个来自目录之外。

资料出处
https://github.com/114August514/campus-lumen/blob/cf706c3436d54a0a657c3dc4924df36048233cd6/docs/experiments/continuous-research.md
https://github.com/114August514/campus-lumen/blob/7fe142bf8526a9174db0b485346091de71471b59/docs/product/requirements-handoff.md
https://firstmonday.org/ojs/index.php/fm/article/download/3484/2857?inline=1
https://github.com/114August514/campus-lumen/blob/cf706c3436d54a0a657c3dc4924df36048233cd6/src/search/research-catalog.ts
https://github.com/114August514/ustc-know/tree/2f7b19e0c53a8a56716be81ec7185e8718fb0044
https://github.com/114August514/campus-lumen/blob/cf706c3436d54a0a657c3dc4924df36048233cd6/docs/experiments/campus-local.md
https://github.com/114August514/campus-lumen/blob/cf706c3436d54a0a657c3dc4924df36048233cd6/docs/experiments/guided-research.md
-->

---
layout: talk
title: "原文定位与条件校验"
part: "技术实现"
foot: ""
source: ""
clicks: 0
---

<ProofChecks />

<!--
备答 B

程序先用资料版本和起止位置回到原文，逐字核对引文。要判断某项条件冲突，还要核对需求与原文两边的片段。任何一边找不到，就保留为待核验。这些检查确认引文的归属。学生还可以查看上下文，判断原文对结论的支持程度。

资料出处
https://github.com/114August514/campus-lumen/blob/cf706c3436d54a0a657c3dc4924df36048233cd6/src/domain.ts#L70-L74
https://github.com/114August514/campus-lumen/blob/cf706c3436d54a0a657c3dc4924df36048233cd6/src/semantic-assessment.ts#L26-L33
https://github.com/114August514/campus-lumen/blob/cf706c3436d54a0a657c3dc4924df36048233cd6/docs/adr/0009-semantic-assessment.md
https://github.com/114August514/campus-lumen/blob/cf706c3436d54a0a657c3dc4924df36048233cd6/docs/experiments/semantic-assessment.md#结果
-->

---
layout: talk
title: "研究范围与调用预算"
part: "资源与成本"
foot: ""
source: ""
clicks: 0
---

<div class="budget">
  <h2>一次调研的预算示例</h2>
  <div class="bounds"><div>检索轮次<strong>2 <em>轮</em></strong></div><div>每轮阅读上限<strong>2 <em>页</em></strong></div><div>简报引用资料<strong>4 <em>份</em></strong></div></div>
  <table class="matrix compact"><tbody><tr><th>开始前</th><td>学生确认检索词、轮次和阅读量。</td></tr><tr><th>研究中</th><td>模型根据证据缺口选择补查方向，程序限制可用工具和检索轮次。</td></tr><tr><th>中断后</th><td>保留已完成的轮次，从中断处继续。重新发起的请求可能计次。</td></tr></tbody></table>
</div>

<!--
备答 C

以演示中的一次选型为例，学生确认了两轮网页检索，每轮最多读两页。研究中的搜索、阅读和模型分析会分别发起请求，所以不能把两轮检索等同于两次模型调用。重新发起的请求可能计次。

资料出处
https://github.com/114August514/campus-lumen/blob/cf706c3436d54a0a657c3dc4924df36048233cd6/src/investigation.ts
https://github.com/114August514/campus-lumen/blob/cf706c3436d54a0a657c3dc4924df36048233cd6/src/server/trial.ts
https://github.com/114August514/campus-lumen/blob/cf706c3436d54a0a657c3dc4924df36048233cd6/src/server/investigation.ts
https://github.com/114August514/campus-lumen/blob/cf706c3436d54a0a657c3dc4924df36048233cd6/docs/operations/trial.md
-->

---
layout: talk
title: "来源权限与个人信息保护"
part: "权限边界"
foot: "项目文件与个人平台登录留在用户本机。线上试用版提供公开资料研究。"
source: ""
clicks: 0
---

<table class="matrix privacy-table"><thead><tr><th>学生操作</th><th>数据范围</th><th>用户控制</th></tr></thead><tbody>
 <tr><th>浏览校内资料</th><td>获准的校园公开资料</td><td>检索与原文摘录无需外部模型。</td></tr>
 <tr><th>调用模型研读</th><td>本次问题和所选资料的许可范围</td><td>学生确认范围，服务端核对权限。</td></tr>
 <tr><th>继续追问</th><td>所选来源的标题、引文和同范围对话</td><td>缩小范围时，原范围的对话不会随问题发出。</td></tr>
 <tr><th>复用工作流</th><td>经确认的方法和设置</td><td>新任务不自动带入上一次的私人笔记。</td></tr>
</tbody></table>

<!--
备答 D

阅读权限与模型处理权限分别核对。对于学生资料，用户要知道当前选择的范围。缩小来源后，以前在更大范围内的问答不会自动外发。工作流复用的是方法，笔记另行保存。

资料出处
https://github.com/114August514/campus-lumen/blob/cf706c3436d54a0a657c3dc4924df36048233cd6/docs/adr/0010-research-scope.md
https://github.com/114August514/campus-lumen/blob/cf706c3436d54a0a657c3dc4924df36048233cd6/src/BriefQuestions.tsx
https://github.com/114August514/campus-lumen/blob/cf706c3436d54a0a657c3dc4924df36048233cd6/docs/operations/trial.md
-->

---
layout: talk
title: "协作记录与交付文档"
part: "工程实践"
foot: "项目仓库　github.com/114August514/campus-lumen"
source: "问题 #56 · 修复 #63"
clicks: 0
---

<div class="document-map">
 <section class="records"><h2>试用反馈与版本迭代</h2>
 <div><b>记录</b><p>校内检索只能看首批 10 条，学生希望继续浏览。</p></div>
 <div><b>修复</b><p>分批加载去重结果，跨页保留选择，核对最后一批。</p></div>
 <div><b>回归</b><p>复查勾选、预览和引文跳转，验证重新打开后仍能继续研究。</p></div>
 </section>
 <section class="deliverables"><h2>可核查的交付物</h2><dl>
 <dt>需求分析</dt><dd>学生任务、调研依据与验收条件</dd>
 <dt>架构决策</dt><dd>技术选择、接口职责与资料权限</dd>
 <dt>使用与部署</dt><dd>学生使用指南、部署与回退步骤</dd>
 <dt>自动化验证</dt><dd>单元测试、浏览器测试与持续集成记录</dd>
 </dl></section></div>

<!--
备答 E

一条试用反馈可以追到问题单、代码改动和浏览器验收。需求分析、技术决策与用户指南分开维护，接口行为由代码和测试定义。例如设计时规定跨页保留勾选，开发时让资料标识跨页保持一致，最后通过浏览器验收。

资料出处
https://github.com/114August514/campus-lumen/issues/56
https://github.com/114August514/campus-lumen/pull/63
https://github.com/114August514/campus-lumen/pull/78
https://github.com/114August514/campus-lumen/blob/7fe142bf8526a9174db0b485346091de71471b59/presentations/midterm/slides.md
https://github.com/114August514/campus-lumen
https://github.com/114August514/campus-lumen/blob/cf706c3436d54a0a657c3dc4924df36048233cd6/docs/adr/README.md
https://github.com/114August514/campus-lumen/blob/cf706c3436d54a0a657c3dc4924df36048233cd6/docs/operations/trial.md
-->

---
layout: talk
title: "任务恢复与资源占用"
part: "可靠性"
foot: "85.2 秒是单独重试汇总的耗时。主讲中的 73.9 秒来自另一次完整调研。"
source: ""
clicks: 0
---

<div class="recovery">
  <section class="resume"><h2>汇总中断后的恢复</h2>
  <div class="fault-time"><b>85.2</b> 秒</div><p>保留已读取的 4 份资料，单独重试汇总，生成完整简报。</p>
  <p>汇总时限为 120 秒，用户可随时停止。</p></section>
  <section><h2>校内资料读取的峰值内存</h2>
    <table class="matrix memory"><thead><tr><th>操作</th><th>按网址定位</th><th>按索引定位</th></tr></thead><tbody>
    <tr><th>读取摘录</th><td>56.66 MiB</td><td>55.39 MiB</td></tr><tr><th>恢复勾选</th><td>25.49 MiB</td><td>23.32 MiB</td></tr></tbody></table>
    <p>固定两份通知，交替运行六组，取各组进程常驻内存峰值的最大值。MiB 为二进制兆字节。</p>
  </section>
</div>

<!--
备答 F

一次汇总超时后，我们沿用四份资料，只重试最后一步，约八十五秒后得到简报。对本机实验，每组都核对了新旧读取路径返回的内容，六组结果相同。两个任务单独计时，前者反映一次研究的恢复过程，后者比较同一组通知的读取方式。

资料出处
https://github.com/114August514/campus-lumen/pull/78
https://github.com/114August514/campus-lumen/blob/cf706c3436d54a0a657c3dc4924df36048233cd6/docs/experiments/campus-local.md
https://github.com/114August514/campus-lumen/blob/cf706c3436d54a0a657c3dc4924df36048233cd6/src/ai/task-signal.ts
独立汇总 85,173 毫秒，另一次完整走查 73,904 毫秒。
-->
