# Campus Lumen · 余庆杯答辩

[Slidev 源稿](slides.md) 共 19 页。前 13 页用于 6 分钟展示，后 6 页用于问答。每页的备注包含讲稿、预计时长和依据。公开版按职责展示团队分工，不含姓名、学号和录屏。

## 预览

在仓库根目录运行以下命令。答辩目录有独立的依赖和锁文件。

```sh
cd presentations/yuqing
bun install --frozen-lockfile --ignore-scripts
bun run dev
```

使用 Node.js 22.12 或更高版本和 Bun 1.4.5。打开终端显示的地址，默认是 [localhost:3184](http://localhost:3184/)。放映设备建议安装 Noto Sans CJK SC 和 Noto Serif CJK SC。

## 放映

- 方向键翻页。第 6 页可按 **V** 或点「选择本地影片」，选片后按空格播放或暂停。没有影片也能直接翻至第 7 页讲解方案调整。
- 需要自动播放或内嵌时，在启动或构建前把获准使用的 70 秒答辩片放到 `public/Campus-Lumen-1080p.mp4`。从第 5 页进入第 6 页时尝试自动播放。离开即停止。放映中按 **V** 更换的视频只用于当前标签页。
- 第 9 页多按一次右方向键查看引文。第 13 页用 **1–6** 跳到备答，按 **0** 返回总结。

## 导出与检查

在本目录运行。导出 PDF 和自动检查使用本机 Chromium。脚本优先读取 `CHROME` 环境变量，找不到系统浏览器时可将其设为浏览器可执行文件的绝对路径。

| 命令 | 结果 |
| --- | --- |
| `bun run build` | 构建静态站点到 `dist/` |
| `bun run portable` | 生成可离线打开的单文件 `Campus-Lumen.html` |
| `bun run pdf` | 生成带备答的 `Campus-Lumen.pdf`，视频页使用封面 |
| `bun run guide` | 从讲稿生成 `Campus-Lumen-Guide.html` 和 5 页主讲手册 PDF |
| `bun run test` | 检查上一次生成的离线 HTML，覆盖翻页、引文展开、图表、溢出和备答跳转 |
| `CL_FULL_RUN=1 bun run test` | 对已内嵌答辩片的离线 HTML 完整播放并检查音视频、暂停与重播 |

本地视频会进入构建目录和离线 HTML。分享前请确认影片可公开，或移出影片后重新构建。录屏、导出物和检查截图不纳入 Git。

## 内容维护

- [正文与备注](slides.md) 和 [讲稿导出脚本](scripts/guide.mjs) 共用每页的时间段、讲稿和资料出处。修改页数时同步核对备答快捷键与手册分页。
- [图表数据](data/evidence.json) 保留答辩时的统计口径，参考[出处清单](data/references.json)和[实验记录](../../docs/experiments/README.md)。资料数、去重网址数、引文锚点数和语义评测结果各有不同范围。
- [团队分工](data/team.json)、[图表组件](components/)、[页面布局](layouts/talk.vue) 和 [样式](style.css) 分开维护。[开放罗盘](../../public/campus-lumen-mark.svg) 直接复用产品资产。
