import { SOURCE_BATCH_LIMIT } from "../../domain/source-batch";
import { apiFetch } from "../../session";
import { useEffect, useRef, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  LinearProgress,
  Stack,
  TextField,
  Tooltip,
  Typography,
  useMediaQuery,
} from "@mui/material";
import RefreshRounded from "@mui/icons-material/RefreshRounded";
import { ReadingFormatPicker } from "../../components/ReadingFormatPicker";
import { Brief, briefSources, validAnswer } from "../../domain/brief";
import type { CandidateSource } from "../../domain/comparison";
import { ReadingRequest } from "../../domain/research";
import {
  SelectableDocumentList,
  SelectableDocumentRow,
} from "../../components/SelectableDocumentRow";

export type StudySelection = Pick<ReadingRequest, "format" | "question" | "versionIds">;

const actions = {
  answer: "生成答复",
  digest: "整理要点",
  checklist: "生成清单",
  comparison: "生成对照表",
};

export function StudyDialog({
  initial,
  savedCampus,
  onSaved,
  sources,
  refreshing,
  failed,
  onRefresh,
  onPreview,
  onClose,
  onReady,
  onSearch,
}: {
  initial: StudySelection;
  savedCampus: Brief[];
  onSaved: (brief: Brief) => void;
  sources: CandidateSource[];
  refreshing: boolean;
  failed: boolean;
  onRefresh: () => void;
  onPreview: (source: CandidateSource) => void;
  onClose: () => void;
  onReady: (brief: Brief) => void;
  onSearch: (query: string) => void;
}) {
  const [question, setQuestion] = useState(initial.question);
  const [format, setFormat] = useState(initial.format);
  const [ids, setIds] = useState(initial.versionIds);
  const [filter, setFilter] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const active = useRef<AbortController | null>(null);
  const mobile = useMediaQuery("(max-width:599px)");
  useEffect(() => () => active.current?.abort(), []);
  const selected = ids.filter((id) => sources.some((s) => s.versionId === id));
  const available = sources.filter((s) =>
    [s.title, new URL(s.url).hostname].some((t) =>
      t.toLowerCase().includes(filter.toLowerCase().trim()),
    ),
  );
  const excess = selected.length - SOURCE_BATCH_LIMIT;
  // Keep the original brief together while the user narrows it, without moving rows on each click.
  if (initial.versionIds.length > SOURCE_BATCH_LIMIT) {
    const original = new Set(initial.versionIds);
    available.sort((a, b) => Number(original.has(b.versionId)) - Number(original.has(a.versionId)));
  }
  const request = ReadingRequest.safeParse({ question, format, versionIds: selected });
  function cancel() {
    active.current?.abort();
    setBusy(false);
    setError("已停止等待。问题和勾选的资料仍保留。");
  }
  async function submit() {
    if (!request.success || busy || refreshing) return;
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    setError("");
    try {
      const response = await apiFetch("/api/brief/read", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(request.data),
        signal: controller.signal,
      });
      if (!response.ok) {
        const problem = (await response.json().catch(() => ({}))) as { code?: string };
        throw new Error(
          response.status === 503
            ? "模型暂不可用。仍可查看已保存的原文。"
            : response.status === 422
              ? "无法核对所选资料，请刷新列表后重新选择。"
              : problem.code === "uncited"
                ? "部分引文无法核对，请重试或减少所选资料。"
                : problem.code === "timeout"
                  ? "阅读超时，可以减少资料或重试。"
                  : "没有收到可核对的回答，请重试。",
        );
      }
      const brief = Brief.parse(await response.json());
      const scope = briefSources(brief);
      if (
        !brief.reading ||
        brief.goal !== request.data.question ||
        brief.reading.format !== format ||
        !scope.every((s) => selected.includes(s.member.source.versionId)) ||
        !validAnswer(
          brief.reading.answer,
          scope.flatMap((s) => (s.context ? [s.context] : [])),
        )
      )
        throw new Error("返回的资料与本次选择不符，未展示结果。");
      if (!controller.signal.aborted) onReady(brief);
    } catch (e) {
      if (!controller.signal.aborted)
        setError(e instanceof Error && e.name === "Error" ? e.message : "未能完成研读，请重试。");
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  return (
    <Dialog
      open
      fullWidth
      maxWidth="sm"
      fullScreen={mobile}
      onClose={busy ? cancel : onClose}
      aria-labelledby="study-title"
    >
      <DialogTitle id="study-title">问资料</DialogTitle>
      <DialogContent dividers sx={{ px: { xs: 2, sm: 3 } }}>
        <Stack spacing={1.75} sx={{ pt: 0.5 }}>
          {!!savedCampus.length && (
            <Box component="details" className="approach">
              <summary>已保存的校内成果（{savedCampus.length}）</summary>
              {savedCampus.map((b) => (
                <Button
                  key={b.id}
                  size="small"
                  disabled={busy}
                  onClick={() => onSaved(b)}
                  sx={{ display: "block", textAlign: "left", overflowWrap: "anywhere" }}
                >
                  {b.goal}
                </Button>
              ))}
            </Box>
          )}
          <TextField
            size="small"
            multiline
            autoFocus={!question}
            minRows={2}
            maxRows={4}
            value={question}
            label="问题"
            placeholder="想查什么，或希望怎样整理？"
            slotProps={{ htmlInput: { maxLength: 4000 } }}
            disabled={busy}
            error={question.trim().length > 4000}
            helperText={question.trim().length > 4000 ? "请将问题精简到 4,000 字以内。" : undefined}
            onChange={(e) => setQuestion(e.target.value)}
          />
          <ReadingFormatPicker value={format} disabled={busy} onChange={setFormat} />
          <Box>
            <Stack
              direction="row"
              sx={{ alignItems: "center", justifyContent: "space-between", mb: 0.5 }}
            >
              <Typography variant="subtitle2" component="h2">
                选择资料
              </Typography>
              <Stack direction="row" spacing={0.5} sx={{ alignItems: "center" }}>
                {selected.length > 0 && (
                  <Typography variant="caption" color="text.secondary">
                    已选 {selected.length}
                    {excess <= 0 && " / " + SOURCE_BATCH_LIMIT}
                  </Typography>
                )}
                <Tooltip title="刷新列表">
                  <span>
                    <IconButton
                      size="small"
                      aria-label="刷新列表"
                      disabled={busy || refreshing}
                      onClick={onRefresh}
                    >
                      <RefreshRounded fontSize="small" />
                    </IconButton>
                  </span>
                </Tooltip>
              </Stack>
            </Stack>
            {refreshing && <LinearProgress aria-label="正在读取资料库" />}
            {!refreshing && failed && (
              <Alert severity="warning">暂时无法读取资料库。请稍后刷新。</Alert>
            )}
            {!refreshing && !failed && ids.length !== selected.length && (
              <Alert severity="info">部分原始版本已不可用，请重新选择。</Alert>
            )}
            {!refreshing && excess > 0 && (
              <Alert severity="info" sx={{ mb: 1 }}>
                每次最多研读 {SOURCE_BATCH_LIMIT} 份。请取消勾选至少 {excess} 份。
              </Alert>
            )}
            {sources.length > 6 && (
              <TextField
                label="按标题或网站筛选"
                fullWidth
                size="small"
                disabled={busy}
                sx={{ mt: 1, mb: 1 }}
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              />
            )}
            {available.length > 0 && (
              <SelectableDocumentList maxHeight={mobile ? "none" : "min(43vh,420px)"}>
                {available.map((s) => {
                  const checked = selected.includes(s.versionId);
                  return (
                    <SelectableDocumentRow
                      key={s.versionId}
                      checked={checked}
                      disabled={busy || (!checked && selected.length >= SOURCE_BATCH_LIMIT)}
                      onToggle={() =>
                        setIds(
                          checked
                            ? selected.filter((id) => id !== s.versionId)
                            : [...selected, s.versionId],
                        )
                      }
                      title={s.title || new URL(s.url).hostname}
                      meta={new URL(s.url).hostname}
                      date={s.acquiredAt.slice(0, 10)}
                      onPreview={() => onPreview(s)}
                      previewDisabled={busy}
                    />
                  );
                })}
              </SelectableDocumentList>
            )}
            {filter && !available.length && (
              <Typography variant="body2" sx={{ py: 1 }}>
                未找到匹配的资料。换一个标题或网站试试。
              </Typography>
            )}
            {!refreshing && !failed && !sources.length && (
              <Typography variant="body2">
                {savedCampus.length ? "尚未保存网页资料。" : "暂无资料，可先搜索网页并获取全文。"}
              </Typography>
            )}
            {!refreshing && !selected.length && !sources.length && (
              <Button
                size="small"
                sx={{ mt: 1 }}
                disabled={busy || question.trim().length < 2}
                onClick={() => onSearch(question)}
              >
                搜索网页
              </Button>
            )}
          </Box>
          {selected.length > 0 && filter.trim() && (
            <Typography variant="body2">
              将使用{" "}
              {sources
                .filter((s) => selected.includes(s.versionId))
                .map((s) => s.title)
                .join("、")}
            </Typography>
          )}
        </Stack>
      </DialogContent>
      <Box sx={{ px: { xs: 2, sm: 3 }, pt: 1.5 }}>
        <Typography variant="caption" component="p" sx={{ color: "text.secondary" }}>
          问题、成果形式和所选公开资料会发给模型，每份最多 16,000 个字符。不含笔记。
        </Typography>
        {busy && (
          <>
            <LinearProgress sx={{ my: 1 }} />
            <Typography role="status" variant="body2">
              正在研读 {selected.length} 份资料并核对引文…
            </Typography>
          </>
        )}
        {error && (
          <Alert severity="warning" sx={{ mt: 1 }}>
            {error}
          </Alert>
        )}
      </Box>
      <DialogActions>
        {busy ? (
          <Button onClick={cancel}>取消研读</Button>
        ) : (
          <>
            <Button color="inherit" onClick={onClose}>
              返回
            </Button>
            <Button variant="contained" disabled={!request.success || refreshing} onClick={submit}>
              {actions[format]}
            </Button>
          </>
        )}
      </DialogActions>
    </Dialog>
  );
}
