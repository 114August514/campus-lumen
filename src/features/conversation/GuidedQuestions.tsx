import { useEffect, useRef, useState } from "react";
import {
  Alert,
  Box,
  Button,
  LinearProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  TextField,
  Typography,
  useMediaQuery,
} from "@mui/material";
import { type Guide, type GuideRequest, requestGuide } from "../../domain/workflows";

export function GuidedQuestions({
  context,
  close,
  apply,
  save,
  direct,
}: {
  context: string;
  direct: (text: string) => void;
  close: () => void;
  apply: (text: string) => void;
  save: (method: Guide["method"]) => void;
}) {
  const [topic, setTopic] = useState(context);
  const [turns, setTurns] = useState<GuideRequest["turns"]>([]);
  const [answers, setAnswers] = useState<string[]>([]);
  const [guide, setGuide] = useState<Guide>();
  const [review, setReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const ctrl = useRef<AbortController | null>(null);
  useEffect(() => () => ctrl.current?.abort(), []);
  const mobile = useMediaQuery("(max-width:599px)");
  function round(skip = false) {
    return (guide?.questions ?? []).map((q, i) => ({
      question: q.text,
      answer: skip ? "" : (answers[i]?.trim() ?? ""),
    }));
  }
  async function ask(skip = false) {
    const latest = [...turns, ...round(skip)];
    const ctl = new AbortController();
    ctrl.current = ctl;
    setBusy(true);
    setError("");
    try {
      const result = await requestGuide(
        { text: topic, turns: latest, mode: "clarify" },
        ctl.signal,
      );
      if (ctl.signal.aborted) return;
      setTurns(latest);
      setAnswers([]);
      setGuide(result);
      if (!result.questions.length || latest.length >= 14) {
        setTopic(result.summary);
        setReview(true);
      }
    } catch (e) {
      if (!ctl.signal.aborted) setError(e instanceof Error ? e.message : "未能提问，可直接继续。");
    } finally {
      if (!ctl.signal.aborted) setBusy(false);
    }
  }
  function summary() {
    const extra = round()
      .filter((t) => t.answer)
      .map((t) => t.question + "\n" + t.answer);
    return [guide?.summary ?? topic, ...extra].join("\n");
  }
  function finish() {
    ctrl.current?.abort();
    setBusy(false);
    setTopic(summary());
    setReview(true);
    setError("");
  }
  const pending =
    review && guide ? guide.questions.filter((_, i) => !answers[i]?.trim()).map((q) => q.text) : [];
  return (
    <Dialog
      open
      fullWidth
      maxWidth="sm"
      fullScreen={mobile}
      onClose={close}
      aria-labelledby="guide-heading"
    >
      <DialogTitle id="guide-heading">{review ? "核对本次需求" : "引导追问"}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2} sx={{ pt: 1 }}>
          {review || !guide ? (
            <TextField
              size="small"
              multiline
              minRows={3}
              maxRows={10}
              label={review ? "本次需求（可修改）" : "我想解决的问题"}
              value={topic}
              disabled={busy}
              onChange={(e) => setTopic(e.target.value)}
              slotProps={{ htmlInput: { maxLength: 8000 } }}
            />
          ) : (
            <Typography>{guide.summary}</Typography>
          )}
          {!review &&
            guide?.questions.map((q, i) => (
              <Box key={q.text}>
                <Typography component="label" htmlFor={"answer-" + i} variant="subtitle2">
                  {q.text}
                </Typography>
                {q.hint && (
                  <Typography variant="body2" sx={{ color: "text.secondary", my: 0.5 }}>
                    {q.hint}
                  </Typography>
                )}
                <TextField
                  id={"answer-" + i}
                  disabled={busy}
                  size="small"
                  multiline
                  fullWidth
                  placeholder="可留空"
                  value={answers[i] ?? ""}
                  slotProps={{ htmlInput: { maxLength: 1000 } }}
                  onChange={(e) =>
                    setAnswers((old) => {
                      const a = [...old];
                      a[i] = e.target.value;
                      return a;
                    })
                  }
                />
              </Box>
            ))}
          {review && guide && (
            <>
              {[
                ["待查事实", guide.facts],
                ["尚未确定", [...guide.unknowns, ...pending]],
              ].map(
                ([title, list]) =>
                  Array.isArray(list) &&
                  list.length > 0 && (
                    <Box key={String(title)}>
                      <Typography variant="subtitle2">{title}</Typography>
                      {list.map((t, i) => (
                        <Typography variant="body2" key={i}>
                          {t}
                        </Typography>
                      ))}
                    </Box>
                  ),
              )}
              <Button sx={{ alignSelf: "flex-start" }} onClick={() => save(guide.method)}>
                预览可复用的方法
              </Button>
            </>
          )}
          {error && <Alert severity="warning">{error}</Alert>}
          {busy && <LinearProgress aria-label="整理需求" />}
          {!review && (
            <Typography variant="caption" sx={{ color: "text.secondary" }}>
              问题和回答将发给模型。
            </Typography>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button color="inherit" onClick={close}>
          取消
        </Button>
        {!review && (
          <>
            <Button color="inherit" disabled={!topic.trim()} onClick={finish}>
              {busy ? "停止追问" : "结束追问"}
            </Button>
            {guide && (
              <Button disabled={busy} onClick={() => direct(summary())}>
                直接回答
              </Button>
            )}
            {guide && (
              <Button disabled={busy} onClick={() => void ask(true)}>
                跳过本轮
              </Button>
            )}
            <Button
              variant="contained"
              disabled={busy || !topic.trim() || topic.length > 8000}
              onClick={() => void ask()}
            >
              {guide ? "继续追问" : "开始追问"}
            </Button>
          </>
        )}
        {review && (
          <Button
            variant="contained"
            disabled={!topic.trim() || topic.length > 8000}
            onClick={() => apply(topic.trim())}
          >
            填入对话框
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
