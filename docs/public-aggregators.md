# 校外聚合信源筛选

2026-12-21 · 55 个候选 · 优先 11 个 · 补充 14 个 · 暂缓 30 个

先从跨机构目录找候选，再回学校、用人单位、会议或资助方核对原始公告。目录中的年份只说明看到过该届条目。开放状态、资格、截止时间和经费以当届原文为准。

## 如何查

- `bun run sources --aggregators 优先` 显示优先选择的 11 个入口。
- `bun run sources --aggregators 科研 暑研` 查跨学校暑研线索。
- `bun run sources --aggregators --json 竞赛 浏览器` 输出可用浏览器查看的竞赛目录。JSON 为供程序读取的结构化文本。
- [完整筛选数据](../data/public-aggregators.json)和[原 100 条目录](public-sources.md)分别查询，部分平台重叠。查询命令只读本地数据，不联网，不授权自动抓取。

## 怎样筛选

优先考虑能跨机构发现项目、近期有可辨识条目、能沿线索查回发布方的入口。内容重复、受众较窄、更新不明或详情受限的站点仅作补充。优先级表示发现顺序，不评价机构或个人。机构包括大学、政府部门和公共研究机构，平台包括第三方目录及专业服务，社区指志愿者维护的资料。

本机匿名抽查 55 个公开入口，对其中 9 个动态页面另用 Chromium 查看。入选项中，16 个可直接读取公开页面，8 个通过浏览器看到目录、筛选控件或条目，1 个只在网页检索工具中读到内容。本次未登录、未提交申请、未批量下载项目详情，也未验证长期更新频率或批量复用许可。

## 优先入口

| 方向 | 入口 | 来源 | 读取方式 | 实测与使用限制 |
| --- | --- | --- | --- | --- |
| 科研 | [国际科研实习清单](https://github.com/cascade77/research-opportunities) | 社区 | 直接 | 跨国家和学科，有项目官网链接。南洋理工条目年份落后于官网。 |
| 科研 | [EURAXESS 职位与资助检索](https://euraxess.ec.europa.eu/jobs/search) | 机构 | 直接 | 能看到具体职位及研究阶段筛选。区分博士后和本科生可参与的项目。 |
| 升学 | [保研信息通知网](https://www.baoyannews.com/) | 平台 | 直接 | 多校通知包含原文跳转。抽查浙江师范大学一条，校方页面可达。 |
| 升学 | [研招网 硕士专业目录](https://yz.chsi.com.cn/zsml/) | 机构 | 浏览器 | 可见 2027 年目录及查询条件。未提交查询，院系要求另查当年简章。 |
| 交流 | [欧盟 Erasmus Mundus 项目目录](https://www.eacea.ec.europa.eu/scholarships/erasmus-mundus-catalogue_en) | 机构 | 直接 | 项目名称直接链接到项目站点。抽查 DCMAPS 官网可达，奖学金需单独确认。 |
| 实习 | [国家大学生就业服务平台 职位信息](https://www.ncss.cn/student/jobs/index.html) | 机构 | 浏览器 | 浏览器可见招聘单位、人数和发布日期。要求及投递状态回招聘单位核对。 |
| 竞赛 | [赛氪 竞赛广场](https://www.saikr.com/contests) | 平台 | 浏览器 | 可见具体赛事、报名及比赛时间。赛事等级、收费和校内认可度需分别核实。 |
| 科研 | [CCFDDL 会议截稿目录](https://ccfddl.com/) | 社区 | 浏览器 | 可见 2027 年会议和时区。逐项回会议官网核对摘要、全文及延期日期。 |
| 文献 | [ChinaXiv 中国科学院科技论文预发布平台](https://www.chinaxiv.org/) | 机构 | 直接 | 可见带日期和版本的论文列表。预印本需与正式发表版本区分。 |
| 文献 | [PubMed 生物医学文献](https://pubmed.ncbi.nlm.nih.gov/) | 机构 | 直接 | 可见文献条目与检索入口。摘要可读不代表全文开放。 |
| 文献 | [OpenReview 会议与论文](https://openreview.net/) | 平台 | 直接 | 可见会议和研讨会入口。区分投稿、公开评审与最终录用。 |

## 补充入口

| 方向 | 入口 | 来源 | 读取方式 | 实测与使用限制 |
| --- | --- | --- | --- | --- |
| 科研 | [伊利诺伊大学 本科暑研数据库](https://researchops.web.illinois.edu/) | 机构 | 检索页 | 网页检索可见国际学生筛选和东京大学 UTRIP 条目。本机直接连接失败，保留作人工查漏。 |
| 科研 | [GreenyNg 研究机会日历](https://github.com/GreenyNg/research-opportunities) | 社区 | 直接 | 可见项目链接、JSON 数据和日历文件。仅核对目录，未验证日历同步。 |
| 科研 | [Mitacs 2027 项目清单](https://github.com/HusnainKhushid/mitacs-projects-2027) | 社区 | 直接 | 按学科、省份和大学组织。单年度非官方清单，先查当届申请资格与窗口。 |
| 科研 | [jobs.ac.uk 学术岗位](https://www.jobs.ac.uk/search/) | 平台 | 直接 | 看到研究助理和研究员职位，核对用人单位的学历和工作许可要求。 |
| 科研 | [Nature Careers 科学岗位](https://www.nature.com/naturecareers/jobs/) | 平台 | 直接 | 可见博士及研究岗位，主要适合进阶研究需求。 |
| 升学 | [保研站 夏令营通知](https://baoyanzhan.com/notices/summer-camp) | 平台 | 直接 | 列表显示学院与已截止状态。抽查一条详情未能打开，按标题回校方查。 |
| 升学 | [寻鹿 Seekoffer](https://www.seekoffer.com.cn/) | 平台 | 浏览器 | 浏览器可见学校和材料提示。只用于交叉查漏，未核实登录后的功能。 |
| 交流 | [Scholars4Dev 奖学金清单](https://www.scholars4dev.com/) | 平台 | 直接 | 可见多个国家的奖项。核对奖学金主办方的国籍与学段限制。 |
| 交流 | [Opportunity Desk](https://opportunitydesk.org/) | 平台 | 直接 | 可见跨机构的竞赛和资助公告。先核实地区限制与费用。 |
| 实习 | [Picrew 国内大模型实习清单](https://github.com/Picrew/Campus2027) | 社区 | 直接 | 有多个企业来源和申请链接。页面标注 2026-09-03 更新，不能据此判断在招。 |
| 实习 | [高校人才网](https://www.gaoxiaojob.com/) | 平台 | 直接 | 可见高校与科研机构岗位。许多面向硕博，先核对学历要求。 |
| 竞赛 | [指南者 竞赛库](https://m.compassedu.hk/competition) | 平台 | 浏览器 | 浏览器可见专业分类和具体赛事。倒计时仅作提示，回主办方查截止时间。 |
| 竞赛 | [竞观](https://www.jingrace.com/) | 平台 | 浏览器 | 可见跨学科竞赛名录，页面标注 2026 春季。不能替代本校认定目录。 |
| 竞赛 | [Kaggle 竞赛目录](https://www.kaggle.com/competitions) | 平台 | 浏览器 | 公开页面可浏览竞赛栏目。参赛条件和数据许可逐赛核实。 |

## 抽查原始发布方

- [国际科研实习清单](https://github.com/cascade77/research-opportunities)记录了南洋理工大学 2026 年暑研。[校方项目页](https://www.ntu.edu.sg/about-us/global/global-connect-fellowship)已经列出 2027 年批次。年份、毕业时间要求应查当届官网。
- [保研信息通知网](https://www.baoyannews.com/)的浙江师范大学条目提供[教育学院原始通知](https://jky.zjnu.edu.cn/2026/0920/c4104a581748/page.htm)。网页检索工具未打开原站，本机直接读取成功，标题与学院及届次一致。
- [欧盟联合硕士目录](https://www.eacea.ec.europa.eu/scholarships/erasmus-mundus-catalogue_en)可跳到 [DCMAPS 项目站](https://www.dcmaps.eu/)。具体奖学金条款需继续核对项目说明。

这三条是人工抽查，不代表其余条目的准确率。未将目录页用作申请条件的证据。

## 暂缓清单

以下仅记录本轮未选原因。临时不可达不代表网站失效。

- **访问受限或服务暂不可用（13）**　[www2.daad.de/deutschland/stipendium/datenbank/en/21148-scholarship-database](https://www2.daad.de/deutschland/stipendium/datenbank/en/21148-scholarship-database/)、[www.findaphd.com/phds](https://www.findaphd.com/phds/)、[www.scholarshipportal.com](https://www.scholarshipportal.com/)、[www.profellow.com](https://www.profellow.com/)、[www.sciencenet.cn](https://www.sciencenet.cn/)、[academicpositions.com/jobs](https://academicpositions.com/jobs)、[www.bachelorsportal.com](https://www.bachelorsportal.com/)、[www.mastersportal.com](https://www.mastersportal.com/)、[www.classcentral.com](https://www.classcentral.com/)、[www.science.org/careers](https://www.science.org/careers)、[www.unjobs.org](https://www.unjobs.org/)、[www.impactpool.org](https://www.impactpool.org/)、[www.51contest.com](https://www.51contest.com/)
- **未读到可核查的项目列表，或入口过于间接（8）**　[xingkebaoyan.com](https://xingkebaoyan.com/)、[github.com/dion-jy/phd-intern-board](https://github.com/dion-jy/phd-intern-board)、[github.com/ApplyTutorial/Intern](https://github.com/ApplyTutorial/Intern)、[www.pathwaystoscience.org/Undergrads.aspx](https://www.pathwaystoscience.org/Undergrads.aspx)、[www.nsf.gov/funding/initiatives/reu/search](https://www.nsf.gov/funding/initiatives/reu/search)、[github.com/SimplifyJobs/Summer2027-Internships](https://github.com/SimplifyJobs/Summer2027-Internships)、[www.unv.org](https://www.unv.org/)、[www.higheredjobs.com](https://www.higheredjobs.com/)
- **旧年度、经验指南或页面主题不符（6）**　[github.com/CS-BAOYAN](https://github.com/CS-BAOYAN)、[github.com/namewyf/Campus2026](https://github.com/namewyf/Campus2026)、[github.com/GuangLun2000/summer-research-app](https://github.com/GuangLun2000/summer-research-app)、[summerofcode.withgoogle.com/programs/2026/organizations](https://summerofcode.withgoogle.com/programs/2026/organizations)、[www.european-funding-guide.eu](https://www.european-funding-guide.eu/)、[aideadlin.es](https://aideadlin.es/)
- **与已选来源重叠或偏排名，增量有限（3）**　[opportunitiescorners.com](https://opportunitiescorners.com/)、[csrankings.org](https://csrankings.org/)、[www.semanticscholar.org](https://www.semanticscholar.org/)
