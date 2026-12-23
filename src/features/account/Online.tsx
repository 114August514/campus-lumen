import { apiFetch, metered } from "../../session";
import { useRef, useState, useEffect } from "react";
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Typography,
  Stack,
  LinearProgress,
  Link,
} from "@mui/material";
type Result = {
  answer?: string;
  remaining: number | null;
  items: { url: string; title: string; excerpt: string }[];
};
export function Online({
  initial,
  answer,
  close,
}: {
  initial: string;
  answer: boolean;
  close: () => void;
}) {
  const [text, set] = useState(initial),
    [result, show] = useState<Result>(),
    [error, warn] = useState(""),
    [loading, busy] = useState(false);
  const ref = useRef<AbortController | null>(null);
  useEffect(() => () => ref.current?.abort(), []);
  async function submit() {
    if (loading || text.trim().length < 2) return;
    const controller = new AbortController();
    ref.current = controller;
    busy(true);
    warn("");
    show(undefined);
    try {
      const res = await apiFetch("/api/web", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({ query: text.trim(), mode: answer ? "answer" : "search" }),
      });
      const body = await res.json();
      if (!res.ok) {
        warn(body.error || "请求未完成，请稍后重试。");
        return;
      }
      show(body);
    } catch {
      if (!controller.signal.aborted) warn("连接中断，请稍后重试。");
    } finally {
      busy(false);
    }
  }
  return (
    <Dialog open fullWidth maxWidth="sm" onClose={close} aria-labelledby="lookup-title">
      <DialogTitle id="lookup-title">{answer ? "联网问答" : "搜索网页"}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <TextField
            label={answer ? "你的问题" : "检索词"}
            autoFocus
            multiline
            minRows={2}
            maxRows={5}
            value={text}
            disabled={loading}
            onChange={(e) => {
              set(e.target.value);
              show(undefined);
            }}
            slotProps={{ htmlInput: { maxLength: 700 } }}
          />
          <Typography variant="body2" color="text.secondary">
            仅发送框内文字给 Exa{metered ? "，扣 1 次额度" : ""}。
          </Typography>
          {loading && <LinearProgress />}
          {error && <Alert severity="warning">{error}</Alert>}
          {result && (
            <>
              {result.answer && (
                <Box>
                  <Typography variant="subtitle2">Exa 回答</Typography>
                  <Typography
                    sx={{
                      whiteSpace: "pre-wrap",
                      overflowWrap: "anywhere",
                      lineHeight: 1.8,
                      mt: 1,
                    }}
                  >
                    {result.answer}
                  </Typography>
                </Box>
              )}
              <Typography variant="subtitle2">
                {result.items.length ? "来源网页" : "未取得可展示的来源"}
                {result.remaining !== null && " · 剩余 " + result.remaining + " 次"}
              </Typography>
              {result.items.map((r, i) => (
                <Box
                  key={i}
                  sx={{ borderTop: 1, borderColor: "divider", pt: 1, overflowWrap: "anywhere" }}
                >
                  <Link href={r.url} target="_blank" rel="noreferrer" underline="hover">
                    {i + 1}. {r.title}
                  </Link>
                  <Typography sx={{ display: "block" }} variant="caption">
                    {new URL(r.url).hostname}
                  </Typography>
                  {r.excerpt && (
                    <Typography variant="body2" sx={{ mt: 0.75 }}>
                      {r.excerpt}
                    </Typography>
                  )}
                </Box>
              ))}
            </>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={close}>{loading ? "停止等待" : "关闭"}</Button>
        <Button
          variant="contained"
          disabled={loading || text.trim().length < 2 || text.length > 700}
          onClick={submit}
        >
          {answer ? "确认并提问" : "确认并搜索"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
