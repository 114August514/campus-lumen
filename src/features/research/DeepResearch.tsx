import { instructions, type Workflow } from "../../domain/workflows";
import { readingTitles } from "../../domain/brief";
import { apiFetch, inTrial, metered } from "../../session";
import { catalogSource, researchCatalog } from "../../search/research-catalog";
import { useEffect, useRef, useState } from "react";
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  LinearProgress,
  MenuItem,
  Stack,
  TextField,
  Typography,
  useMediaQuery,
} from "@mui/material";
import {
  Investigation,
  ResearchUpdate,
  AuthorizedInvestigation,
  Plan,
} from "../../domain/investigation";
import { briefSources, type Brief } from "../../domain/brief";
import type { RequirementWorkspace } from "../conversation/useRequirementWorkspace";
import type { CandidateSource } from "../../domain/comparison";

export async function runInvestigation(
  input: Investigation,
  signal: AbortSignal,
  onUpdate: (v: ResearchUpdate) => void,
) {
  const response = await apiFetch("/api/research/run", {
    method: "POST",
    signal,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(AuthorizedInvestigation.parse({ ...input, approved: true })),
  });
  if (response.status === 429)
    throw new Error((await response.json()).error || "额度不足或有任务正在运行。");
  if (!response.ok || !response.body)
    throw new Error(
      response.status === 503 ? "需要配置网页搜索和模型服务。" : "请核对问题和检索范围。",
    );
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let pending = "";
  let done = false;
  function receive(line: string) {
    if (!line.trim() || signal.aborted) return;
    const update = ResearchUpdate.parse(JSON.parse(line));
    if (update.kind === "error") throw new Error(update.message);
    if (update.kind === "result") done = true;
    onUpdate(update);
  }
  for (;;) {
    const next = await reader.read();
    if (next.done) break;
    const lines = (pending + next.value).split("\n");
    pending = lines.pop() ?? "";
    lines.forEach(receive);
  }
  receive(pending);
  if (!done && !signal.aborted) throw new Error("连接已中断，已完成的轮次仍可使用。");
}

export function DeepResearch({
  suggestedAction,
  links,
  onAccess,
  requirements: w,
  initial,
  save,
  onReady,
  onPreview,
  onBusy,
  profile,
  workflow,
}: {
  suggestedAction: "campus" | "web" | "answer" | undefined;
  links: boolean;
  onAccess: (url: string) => void;
  workflow?: Workflow | undefined;
  requirements: RequirementWorkspace;
  initial?: Investigation | undefined;
  profile: string;
  save: (state: Investigation | undefined) => void;
  onReady: (b: Brief) => void;
  onPreview: (s: CandidateSource) => void;
  onBusy: (b: boolean) => void;
}) {
  const [skipped, setSkipped] = useState<string[]>([]);
  const [state, setState] = useState(initial);
  const [draft, setDraft] = useState<Investigation>();
  const [running, setRunning] = useState(false);
  const [status, setStatus] = useState(initial ? "已暂停" : "");
  const [completed, setCompleted] = useState(false);
  const [error, setError] = useState("");
  const compact = useMediaQuery("(max-width:599px)");
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  const suggested = w.proposal?.plan;
  function review() {
    const rounds = workflow?.rounds ?? (suggested?.extraQuery ? 3 : 2);
    setDraft(
      state ?? {
        plan: {
          goal: [
            w.context,
            workflow && "研究方法：" + instructions(workflow),
            profile,
            ...w.confirmed.filter((r) => r.importance !== "unresolved").map((r) => r.description),
          ]
            .filter(Boolean)
            .join("\n"),
          queries: [
            suggested?.publicQuery ?? "",
            suggested?.verifyQuery ?? "",
            suggested?.extraQuery ?? "",
          ].slice(0, rounds),
          format: workflow?.format ?? suggested?.format ?? "digest",
          startUrl: catalogSource(suggested?.startUrl)?.url,
          literature: rounds === 3 && !!suggested?.literature,
          pages: 2,
        },
        completed: [],
        amendment: "",
      },
    );
  }
  function pause() {
    active.current?.abort();
    setRunning(false);
    onBusy(false);
    setStatus("已暂停");
  }
  async function start(input: Investigation) {
    if (running) return;
    const controller = new AbortController();
    active.current = controller;
    setRunning(true);
    onBusy(true);
    setError("");
    setDraft(undefined);
    setCompleted(false);
    let latest = input;
    setState(latest);
    save(latest);
    setStatus("准备检索");
    try {
      await runInvestigation(input, controller.signal, (event) => {
        if (event.kind === "progress") setStatus(event.label);
        if (event.kind === "pass") {
          latest = { ...latest, completed: [...latest.completed, event.pass] };
          setState(latest);
          save(latest);
          setStatus("核对资料");
        }
        if (event.kind === "result") {
          const allowed = new Set(latest.completed.flatMap((r) => r.pages.map((p) => p.versionId)));
          if (
            !event.result.investigation ||
            !briefSources(event.result).every((s) => allowed.has(s.member.source.versionId))
          )
            throw new Error("成果引用不属于本次研究。");
          setCompleted(true);
          setStatus("研究完成");
          save(undefined);
          onReady(event.result);
        }
      });
    } catch (e) {
      if (!controller.signal.aborted) {
        setStatus("研究暂停");
        setError(
          e instanceof Error && e.name === "Error"
            ? e.message
            : "未收到可核验的结果，可确认后继续。",
        );
      }
    } finally {
      if (!controller.signal.aborted) {
        setRunning(false);
        onBusy(false);
      }
    }
  }
  const invalidUrl = draft && !Plan.shape.startUrl.safeParse(draft.plan.startUrl).success;
  const valid =
    draft &&
    Investigation.safeParse(draft).success &&
    draft.plan.goal.trim().length + draft.amendment.trim().length <= 3999;
  const complete = draft?.completed.length ?? 0;
  const remaining = (draft?.plan.queries.length ?? 0) - complete;
  const papers = draft?.plan.literature && remaining > 0 ? 1 : 0;
  function setRounds(count: number) {
    if (!draft) return;
    const queries = draft.plan.queries.slice(0, count);
    if (queries.length < 2 && count >= 2) queries.push(suggested?.verifyQuery ?? "");
    if (queries.length < 3 && count === 3) queries.push(suggested?.extraQuery ?? "");
    setDraft({
      ...draft,
      plan: { ...draft.plan, queries, literature: count === 3 && !!suggested?.literature },
    });
  }
  const previous = state?.completed ?? [];
  return (
    <>
      <Stack
        spacing={1.5}
        className="investigation"
        sx={{ minWidth: 0, flexBasis: state ? "100%" : "auto" }}
      >
        {!state ? (
          <Button
            size="small"
            variant={
              suggestedAction === "campus" || suggestedAction === "answer" ? "text" : "contained"
            }
            disabled={w.loading || !w.text.trim()}
            onClick={review}
            sx={{ alignSelf: "flex-start" }}
          >
            {suggestedAction === "web" ? "确认调研方案" : "深度研究"}
          </Button>
        ) : (
          <>
            <Stack
              direction="row"
              useFlexGap
              sx={{ flexWrap: "wrap", alignItems: "center", gap: 1 }}
            >
              <Typography variant="subtitle1" component="h2" role="status" sx={{ flex: 1 }}>
                {status}
              </Typography>
              {running && (
                <Button variant="outlined" onClick={pause}>
                  暂停并补充要求
                </Button>
              )}
            </Stack>
            {running && <LinearProgress aria-label="深度研究进度" />}
            {running && previous.some((r) => r.pages.length > 0) && (
              <Typography variant="body2" role="status">
                已读 {previous.reduce((n, r) => n + r.pages.length, 0)} 份资料
              </Typography>
            )}
            {previous.map((r, i) => (
              <Box key={i}>
                <Typography variant="subtitle2">
                  第 {i + 1} 轮 · {r.provider === "crossref" ? "Crossref" : "Exa"}　{r.query}
                </Typography>
                {r.gap && (
                  <Typography variant="body2" sx={{ color: "text.secondary" }}>
                    补查原因　{r.gap}
                  </Typography>
                )}
                {r.focus !== r.query && <Typography variant="body2">{r.focus}</Typography>}
                {r.pages.map((p) => (
                  <Button
                    key={p.versionId}
                    size="small"
                    onClick={() => onPreview(p)}
                    sx={{
                      display: "block",
                      maxWidth: "100%",
                      textAlign: "left",
                      overflowWrap: "anywhere",
                    }}
                  >
                    {p.title}
                  </Button>
                ))}
                {r.waiting
                  ?.filter((url) => !skipped.includes(url))
                  .map((url) => (
                    <Box key={url}>
                      <Typography variant="body2">
                        {new URL(url).hostname} 需要账号，未纳入公开资料。
                      </Typography>
                      <Button
                        size="small"
                        onClick={() => {
                          setSkipped((prev) => [...prev, url]);
                          onAccess(url);
                        }}
                      >
                        查看访问方式
                      </Button>
                      <Button size="small" onClick={() => setSkipped((prev) => [...prev, url])}>
                        跳过此来源
                      </Button>
                    </Box>
                  ))}
                {!r.pages.length && <Typography variant="body2">本轮没有取得新资料。</Typography>}
                {r.skipped > 0 && (
                  <Typography variant="caption">{r.skipped} 条结果未纳入。</Typography>
                )}
              </Box>
            ))}
            {error && <Alert severity="warning">{error}</Alert>}
            <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap" }}>
              {!running && (
                <>
                  {!completed && (
                    <Button variant="contained" onClick={review}>
                      调整并继续
                    </Button>
                  )}
                  <Button
                    color="inherit"
                    onClick={() => {
                      setState(undefined);
                      save(undefined);
                      setError("");
                      setSkipped([]);
                    }}
                  >
                    {completed ? "收起过程" : "结束本次研究"}
                  </Button>
                </>
              )}
            </Stack>
          </>
        )}
      </Stack>
      {draft && (
        <Dialog
          open
          fullScreen={compact}
          fullWidth
          maxWidth="sm"
          onClose={() => setDraft(undefined)}
          aria-labelledby="deep-heading"
        >
          <DialogTitle id="deep-heading">{state ? "继续深度研究" : "确认调研方案"}</DialogTitle>
          <DialogContent dividers>
            <Stack spacing={2} sx={{ pt: 1 }}>
              <TextField
                label="研究目标与背景（发给模型）"
                size="small"
                value={draft.plan.goal}
                multiline
                maxRows={5}
                onChange={(e) =>
                  setDraft({ ...draft, plan: { ...draft.plan, goal: e.target.value } })
                }
              />
              {state && (
                <TextField
                  label="补充要求（发给模型）"
                  multiline
                  maxRows={4}
                  size="small"
                  value={draft.amendment}
                  slotProps={{ htmlInput: { maxLength: 1000 } }}
                  onChange={(e) => setDraft({ ...draft, amendment: e.target.value })}
                />
              )}
              <Autocomplete
                freeSolo={links}
                options={researchCatalog}
                size="small"
                disabled={complete > 0}
                value={catalogSource(draft.plan.startUrl) ?? draft.plan.startUrl ?? null}
                getOptionLabel={(item) => (typeof item === "string" ? item : item.name)}
                getOptionKey={(item) => (typeof item === "string" ? item : item.url)}
                onInputChange={(_, value, reason) => {
                  if (links && reason === "input" && (!value || value.startsWith("https://")))
                    setDraft({
                      ...draft,
                      plan: { ...draft.plan, startUrl: value || undefined, pages: 2 },
                    });
                }}
                clearText="清除起点"
                openText="选择起点"
                closeText="关闭列表"
                noOptionsText="未找到入口，可直接搜索网页"
                onChange={(_, entry) =>
                  setDraft({
                    ...draft,
                    plan: {
                      ...draft.plan,
                      startUrl: typeof entry === "string" ? entry : entry?.url,
                      pages: entry ? 2 : draft.plan.pages,
                    },
                  })
                }
                renderInput={(params) => (
                  <TextField
                    {...params}
                    label="首轮优先阅读（可选）"
                    placeholder={
                      links ? "粘贴公开 HTTPS 网址，或选择站点" : "按学校、平台或机构名称查找"
                    }
                    error={!!invalidUrl}
                    helperText={
                      invalidUrl
                        ? "请使用公开 HTTPS 网页。账号平台请在「查找来源」单独授权。"
                        : draft.plan.startUrl
                          ? "占首轮 1 份 · " + draft.plan.startUrl
                          : undefined
                    }
                  />
                )}
              />
              <Box component="details" className="research-options">
                <summary>
                  研究设置
                  <span>
                    {draft.plan.queries.length} 轮 · 每轮 {draft.plan.pages} 份 ·{" "}
                    {readingTitles[draft.plan.format ?? "digest"]}
                  </span>
                </summary>
                <Stack spacing={2} sx={{ pt: 1 }}>
                  <Stack direction="row" spacing={1.5}>
                    <TextField
                      fullWidth
                      select
                      label="检索轮次"
                      size="small"
                      value={draft.plan.queries.length}
                      disabled={complete === 3}
                      onChange={(e) => setRounds(Number(e.target.value))}
                    >
                      {[1, 2, 3].map((n) => (
                        <MenuItem key={n} value={n} disabled={n < complete}>
                          {n} 轮
                        </MenuItem>
                      ))}
                    </TextField>
                    <TextField
                      fullWidth
                      select
                      size="small"
                      label="每轮最多读取"
                      value={draft.plan.pages}
                      disabled={complete > 0 || !!draft.plan.startUrl}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          plan: { ...draft.plan, pages: Number(e.target.value) === 1 ? 1 : 2 },
                        })
                      }
                    >
                      <MenuItem value={1}>1 份</MenuItem>
                      <MenuItem value={2}>2 份</MenuItem>
                    </TextField>
                  </Stack>
                  <TextField
                    select
                    size="small"
                    label="成果形式"
                    value={draft.plan.format ?? "digest"}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        plan: {
                          ...draft.plan,
                          format: e.target.value as keyof typeof readingTitles,
                        },
                      })
                    }
                  >
                    {Object.entries(readingTitles).map(([v, label]) => (
                      <MenuItem key={v} value={v}>
                        {label}
                      </MenuItem>
                    ))}
                  </TextField>
                  {draft.plan.queries.length === 3 && (
                    <TextField
                      select
                      size="small"
                      label="第三轮来源"
                      disabled={complete === 3}
                      value={draft.plan.literature ? "crossref" : "exa"}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          plan: { ...draft.plan, literature: e.target.value === "crossref" },
                        })
                      }
                    >
                      <MenuItem value="exa">继续搜索网页</MenuItem>
                      <MenuItem value="crossref">Crossref 论文题录</MenuItem>
                    </TextField>
                  )}
                </Stack>
              </Box>
              <Typography variant="body2">
                {links && !inTrial ? "网页检索词将发给 Exa" : "网页检索词和网址将发给 Exa"}
              </Typography>
              {draft.plan.queries.map((q, i) => (
                <TextField
                  key={i}
                  size="small"
                  multiline
                  value={q}
                  disabled={i < draft.completed.length}
                  label={
                    (i === 0
                      ? "首轮检索"
                      : i === 1
                        ? "交叉核查"
                        : draft.plan.literature
                          ? "论文检索词（发给 Crossref）"
                          : "补充检索") + (i < draft.completed.length ? "（已完成）" : "")
                  }
                  slotProps={{ htmlInput: { maxLength: 300 } }}
                  onChange={(e) => {
                    const updated = structuredClone(draft);
                    updated.plan.queries[i] = e.target.value;
                    setDraft(updated);
                  }}
                />
              ))}
              {draft.plan.literature && (
                <Typography variant="caption" sx={{ color: "text.secondary" }}>
                  Crossref 仅提供论文题录，不含全文。
                </Typography>
              )}
              <Stack spacing={0.75}>
                <Typography variant="caption" sx={{ color: "text.secondary" }}>
                  公开资料会保存到资料库，每份最多发送 16,000 个字符给模型。
                </Typography>
                {state && (
                  <Typography variant="caption" sx={{ color: "text.secondary" }}>
                    已发请求无法撤回，继续时可能重试。
                  </Typography>
                )}
              </Stack>
              {!valid && !invalidUrl && (
                <Alert severity="info">
                  请填写每轮检索词（每条 2 至 300 字），目标与补充合计不超过 3,999 字。
                </Alert>
              )}
            </Stack>
          </DialogContent>
          <DialogActions sx={{ alignItems: "center" }}>
            <Typography
              variant="body2"
              sx={{
                flex: { xs: "1 1 100%", sm: "1 1 260px" },
                color: "text.secondary",
                textWrap: "balance",
                fontSize: 13,
              }}
              aria-live="polite"
            >
              {metered ? "扣 " + Math.max(1, remaining) + " 次 · " : ""}最多检索 {remaining} 次，读{" "}
              {(remaining - papers) * draft.plan.pages} 个网页
              {papers ? "和 " + draft.plan.pages + " 条题录" : ""}
            </Typography>
            <Button color="inherit" onClick={() => setDraft(undefined)}>
              返回
            </Button>
            <Button variant="contained" disabled={!valid} onClick={() => void start(draft)}>
              {state ? "确认并继续" : "确认并开始研究"}
            </Button>
          </DialogActions>
        </Dialog>
      )}
    </>
  );
}
