# Campus Lumen 协作约定

先读 [CONTEXT.md](CONTEXT.md)，再从 [README](README.md) 查找任务所需的文档。产品名统一写作 Campus Lumen，版本归 Git 标签与发布记录。复现实验可引用精确提交和数据版本。

## 变更边界

- 按用户能独立体验的改进拆分任务，用 Issue 和可审查的 PR 交付。可并行处理独立工作。遵守用户的冻结、合并与发布授权。
- 优先打通学生的完整任务。答辩只改变优先级，单个演示场景不能限定产品。非阻塞改进记入 Issue。
- 集成优先。先复用现有能力、成熟工具和轻量组合。自研通用能力须满足[例外条件](docs/adr/0001-foundation.md#集成优先)。不修改旧工程，不引入其兼容负担。
- **Use deterministic code to enforce invariants, and use models to interpret semantics. Never turn an evaluation dataset into a hand-written language engine.** 判断边界见[语义评估决策](docs/adr/0009-semantic-assessment.md)。
- 遵守[资料授权](docs/adr/0010-research-scope.md#资料授权)与[选择和恢复](docs/adr/0010-research-scope.md#预算与恢复)约束。不得擅自扩大授权、静默丢弃选择、伪造引用或将回放冒充实时结果。不要提交密钥、个人信息、私有快照或本机配置。
- 界面变更先遵循 [Reference-First 流程](docs/design/student-journey/implementation-handoff.md#reference-first)。按[验证约定](docs/operations/development.md#验证约定)报告实测、失败与未覆盖范围，不把原型描述为生产就绪。

## 单一事实来源

| 发生变化的事实 | 维护位置 |
| --- | --- |
| 产品概念和用户控制原则 | [领域定义](CONTEXT.md) |
| 授权边界、长期技术选择与理由 | [架构决策记录](docs/adr/README.md) |
| 接口、字段、限额与默认值 | [代码与测试](src/README.md)，操作文档链接到对应实现 |
| 使用步骤、运行和部署 | [使用指南](docs/guide.md)与[运维文档](docs/operations/README.md) |
| 实验条件、样本和结果 | [实验记录](docs/experiments/README.md) |
| 待办、验收进展与变更历史 | Issues、PR 和 Git，不在仓库另建进度日志 |

目录 README 只做导航。改动同一事实时，更新它的权威位置，其他文档用链接引用。
