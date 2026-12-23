import { apiFetch } from "../../session";
import { useEffect, useRef, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Checkbox,
  FormControlLabel,
  IconButton,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import ArrowUpwardRounded from "@mui/icons-material/ArrowUpwardRounded";
import { Citations } from "../comparison/DecisionTable";
import {
  Answer,
  BriefQuestion,
  briefSize,
  contextScope,
  MAX_QUESTION_CHARS,
  scopedHistoryTurns,
  validAnswer,
  type Brief,
  type Context,
} from "../../domain/brief";

export function BriefQuestions({
  brief,
  contexts,
  fullScope,
  onAppend,
  onQuote,
}: {
  brief: Brief;
  contexts: Context[];
  fullScope: boolean;
  onAppend: (turn: Brief["turns"][number]) => void;
  onQuote: (id: string) => void;
}) {
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const active = useRef<AbortController | null>(null);
  const end = useRef<HTMLDivElement | null>(null);
  const asked = useRef(false);
  const tooLong = briefSize(contexts) > MAX_QUESTION_CHARS;
  const scopedTurns = scopedHistoryTurns(brief.turns, contexts);
  const [attach, setAttach] = useState(false);
  const canAttach =
    fullScope &&
    contexts.length > 0 &&
    !!brief.investigation &&
    !!brief.reading &&
    validAnswer(brief.reading.answer, contexts);
  useEffect(() => {
    if (!canAttach) setAttach(false);
  }, [canAttach]);
  const campus =
    brief.reading?.campus &&
    brief.reading.processing === "model-assisted" &&
    contexts.length === brief.choices.length &&
    validAnswer(brief.reading.answer, contexts);
  const initial =
    brief.reading && (campus || (canAttach && attach))
      ? [{ question: brief.goal.slice(0, 1200), answer: brief.reading.answer }]
      : [];
  const history = [...initial, ...scopedTurns.slice(initial.length ? -3 : -4)]
    .map((t) => ({
      question: t.question,
      answer: (
        t.answer.passages.map((p) => p.text).join("；") || t.answer.unanswered.join("；")
      ).slice(0, 1800),
    }))
    .filter((t) => t.answer);
  useEffect(() => () => active.current?.abort(), []);
  useEffect(() => {
    if (asked.current) end.current?.scrollIntoView({ block: "nearest" });
  }, [brief.turns.length, busy, error]);
  function cancel() {
    active.current?.abort();
    setBusy(false);
    setError("已停止等待回答，问题已保留。");
  }
  async function ask() {
    const request = BriefQuestion.safeParse({
      question,
      contexts,
      ...(history.length ? { history } : {}),
    });
    if (!request.success || tooLong || busy || brief.turns.length >= 30) return;
    asked.current = true;
    const controller = new AbortController();
    active.current = controller;
    setAttach(false);
    setBusy(true);
    setError("");
    try {
      const payload = brief.reading?.campus
        ? {
            briefId: brief.id,
            question: request.data.question,
            selected: contexts.map((c) => c.number),
            useModel: true,
            history: history
              .slice(-2)
              .map((t) => ({ question: t.question.slice(0, 480), answer: t.answer.slice(0, 720) })),
          }
        : request.data;
      const response = await apiFetch(
        brief.reading?.campus ? "/api/campus-question" : "/api/brief/ask",
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify(payload),
        },
      );
      if (!response.ok) {
        const problem = (await response.json().catch(() => ({}))) as {
          code?: string;
          error?: string;
        };
        throw new Error(
          response.status === 429
            ? problem.error || "请稍后重试。"
            : response.status === 422
              ? "所选引文已无法核对，请重新获取资料或取消勾选该来源。"
              : response.status === 503
                ? "模型暂不可用。仍可阅读简报、查看原文和下载。"
                : problem.code === "uncited"
                  ? "回答引用了未选资料，请缩小问题范围后重试。"
                  : problem.code === "invalid-answer"
                    ? "回答结构不完整，请重试本次提问。"
                    : problem.code === "timeout"
                      ? "等待回答超时，可以重试本次提问。"
                      : "没有收到可核对的回答。请稍后重试。",
        );
      }
      const answer = Answer.parse(await response.json());
      if (!validAnswer(answer, contexts)) throw new Error("回答引用了未选来源，请重试。");
      if (controller.signal.aborted) return;
      onAppend({ question: request.data.question, answer, sourceScope: contextScope(contexts) });
      setQuestion("");
    } catch (e) {
      if (!controller.signal.aborted)
        setError(e instanceof Error && e.name === "Error" ? e.message : "请求未完成，请稍后重试。");
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  const blocked = !contexts.length || tooLong || brief.turns.length >= 30;
  return (
    <>
      <Stack spacing={2.5} className="reader-turns">
        {brief.turns.map(({ question, answer }, i) => (
          <Stack key={i} spacing={1.5}>
            <Typography component="h3" variant="subtitle1">
              {question}
            </Typography>
            {answer.passages.map((p, j) => (
              <Typography component="div" key={j}>
                {p.text} <Citations refs={p.references.map((id) => "E" + id)} onQuote={onQuote} />
              </Typography>
            ))}
            {answer.unanswered.map((text, j) => (
              <Typography key={j} variant="body2" color="text.secondary">
                {text}
              </Typography>
            ))}
          </Stack>
        ))}
        {busy && (
          <Typography role="status" variant="body2">
            查询中…
          </Typography>
        )}
        {error && <Alert severity="warning">{error}</Alert>}
        <div ref={end} />
      </Stack>
      <Box className="follow-up">
        {blocked && (
          <Alert severity="info" sx={{ mb: 1 }}>
            {!contexts.length
              ? "请在来源中勾选有引文的资料。"
              : tooLong
                ? "引文较多，请减少勾选的来源。"
                : "已有 30 次追问，请下载后新建成果。"}
          </Alert>
        )}
        {canAttach && (
          <FormControlLabel
            sx={{ mx: 0, mb: 0.5 }}
            control={
              <Checkbox
                checked={attach}
                disabled={busy}
                onChange={(e) => setAttach(e.target.checked)}
              />
            }
            label={<Typography variant="body2">本次附上原问题、背景与答复摘录</Typography>}
          />
        )}
        {canAttach && attach && history[0] && (
          <Box component="details" sx={{ mb: 1 }}>
            <Typography
              component="summary"
              variant="caption"
              color="primary"
              sx={{ cursor: "pointer" }}
            >
              查看将附上的内容
            </Typography>
            <Box
              sx={{
                maxHeight: 140,
                overflowY: "auto",
                whiteSpace: "pre-wrap",
                overflowWrap: "anywhere",
              }}
            >
              <Typography variant="body2">{history[0].question}</Typography>
              <Typography variant="body2">{history[0].answer}</Typography>
            </Box>
          </Box>
        )}
        <Stack className="composer" direction="row" sx={{ alignItems: "center", gap: 1 }}>
          <TextField
            fullWidth
            variant="standard"
            multiline
            maxRows={4}
            placeholder="基于引文继续提问"
            value={question}
            disabled={busy}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void ask();
              }
            }}
            onChange={(e) => setQuestion(e.target.value)}
            slotProps={{
              input: { disableUnderline: true },
              htmlInput: { maxLength: 1200, "aria-label": "向所选资料提问" },
            }}
          />
          {busy ? (
            <Button sx={{ flexShrink: 0 }} onClick={cancel}>
              取消追问
            </Button>
          ) : (
            <Box className="composer-tools">
              <IconButton
                className="submit-question"
                aria-label="发送追问"
                onClick={ask}
                disabled={!question.trim() || blocked}
              >
                <ArrowUpwardRounded fontSize="small" />
              </IconButton>
            </Box>
          )}
        </Stack>
        <Typography
          variant="caption"
          component="p"
          sx={{ color: "text.secondary", mt: 1, textAlign: "center" }}
        >
          {brief.reading?.campus ? "向 Qoder 发送" : "发送"}本次问题
          {canAttach && attach ? "、原问题与答复摘录" : ""}
          {campus || scopedTurns.length ? "、同范围最近对话" : ""}和 {contexts.length}{" "}
          份资料的标题与引文。
        </Typography>
      </Box>
    </>
  );
}
