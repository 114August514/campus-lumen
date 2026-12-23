import { inTrial } from "../../session";
import { Citations, DecisionTable } from "../comparison/DecisionTable";
import { AuthorControls, DecisionContent } from "./BriefAuthor";
import { useMemo, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Dialog,
  Divider,
  FormControlLabel,
  IconButton,
  ListItemButton,
  Menu,
  MenuItem,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import EditOutlined from "@mui/icons-material/EditOutlined";
import ArrowBackRounded from "@mui/icons-material/ArrowBackRounded";
import DownloadRounded from "@mui/icons-material/DownloadRounded";
import MoreHorizRounded from "@mui/icons-material/MoreHorizRounded";
import DescriptionOutlined from "@mui/icons-material/DescriptionOutlined";
import { BriefLayout, type BriefPane } from "./BriefLayout";
import { BriefQuestions } from "./BriefQuestions";
import {
  isChecklistStep,
  contextScope,
  followUpSelection,
  briefSources,
  briefType,
  choiceStatus,
  importanceLabels,
  nextSteps,
  readingProcessingLabel,
  referenceId,
  statusColors,
  statusLabels,
  type Brief,
  type BriefSource,
} from "../../domain/brief";
import { downloadBrief } from "../../domain/brief-file";
import type { BriefWorkspace } from "./useBrief";
import type { CandidateSource } from "../../domain/comparison";
import type { Evidence } from "../../domain/evidence";

type Open = (source: CandidateSource, evidence?: Evidence) => void;

function Sources({
  sources,
  selected,
  toggle,
  onOpen,
  local,
}: {
  local: boolean;
  sources: BriefSource[];
  selected: number[];
  toggle: (id: number) => void;
  onOpen: Open;
}) {
  return (
    <>
      <Stack sx={{ p: 2.5, py: 2 }}>
        <Typography component="h2" variant="subtitle1">
          资料来源（{sources.length}）
        </Typography>
        {!local && (
          <Typography variant="caption" sx={{ color: "text.secondary" }}>
            勾选用于追问的资料
          </Typography>
        )}
      </Stack>
      <Divider />
      <Stack divider={<Divider />}>
        {sources.map(({ number, member, name, context, quotes }) => {
          const active = !local && selected.includes(number);
          const canToggle = !local && !!context;
          return (
            <Box
              key={number}
              sx={{ px: 2.25, py: 1.75, bgcolor: active ? "primary.light" : "transparent" }}
            >
              <Stack direction="row" spacing={1} sx={{ alignItems: "flex-start" }}>
                {!local && (
                  <Checkbox
                    size="small"
                    sx={{ p: 0.25, mt: "2px" }}
                    checked={active}
                    disabled={!context}
                    onChange={() => toggle(number)}
                    slotProps={{ input: { "aria-label": "追问包含来源 " + number } }}
                  />
                )}
                <Stack spacing={0.6} sx={{ minWidth: 0, flex: 1 }}>
                  <Box
                    onClick={canToggle ? () => toggle(number) : undefined}
                    sx={canToggle ? { cursor: "pointer" } : undefined}
                  >
                    <Typography variant="body2" sx={{ fontWeight: 600, lineHeight: 1.45 }}>
                      {number}. {name}
                    </Typography>
                    <Typography
                      variant="caption"
                      sx={{ color: "text.secondary", display: "block", mt: 0.35 }}
                    >
                      {new URL(member.source.url).hostname || "本机项目文件"} ·{" "}
                      {member.source.acquiredAt.slice(0, 10)} 获取 · {quotes.length} 条引文
                    </Typography>
                  </Box>
                  {name !== member.source.title && (
                    <Box component="details">
                      <Typography
                        variant="caption"
                        component="summary"
                        sx={{ color: "text.secondary" }}
                      >
                        来源标题
                      </Typography>
                      <Typography variant="body2">{member.source.title}</Typography>
                    </Box>
                  )}
                  <Stack direction="row" useFlexGap sx={{ flexWrap: "wrap", gap: 1.5 }}>
                    <Button
                      size="small"
                      sx={{ minWidth: 0, px: 0, minHeight: 26, fontSize: "0.8125rem" }}
                      onClick={() => onOpen(member.source)}
                    >
                      查看原文
                    </Button>
                    {new URL(member.source.url).protocol === "https:" && (
                      <Button
                        component="a"
                        size="small"
                        sx={{ minWidth: 0, px: 0, minHeight: 26, fontSize: "0.8125rem" }}
                        href={member.source.url}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        访问原站
                      </Button>
                    )}
                  </Stack>
                  {quotes.length > 0 && (
                    <Box component="details">
                      <Typography
                        component="summary"
                        variant="caption"
                        sx={{ cursor: "pointer", color: "text.secondary" }}
                      >
                        查看引文
                      </Typography>
                      {quotes.map((q) => (
                        <Box key={q.id} sx={{ mt: 1 }}>
                          <Typography
                            variant="body2"
                            sx={{
                              whiteSpace: "pre-wrap",
                              fontFamily: "var(--source-type)",
                              lineHeight: 1.85,
                            }}
                          >
                            {q.evidence.quote}
                          </Typography>
                          <Button
                            size="small"
                            sx={{ minWidth: 0, px: 0, minHeight: 26 }}
                            onClick={() => onOpen(member.source, q.evidence)}
                          >
                            定位原文 {q.id}
                          </Button>
                        </Box>
                      ))}
                    </Box>
                  )}
                </Stack>
              </Stack>
            </Box>
          );
        })}
      </Stack>
    </>
  );
}

function Reading({
  brief,
  sources,
  update,
  onOpen,
  wide,
  toggle,
  locate,
  search,
}: {
  wide: boolean;
  toggle: () => void;
  locate: (id: string) => void;
  search: (query: string) => void;
  brief: Brief;
  sources: BriefSource[];
  update: BriefWorkspace["update"];
  onOpen: Open;
}) {
  if (wide && brief.reading?.comparison)
    return <DecisionTable brief={brief} wide toggle={toggle} onQuote={locate} />;
  if (brief.reading) {
    const { answer, format, campus, files, processing } = brief.reading;
    const localExcerpts =
      (campus || files) && format === "digest" && processing !== "model-assisted";
    return (
      <Stack component="article" spacing={2.5}>
        <Box>
          <Typography component="h1" variant="h3" sx={{ lineHeight: 1.5, whiteSpace: "pre-wrap" }}>
            {brief.goal.trim().split("\n")[0] || brief.goal}
          </Typography>
          {brief.goal.includes("\n") && (
            <Box component="details" sx={{ mt: 0.5 }}>
              <Typography
                component="summary"
                variant="body2"
                color="primary.dark"
                sx={{ cursor: "pointer" }}
              >
                查看完整问题与背景
              </Typography>
              <Typography variant="body2" sx={{ whiteSpace: "pre-wrap", my: 1 }}>
                {brief.goal}
              </Typography>
            </Box>
          )}
          <Typography variant="body2" sx={{ mt: 0.75, color: "text.secondary" }}>
            {readingProcessingLabel(brief, sources.length)}
          </Typography>
        </Box>
        <Divider />
        {brief.investigation && (
          <Box component="details">
            <Typography component="summary" variant="body2" sx={{ color: "text.secondary" }}>
              查看检索与补查过程
            </Typography>
            {brief.investigation.startUrl && (
              <Typography variant="body2">指定起点　{brief.investigation.startUrl}</Typography>
            )}
            {brief.investigation.queries.map((q, i) => (
              <Typography key={i} variant="body2" sx={{ mt: 1 }}>
                第 {i + 1} 轮 ·{" "}
                {i === 2 && brief.investigation?.literature ? "Crossref 题录" : "Exa"}　{q}
              </Typography>
            ))}
            {brief.investigation.gaps.map((g, i) => (
              <Typography key={i} variant="body2">
                补查原因　{g}
              </Typography>
            ))}
          </Box>
        )}
        {brief.openQuestions.map((q) => (
          <Alert key={q} severity="warning">
            {q}
          </Alert>
        ))}
        {sources.some((s) => s.member.incomplete) && (
          <Alert severity="info">
            来源{" "}
            {sources
              .filter((s) => s.member.incomplete)
              .map((s) => s.number)
              .join("、")}{" "}
            {files ? "仅部分内容可读。" : "仅读取前 16,000 个字符。"}
          </Alert>
        )}
        {!answer.passages.length && <Typography>所选资料还不足以回答这个问题。</Typography>}
        {localExcerpts &&
          sources.map(({ member, number, name, quotes }, i) => {
            const origin = campus?.documents[i];
            const excerpt = (q: (typeof quotes)[number]) => (
              <Typography
                key={q.id}
                component="blockquote"
                className="excerpt"
                style={{ whiteSpace: "normal" }}
              >
                {q.evidence.quote} <Citations refs={["E" + q.id]} onQuote={locate} />
              </Typography>
            );
            return (
              <Stack
                key={number}
                spacing={1.25}
                sx={{ pt: 2, borderTop: 1, borderColor: "divider" }}
              >
                <Typography variant="h4" component="h2">
                  {name}
                </Typography>
                <Typography variant="caption" sx={{ color: "text.secondary" }}>
                  {origin
                    ? origin.publisher +
                      "　" +
                      (origin.publishedAt ? origin.publishedAt + " 发布" : "发布日期未知")
                    : "项目文件"}
                  　{member.source.acquiredAt.slice(0, 10)} 获取
                </Typography>
                {quotes[0] && excerpt(quotes[0])}
                {quotes.length > 1 && (
                  <Box component="details">
                    <Typography
                      component="summary"
                      variant="body2"
                      color="primary.dark"
                      sx={{ cursor: "pointer" }}
                    >
                      查看其余 {quotes.length - 1} 段摘录
                    </Typography>
                    {quotes.slice(1).map(excerpt)}
                  </Box>
                )}
                <Stack direction="row" spacing={1}>
                  <Button size="small" onClick={() => onOpen(member.source)}>
                    查看原文
                  </Button>
                  {!files && (
                    <Button
                      size="small"
                      component="a"
                      href={member.source.url}
                      target="_blank"
                      rel="noreferrer"
                    >
                      访问原站
                    </Button>
                  )}
                </Stack>
              </Stack>
            );
          })}
        {!localExcerpts &&
          answer.passages.map((p, i) => (
            <Stack direction="row" key={i} spacing={1} sx={{ alignItems: "flex-start" }}>
              {isChecklistStep(format, p.kind) && (
                <Checkbox
                  checked={brief.completed.includes(i)}
                  sx={{ p: 0.25 }}
                  slotProps={{ input: { "aria-label": "完成步骤 " + (i + 1) } }}
                  onChange={() =>
                    update({
                      completed: brief.completed.includes(i)
                        ? brief.completed.filter((x) => x !== i)
                        : [...brief.completed, i],
                    })
                  }
                />
              )}
              {format === "digest" && !brief.investigation && (
                <Typography color="primary.main" sx={{ minWidth: 20, fontWeight: 600 }}>
                  {i + 1}.
                </Typography>
              )}
              <Typography
                component="div"
                sx={{ whiteSpace: "pre-wrap", lineHeight: 1.85, fontSize: "1rem", minWidth: 0 }}
              >
                {p.kind === "recommendation" && (
                  <Typography component="span" color="primary" sx={{ fontWeight: 600 }}>
                    下一步　
                  </Typography>
                )}
                {p.kind === "conclusion" ? <strong>{p.text}</strong> : p.text}{" "}
                <Citations refs={p.references.map((id) => "E" + id)} onQuote={locate} />
              </Typography>
            </Stack>
          ))}
        {brief.reading.comparison && (
          <DecisionTable brief={brief} wide={false} toggle={toggle} onQuote={locate} />
        )}
        {answer.unanswered.length > 0 && (
          <Stack spacing={1.25} sx={{ pt: 2, borderTop: 1, borderColor: "divider" }}>
            <Typography variant="h4" component="h2">
              还需核实
            </Typography>
            {answer.unanswered.map((q, i) => (
              <Box key={i} sx={{ pt: i ? 1 : 0, borderTop: i ? 1 : 0, borderColor: "divider" }}>
                <Typography variant="body2">{q}</Typography>
                {!campus && !files && (
                  <Button size="small" sx={{ mt: 0.5, ml: -0.75 }} onClick={() => search(q)}>
                    继续查找
                  </Button>
                )}
              </Box>
            ))}
          </Stack>
        )}
        <Box sx={{ pt: 2, borderTop: 1, borderColor: "divider" }}>
          <TextField
            variant="outlined"
            size="small"
            fullWidth
            label="我的笔记"
            multiline
            minRows={2}
            value={brief.note}
            onChange={(e) => update({ note: e.target.value })}
            slotProps={{ htmlInput: { maxLength: 4000 } }}
            helperText={brief.note ? "仅保存在本机，下载时包含笔记。" : undefined}
          />
        </Box>
      </Stack>
    );
  }
  if (wide) return <DecisionTable brief={brief} wide toggle={toggle} onQuote={locate} />;
  const steps = nextSteps(brief);
  const partial = sources.some((s) => s.member.incomplete);
  const differences = brief.requirements.filter(
    (_, i) => new Set(brief.choices.map((c) => choiceStatus(c, i))).size > 1,
  );
  const subtitle =
    brief.choices.length === 1
      ? ""
      : differences.length
        ? differences.map((r) => "「" + r.description + "」").join("、") + "的匹配结果不同。"
        : "各项判断一致。";
  return (
    <Stack component="article" spacing={2.25}>
      <Box>
        {!brief.synthesis && (
          <Typography component="h1" variant="h3" sx={{ lineHeight: 1.45 }}>
            {brief.goal.trim().split("\n")[0] ||
              (brief.mode === "source" ? "资料比较" : "我的机会选择")}
          </Typography>
        )}
        {(brief.synthesis || brief.goal.includes("\n")) && (
          <Box component="details" sx={{ mt: 0.5 }}>
            <Typography
              component="summary"
              variant="body2"
              color="primary.dark"
              sx={{ cursor: "pointer" }}
            >
              查看比较背景
            </Typography>
            <Typography variant="body2" sx={{ whiteSpace: "pre-wrap", my: 1 }}>
              {brief.goal}
            </Typography>
          </Box>
        )}
        <Typography variant="body2" sx={{ color: "text.secondary", mt: 0.75 }}>
          {brief.createdAt.slice(0, 10)}　{brief.choices.length} 个候选　
          {brief.mode === "source" ? "资料比较" : "机会比较"}
        </Typography>
      </Box>
      {partial && <Alert severity="info">部分资料未读完或评估未完成。</Alert>}
      {!brief.synthesis && <AuthorControls brief={brief} update={update} />}
      <DecisionContent
        brief={brief}
        onQuote={locate}
        wide={wide}
        toggle={toggle}
        update={update}
        search={search}
      />
      <Divider />
      <Box component="details" open={!brief.synthesis}>
        <Typography component="summary" variant="h4">
          逐项评估依据
        </Typography>
        <Stack spacing={1.75} sx={{ mt: 1.5 }}>
          {!brief.synthesis && subtitle && <Typography variant="body1">{subtitle}</Typography>}
          {brief.requirements.map((r, i) => (
            <Box key={r.id} sx={{ pt: i ? 2 : 0, borderTop: i ? 1 : 0, borderColor: "divider" }}>
              <Typography variant="caption" color="text.secondary">
                {importanceLabels[r.importance]}
              </Typography>
              <Typography component="h2" variant="subtitle1">
                {r.description}
              </Typography>
              {brief.choices.map((choice, j) => {
                const status = choiceStatus(choice, i);
                return (
                  <Stack key={j} spacing={0.5} sx={{ mt: 1.5 }}>
                    <Stack
                      direction="row"
                      spacing={1}
                      sx={{ alignItems: "baseline", flexWrap: "wrap" }}
                    >
                      <Typography
                        variant="body2"
                        sx={{ color: statusColors[status], fontWeight: 600 }}
                      >
                        {statusLabels[status]}
                      </Typography>
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>
                        {choice.name}
                      </Typography>
                    </Stack>
                    {choice.members.map((m) => {
                      const source = sources.find((s) => s.member === m)!;
                      const f = m.findings[i];
                      return (
                        <Box
                          key={source.number}
                          sx={{ pl: 1.5, borderLeft: "2px solid", borderColor: "divider" }}
                        >
                          <Typography variant="body2">
                            {choice.members.length > 1 &&
                              "来源 " +
                                source.number +
                                " · " +
                                statusLabels[f?.status ?? "unknown"] +
                                "　"}
                            {f?.reason ?? "这份来源的评估尚未完成。"}
                          </Typography>
                          {f?.evidence.map((e) => (
                            <Button
                              size="small"
                              key={e.start + "-" + e.end}
                              onClick={() => onOpen(m.source, e)}
                            >
                              原文 {referenceId(source, e) ?? ""}
                            </Button>
                          ))}
                        </Box>
                      );
                    })}
                  </Stack>
                );
              })}
            </Box>
          ))}
        </Stack>
      </Box>
      <Divider />
      {!brief.synthesis && (
        <Box>
          <Typography component="h2" variant="subtitle1">
            核查清单
          </Typography>
          {steps.map((text, i) => (
            <Box key={i}>
              <FormControlLabel
                control={
                  <Checkbox
                    checked={brief.completed.includes(i)}
                    size="small"
                    onChange={() =>
                      update({
                        completed: brief.completed.includes(i)
                          ? brief.completed.filter((x) => x !== i)
                          : [...brief.completed, i],
                      })
                    }
                  />
                }
                label={<Typography variant="body2">{text}</Typography>}
              />
            </Box>
          ))}
        </Box>
      )}
      <TextField
        label="我的决定与下一步"
        multiline
        minRows={2}
        value={brief.note}
        onChange={(e) => update({ note: e.target.value })}
        slotProps={{ htmlInput: { maxLength: 4000 } }}
        helperText="笔记仅存本机，下载时一并导出。"
      />
    </Stack>
  );
}

export function BriefReader({
  brief,
  w,
  onOpen,
  onAdjust,
  onSearch,
  onMethod,
}: {
  onMethod?: () => void;
  onSearch: (query: string) => void;
  brief: Brief;
  w: BriefWorkspace;
  onOpen: Open;
  onAdjust: () => void;
}) {
  const [wide, setWide] = useState(false);
  const [pane, setPane] = useState<BriefPane>("brief");
  const sources = useMemo(() => briefSources(brief), [brief]);
  const { contexts, missing } = followUpSelection(brief, sources);
  const selected = contexts.map((c) => c.number);
  function toggleSource(n: number) {
    const next = sources.flatMap((s) =>
      s.context && (s.number === n) !== selected.includes(s.number) ? [s.context] : [],
    );
    w.selectScope(contextScope(next));
  }
  function locate(id: string) {
    for (const s of sources) {
      const quote = s.quotes.find((q) => q.id === id);
      if (quote) return onOpen(s.member.source, quote.evidence);
    }
  }
  const close = () => w.setOpen(false);
  const localOnly =
    !!brief.reading?.files ||
    (!!brief.reading?.campus && !(inTrial && brief.reading.processing === "model-assisted"));
  return (
    <Dialog fullScreen open onClose={close} aria-labelledby="brief-heading">
      <BriefLayout
        local={localOnly}
        reading={!!brief.reading}
        wide={wide}
        pane={pane}
        setPane={setPane}
        toolbar={
          <>
            <Stack direction="row" sx={{ alignItems: "center", gap: { xs: 0.25, sm: 1 } }}>
              <Tooltip title="返回任务">
                <IconButton aria-label="返回任务" onClick={close}>
                  <ArrowBackRounded fontSize="small" />
                </IconButton>
              </Tooltip>
              <Typography id="brief-heading" variant="subtitle1" component="h2" sx={{ flex: 1 }}>
                {briefType(brief)}
              </Typography>
              <Typography
                role="status"
                variant="caption"
                sx={{
                  color: w.dirty ? "text.secondary" : "success.main",
                  fontWeight: 500,
                  whiteSpace: "nowrap",
                }}
              >
                {w.dirty ? "未保存" : "已存本机"}
              </Typography>
              <Tooltip title={brief.reading ? "修改问题和来源" : "调整需求"}>
                <IconButton
                  aria-label={brief.reading ? "修改问题和来源" : "调整需求"}
                  onClick={() => {
                    close();
                    onAdjust();
                  }}
                >
                  <EditOutlined fontSize="small" />
                </IconButton>
              </Tooltip>
              <Tooltip title="下载 Markdown 文件">
                <IconButton
                  aria-label={brief.reading ? "下载成果" : "下载简报"}
                  onClick={() => downloadBrief(brief)}
                >
                  <DownloadRounded fontSize="small" />
                </IconButton>
              </Tooltip>
              <Button
                variant="contained"
                size="small"
                sx={{ minWidth: 64 }}
                aria-label={brief.reading ? "保存成果" : "保存简报"}
                onClick={w.save}
                disabled={!w.dirty}
              >
                {w.dirty ? "保存" : "已保存"}
              </Button>
            </Stack>
            {!localOnly && missing && (
              <Alert severity="warning">部分来源无法恢复，请重新勾选追问范围。</Alert>
            )}
            {w.error && <Alert severity="warning">{w.error}</Alert>}
          </>
        }
        panels={{
          sources: (
            <Sources
              local={localOnly}
              sources={sources}
              selected={selected}
              onOpen={onOpen}
              toggle={toggleSource}
            />
          ),
          brief: (
            <>
              <Reading
                brief={brief}
                sources={sources}
                update={w.update}
                onOpen={onOpen}
                wide={wide}
                toggle={() => {
                  setPane("brief");
                  setWide(!wide);
                }}
                locate={locate}
                search={(query) => {
                  close();
                  onSearch(query);
                }}
              />
              {onMethod && !wide && (
                <Button size="small" onClick={onMethod}>
                  保存为工作流
                </Button>
              )}
            </>
          ),
          questions: localOnly ? (
            <Box sx={{ pt: 2, pb: 4 }}>
              <Button
                variant="outlined"
                color="inherit"
                onClick={() => {
                  close();
                  onAdjust();
                }}
              >
                {brief.reading?.files ? "继续查找项目文件" : "调整问题或分析所选资料"}
              </Button>
            </Box>
          ) : (
            <BriefQuestions
              brief={brief}
              contexts={missing ? [] : contexts}
              onQuote={locate}
              onAppend={w.appendTurn}
            />
          ),
        }}
      />
    </Dialog>
  );
}

export function BriefLibrary({
  w,
  onRead,
  onCompare,
}: {
  w: BriefWorkspace;
  onRead: () => void;
  onCompare: () => void;
}) {
  const [menu, setMenu] = useState<{ anchor: HTMLElement; item: Brief }>();
  const close = () => setMenu(undefined);
  const saved = w.library?.filter((b) => !(w.dirty && b.id === w.active?.id));
  return (
    <Stack spacing={2}>
      {w.error && <Alert severity="warning">{w.error}</Alert>}
      {w.active && w.dirty && (
        <Box>
          <Typography className="property-label" component="h3">
            未保存
          </Typography>
          <ListItemButton className="context-link" onClick={() => w.show(w.active!)}>
            <span className="clamp-two">{w.active.goal || briefType(w.active)}</span>
          </ListItemButton>
        </Box>
      )}
      <Box>
        <Typography className="property-label" component="h2">
          本机成果{saved?.length ? "　" + saved.length : ""}
        </Typography>
        {!saved && <Alert severity="warning">暂时无法读取成果。请检查浏览器存储。</Alert>}
        {!saved?.length && saved && (
          <Typography variant="body2" sx={{ color: "text.secondary", py: 1 }}>
            还没有保存的成果。
          </Typography>
        )}
        {saved?.map((b) => {
          const title = b.goal || b.choices[0]!.name;
          return (
            <Stack key={b.id} className="document-row" direction="row">
              <ListItemButton
                onClick={() => w.show(b)}
                className="document-title document-title-row"
                aria-label={title}
                title={title}
              >
                <DescriptionOutlined className="file-mark" fontSize="small" />
                <Box
                  sx={{
                    minWidth: 0,
                    flex: 1,
                    display: "flex",
                    flexDirection: "column",
                    gap: "3px",
                  }}
                >
                  <span className="clamp-two">{title}</span>
                  <span className="row-hint">
                    {briefType(b)}　{b.createdAt.slice(0, 10)}
                  </span>
                </Box>
              </ListItemButton>
              <IconButton
                size="small"
                onClick={(e) => setMenu({ anchor: e.currentTarget, item: b })}
                aria-haspopup="menu"
                aria-label={"成果操作 " + title}
              >
                <MoreHorizRounded />
              </IconButton>
            </Stack>
          );
        })}
      </Box>
      {menu && (
        <Menu open anchorEl={menu.anchor} onClose={close}>
          <MenuItem
            onClick={() => {
              close();
              downloadBrief(menu.item);
            }}
          >
            下载 Markdown
          </MenuItem>
          <MenuItem
            sx={{ color: "error.main" }}
            onClick={() => {
              close();
              w.remove(menu.item);
            }}
          >
            删除成果
          </MenuItem>
        </Menu>
      )}
      <Divider />
      {w.canOpportunity && (
        <Button variant="contained" onClick={() => w.create("opportunity")}>
          从机会评估生成简报
        </Button>
      )}
      {w.canSource && (
        <Button variant="outlined" onClick={() => w.create("source")}>
          从资料对比生成简报
        </Button>
      )}
      <Button variant="outlined" color="inherit" size="small" onClick={onRead}>
        问资料或生成清单
      </Button>
      {!w.canOpportunity && !w.canSource && (
        <Button variant="outlined" color="inherit" size="small" onClick={onCompare}>
          比较资料或机会
        </Button>
      )}
    </Stack>
  );
}
