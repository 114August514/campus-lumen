import { apiFetch } from "../../session";
import { useEffect, useRef, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Checkbox,
  LinearProgress,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import SearchRounded from "@mui/icons-material/SearchRounded";
import {
  briefSize,
  importanceLabels,
  MAX_QUESTION_CHARS,
  Synthesis,
  synthesisInputs,
  validSynthesis,
  type Brief,
} from "../../domain/brief";
import { Citations, DecisionTable } from "../comparison/DecisionTable";
import type { BriefWorkspace } from "./useBrief";

export function AuthorControls({
  brief,
  update,
}: {
  brief: Brief;
  update: BriefWorkspace["update"];
}) {
  const [text, setText] = useState(brief.goal);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  const request = synthesisInputs(brief, text);
  const disabled = !request.success || briefSize(request.data.contexts) > MAX_QUESTION_CHARS;
  async function generate() {
    if (!request.success || disabled || busy) return;
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    setError("");
    try {
      const response = await apiFetch("/api/brief/synthesize", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(request.data),
        signal: controller.signal,
      });
      if (!response.ok) {
        const problem = (await response.json().catch(() => ({}))) as { code?: string };
        throw new Error(
          response.status === 503
            ? "综合分析服务未配置。"
            : response.status === 422
              ? "请先重新核对所选证据。"
              : problem.code === "timeout"
                ? "本次综合分析超时。"
                : problem.code === "uncited"
                  ? "引文与候选不符。"
                  : "暂时无法生成有依据的简报。",
        );
      }
      const parsed = Synthesis.safeParse(await response.json());
      if (!parsed.success || !validSynthesis(parsed.data, request.data))
        throw new Error("简报引用无法核对。");
      if (!controller.signal.aborted)
        update({ goal: request.data.background, synthesis: parsed.data, completed: [] });
    } catch (e) {
      if (!controller.signal.aborted)
        setError(
          (e instanceof Error && e.name === "Error" ? e.message : "综合分析未完成。") +
            " 可重试或查看逐项比较。",
        );
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  return (
    <Stack spacing={1.5} sx={{ py: 2, borderBlock: "1px solid", borderColor: "divider" }}>
      <Typography variant="h4" component="h2">
        综合分析
      </Typography>
      <Typography variant="body2">发给模型的内容包括背景、已确认条件和引文。</Typography>
      <TextField
        multiline
        minRows={2}
        maxRows={5}
        label="授权使用的背景与比较重点"
        value={text}
        onChange={(e) => setText(e.target.value)}
        disabled={busy}
        slotProps={{ htmlInput: { maxLength: 8000 } }}
        sx={{ bgcolor: "background.paper", borderRadius: 1 }}
      />
      <Box component="details">
        <Typography component="summary" variant="body2" sx={{ cursor: "pointer" }}>
          查看 {brief.choices.length} 个候选和{" "}
          {request.success ? request.data.requirements.length : 0} 项确认条件
        </Typography>
        {brief.choices.map((c, i) => (
          <Typography variant="body2" key={i}>
            {i + 1}. {c.name}
          </Typography>
        ))}
        {brief.requirements
          .filter((r) => r.importance !== "unresolved")
          .map((r) => (
            <Typography key={r.id} variant="body2">
              {importanceLabels[r.importance]} · {r.description}
            </Typography>
          ))}
      </Box>
      {disabled && (
        <Alert severity="info">
          有候选缺少有效证据或超出本次范围。可先阅读下方比较，或返回选择更少的候选。
        </Alert>
      )}
      {error && <Alert severity="warning">{error}</Alert>}
      {busy ? (
        <>
          <LinearProgress />
          <Typography role="status" variant="body2">
            分析中…
          </Typography>
          <Button
            onClick={() => {
              active.current?.abort();
              setBusy(false);
            }}
          >
            取消综合分析
          </Button>
        </>
      ) : (
        <Button
          variant="contained"
          sx={{ alignSelf: "flex-start" }}
          disabled={disabled}
          onClick={generate}
        >
          {error ? "重试综合分析" : "确认并生成综合分析"}
        </Button>
      )}
    </Stack>
  );
}

export function DecisionContent({
  brief,
  onQuote,
  wide,
  toggle,
  update,
  search,
}: {
  brief: Brief;
  onQuote: (id: string) => void;
  wide: boolean;
  toggle?: () => void;
  update?: BriefWorkspace["update"];
  search?: (query: string) => void;
}) {
  const report = brief.synthesis;
  return (
    <>
      {report && (
        <Box>
          <Typography variant="h4" component="h1" sx={{ mb: 1 }}>
            决策摘要
          </Typography>
          <Typography component="div" variant="body1" sx={{ lineHeight: 1.8 }}>
            {report.summary.text} <Citations refs={report.summary.refs} onQuote={onQuote} />
          </Typography>
        </Box>
      )}
      <DecisionTable brief={brief} wide={wide} {...(toggle ? { toggle } : {})} onQuote={onQuote} />
      {report && (
        <>
          <Box sx={{ pt: 2, borderTop: 1, borderColor: "divider" }}>
            <Typography variant="h4" component="h2" sx={{ mb: 1 }}>
              优先行动
            </Typography>
            {report.actions.map((a, i) => (
              <Stack
                key={i}
                direction="row"
                spacing={0.5}
                sx={{
                  py: 1,
                  borderTop: i ? 1 : 0,
                  borderColor: "divider",
                  alignItems: "flex-start",
                }}
              >
                {update && (
                  <Checkbox
                    size="small"
                    sx={{ p: 0.5 }}
                    checked={brief.completed.includes(i)}
                    slotProps={{ input: { "aria-label": "完成行动 " + (i + 1) } }}
                    onChange={() =>
                      update({
                        completed: brief.completed.includes(i)
                          ? brief.completed.filter((n) => n !== i)
                          : [...brief.completed, i],
                      })
                    }
                  />
                )}
                <Typography variant="body1" component="div">
                  {i + 1}. {a.text} <Citations refs={a.refs} onQuote={onQuote} />
                </Typography>
              </Stack>
            ))}
          </Box>
          {report.searches.length > 0 && (
            <Stack spacing={1.25} sx={{ pt: 2, borderTop: 1, borderColor: "divider" }}>
              <Typography variant="h4" component="h2">
                还需要查什么
              </Typography>
              {report.searches.map((s, i) => (
                <Box key={i} sx={{ pt: i ? 1 : 0, borderTop: i ? 1 : 0, borderColor: "divider" }}>
                  <Typography variant="body2" sx={{ fontWeight: 500 }}>
                    {s.question}
                  </Typography>
                  {search ? (
                    <Button
                      size="small"
                      startIcon={<SearchRounded />}
                      onClick={() => search(s.query)}
                      sx={{ mt: 0.5, ml: -0.75, textAlign: "left", overflowWrap: "anywhere" }}
                    >
                      补查 · {s.query}
                    </Button>
                  ) : (
                    <Typography variant="body2" color="text.secondary">
                      建议检索 · {s.query}
                    </Typography>
                  )}
                </Box>
              ))}
            </Stack>
          )}
        </>
      )}
    </>
  );
}
