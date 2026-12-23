import { useEffect, useRef, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  MenuItem,
  Stack,
  TextField,
  Typography,
  useMediaQuery,
} from "@mui/material";
import { Workflow, requestGuide, workflowExample, type Guide } from "../../domain/workflows";
import { localKey } from "../../domain/projects";
import { readingTitles, type Brief } from "../../domain/brief";

export type MethodStart = {
  brief?: Brief;
  method?: Guide["method"];
  active?: Workflow | undefined;
};
function draftFor(start: MethodStart) {
  const plan = start.brief?.investigation;
  return {
    name: "",
    steps: "",
    sources: "",
    rounds: plan?.queries.length ?? 2,
    format: start.brief?.reading?.format ?? "digest",
    ...start.method,
    id: crypto.randomUUID(),
  } as Workflow;
}

export function WorkflowDialog({
  project,
  start,
  close,
  use,
}: {
  project: string;
  start: MethodStart;
  close: () => void;
  use: (w: Workflow) => void;
}) {
  const key = localKey("campus-lumen.workflows.v1", project);
  const [items, setItems] = useState(() => {
    try {
      return Workflow.array().parse(JSON.parse(localStorage.getItem(key) ?? "[]"));
    } catch {
      return null;
    }
  });
  const [draft, setDraft] = useState<Workflow | undefined>(() =>
    start.brief || start.method ? draftFor(start) : start.active,
  );
  const [showSample, setShowSample] = useState(!!start.brief);
  const [sample, setSample] = useState(() => (start.brief ? workflowExample(start.brief) : ""));
  const lastQuestion = start.brief?.turns.at(-1)?.question;
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const ctl = useRef<AbortController | null>(null);
  useEffect(() => () => ctl.current?.abort(), []);
  const compact = useMediaQuery("(max-width:599px)");
  const existing = items?.some((w) => w.id === draft?.id);
  function update(next: Workflow[], msg: string) {
    if (!items) return;
    try {
      localStorage.setItem(key, JSON.stringify(next));
      setItems(next);
      setDraft(undefined);
      setSample("");
      setShowSample(false);
      setError("");
      setNotice(msg);
    } catch {
      setError("未保存，请检查浏览器存储空间。");
    }
  }
  async function extract() {
    if (!draft) return;
    const c = new AbortController();
    ctl.current = c;
    setBusy(true);
    setError("");
    try {
      const result = await requestGuide({ text: sample, turns: [], mode: "extract" }, c.signal);
      if (!c.signal.aborted) {
        setDraft({ ...draft, ...result.method });
        setSample("");
        setShowSample(false);
      }
    } catch {
      if (!c.signal.aborted) setError("未能提炼方法，仍可手动填写。");
    } finally {
      if (!c.signal.aborted) setBusy(false);
    }
  }
  const parsed = Workflow.safeParse(draft);
  return (
    <Dialog
      open
      fullWidth
      fullScreen={compact}
      maxWidth="sm"
      onClose={close}
      aria-labelledby="methods-heading"
    >
      <DialogTitle id="methods-heading">
        {!draft ? "研究工作流" : existing ? "编辑工作流" : "保存为工作流"}
      </DialogTitle>
      <DialogContent dividers>
        {!items && <Alert severity="warning">工作流暂不可读，已有记录未改动。</Alert>}
        {error && <Alert severity="warning">{error}</Alert>}
        {!draft ? (
          <Stack spacing={1.5} divider={<Divider />}>
            {notice && (
              <Typography role="status" variant="body2">
                {notice}
              </Typography>
            )}
            {items?.length === 0 && <Typography variant="body2">暂无工作流</Typography>}
            {items?.map((w) => (
              <Box key={w.id}>
                <Typography variant="subtitle1">{w.name}</Typography>
                <Typography variant="body2" sx={{ whiteSpace: "pre-wrap" }}>
                  {w.steps}
                </Typography>
                {w.sources && (
                  <Typography variant="body2" sx={{ color: "text.secondary" }}>
                    {w.sources}
                  </Typography>
                )}
                <Stack direction="row" sx={{ alignItems: "center", gap: 1, mt: 1 }}>
                  <Typography variant="caption" sx={{ flex: 1 }}>
                    {w.rounds} 轮 · {readingTitles[w.format]}
                  </Typography>
                  <Button
                    size="small"
                    color="inherit"
                    onClick={() => {
                      setDraft(w);
                      setNotice("");
                    }}
                  >
                    编辑
                  </Button>
                  <Button size="small" variant="outlined" onClick={() => use(w)}>
                    用于新对话
                  </Button>
                </Stack>
              </Box>
            ))}
          </Stack>
        ) : (
          <Stack spacing={2} sx={{ pt: 1 }}>
            {showSample && !existing && (
              <Box>
                <TextField
                  size="small"
                  fullWidth
                  label="用于提炼的示例（可删改）"
                  value={sample}
                  disabled={busy}
                  multiline
                  maxRows={7}
                  onChange={(e) => setSample(e.target.value)}
                  helperText="仅将框内的示例发给模型，请先核对内容。"
                />
                {lastQuestion && !sample.includes(lastQuestion) && (
                  <Button
                    size="small"
                    disabled={busy}
                    onClick={() =>
                      setSample((text) =>
                        [text, "补充问题：" + lastQuestion].filter(Boolean).join("\n"),
                      )
                    }
                  >
                    加入最近追问
                  </Button>
                )}
                {sample.length > 8000 && (
                  <Typography variant="caption" color="error">
                    请将示例缩短至 8,000 字以内。
                  </Typography>
                )}
                <Button
                  size="small"
                  disabled={busy || !sample.trim() || sample.length > 8000}
                  onClick={() => void extract()}
                >
                  {busy ? "正在提炼…" : "用模型提炼示例"}
                </Button>
              </Box>
            )}
            <TextField
              label="工作流名称"
              size="small"
              value={draft.name}
              disabled={busy}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              slotProps={{ htmlInput: { maxLength: 80 } }}
            />
            <TextField
              label="研究方法"
              size="small"
              placeholder="希望如何查找、核实和整理资料？"
              multiline
              minRows={3}
              value={draft.steps}
              disabled={busy}
              onChange={(e) => setDraft({ ...draft, steps: e.target.value })}
              slotProps={{ htmlInput: { maxLength: 1200 } }}
            />
            <TextField
              label="来源偏好（可选）"
              size="small"
              multiline
              value={draft.sources}
              disabled={busy}
              onChange={(e) => setDraft({ ...draft, sources: e.target.value })}
              slotProps={{ htmlInput: { maxLength: 400 } }}
            />
            <Stack direction="row" spacing={1}>
              <TextField
                fullWidth
                disabled={busy}
                select
                label="默认轮次"
                size="small"
                value={draft.rounds}
                onChange={(e) => setDraft({ ...draft, rounds: Number(e.target.value) })}
              >
                {[1, 2, 3].map((n) => (
                  <MenuItem key={n} value={n}>
                    {n} 轮
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                fullWidth
                disabled={busy}
                select
                label="成果形式"
                size="small"
                value={draft.format}
                onChange={(e) =>
                  setDraft({ ...draft, format: e.target.value as Workflow["format"] })
                }
              >
                {Object.entries(readingTitles).map(([v, label]) => (
                  <MenuItem key={v} value={v}>
                    {label}
                  </MenuItem>
                ))}
              </TextField>
            </Stack>
            {showSample && (
              <Typography variant="caption" sx={{ color: "text.secondary" }}>
                只保存方法和设置，不保存示例。
              </Typography>
            )}
          </Stack>
        )}
      </DialogContent>
      <DialogActions>
        {draft && existing && items && (
          <Button
            color="error"
            sx={{ mr: "auto" }}
            onClick={() => {
              if (window.confirm("删除此工作流？已有研究和成果会保留。"))
                update(
                  items.filter((v) => v.id !== draft.id),
                  "已删除工作流",
                );
            }}
          >
            删除
          </Button>
        )}
        <Button color="inherit" onClick={close}>
          关闭
        </Button>
        {items &&
          (draft ? (
            <Button
              variant="contained"
              disabled={!parsed.success || busy}
              onClick={() => {
                if (parsed.success)
                  update([parsed.data, ...items.filter((v) => v.id !== draft.id)], "已保存工作流");
              }}
            >
              保存工作流
            </Button>
          ) : (
            <Button variant="contained" onClick={() => setDraft(draftFor({}))}>
              新建工作流
            </Button>
          ))}
      </DialogActions>
    </Dialog>
  );
}
