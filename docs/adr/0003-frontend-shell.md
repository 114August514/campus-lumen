# 0003 — 从提问进入工作区，保持独立品牌

已采纳。最初用于界面原型，后续具体布局由设计契约维护。

## 决策

学生可以从一个问题开始，按需查看项目、资料、需求与证据，用同一工作区继续研究。沿用 React、Vite、Material UI 和 Emotion，复用成熟控件和主题机制。保留导航、主内容、上下文面板这三种职责，窄屏按需要显示。

参考真实产品的交互方式，建立独立视觉身份。项目与学校无官方隶属关系，不使用学校官方标识或其他产品的品牌资产。只复用项目所有者确认的开放罗盘，不移植旧工程实现。

## 取舍和验证

最初的界面原型演练了提问、来源连接、导航和抽屉。当时的示例回复与占位状态只用来验证布局。首轮十项 Playwright 检查及桌面、手机截图不能证明已经接入实时检索或完成研究任务。后续实际操作与历史回放见[学生流程验证](../experiments/student-journey.md)。

现行[设计规范](../design/student-journey/DESIGN.md)定义视觉与品牌规则，[设计契约](../design/student-journey/design-contract.md)记录采集到的参考、适用范围和取舍，[前端交接](../design/student-journey/implementation-handoff.md)说明变更和验收流程。

初始参考包括 [NotebookLM 工作区](https://blog.google/innovation-and-ai/models-and-research/google-labs/notebooklm-new-features-december-2024/)、[Gemini Notebook](https://support.google.com/gemininotebook/answer/16206563?hl=zh-Hans) 以及 [Material UI 主题](https://mui.com/material-ui/customization/theming/)和[组件](https://mui.com/material-ui/all-components/)。
