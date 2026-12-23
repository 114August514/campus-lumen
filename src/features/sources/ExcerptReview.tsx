import { useState } from "react";
import {
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  MenuItem,
  Stack,
  TextField,
} from "@mui/material";
import { PERSONAL_MODEL_LIMIT } from "../../domain/channels";

function ranges(text: string) {
  const parts: string[] = [];
  for (let start = 0; start < text.length; ) {
    let end = Math.min(start + PERSONAL_MODEL_LIMIT, text.length);
    if (end < text.length && /[\uDC00-\uDFFF]/.test(text[end]!)) end--;
    parts.push(text.slice(start, end));
    start = end;
  }
  return parts;
}

export type Excerpt = { id: string; original: string };
// Consent belongs to this exact excerpt and question. Editing either revokes it.
export function ExcerptReview({
  item,
  close,
  onConfirm,
}: {
  item: Excerpt;
  close: () => void;
  onConfirm: (question: string, excerpt: string) => void;
}) {
  const [parts] = useState(() => ranges(item.original));
  const [partIndex, choose] = useState(0);
  const [excerpt, setExcerpt] = useState(parts[0]!);
  const [question, setQuestion] = useState("");
  const [permitted, setPermitted] = useState(false);
  return (
    <Dialog open fullWidth maxWidth="xs" onClose={close} aria-labelledby="excerpt-review">
      <DialogTitle id="excerpt-review">分析这段摘录</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <TextField
            label="问题"
            value={question}
            onChange={(e) => {
              setQuestion(e.target.value);
              setPermitted(false);
            }}
            size="small"
            slotProps={{ htmlInput: { maxLength: 300 } }}
          />
          {parts.length > 1 && (
            <TextField
              select
              size="small"
              label="选择分析范围"
              value={partIndex}
              onChange={(e) => {
                const part = Number(e.target.value);
                choose(part);
                setExcerpt(parts[part]!);
                setPermitted(false);
              }}
            >
              {parts.map((part, i) => (
                <MenuItem key={i} value={i}>
                  第 {i + 1} 段 · {part.length} 字符
                </MenuItem>
              ))}
            </TextField>
          )}
          <TextField
            label="发给外部模型的摘录"
            multiline
            minRows={2}
            maxRows={6}
            value={excerpt}
            onChange={(e) => {
              setExcerpt(e.target.value);
              setPermitted(false);
            }}
            error={
              !item.original.includes(excerpt.trim()) ||
              excerpt.trim().length > PERSONAL_MODEL_LIMIT
            }
            helperText={
              excerpt.trim().length > PERSONAL_MODEL_LIMIT
                ? `本次最多发送 ${PERSONAL_MODEL_LIMIT} 个字符，请缩短摘录。`
                : !item.original.includes(excerpt.trim())
                  ? "请保留一段连续原文。"
                  : `仅发送问题和所选 ${excerpt.trim().length} 个字符。${item.original.length > excerpt.trim().length ? "其余内容不发送。" : ""}`
            }
          />
          <FormControlLabel
            control={
              <Checkbox checked={permitted} onChange={(e) => setPermitted(e.target.checked)} />
            }
            label="我有权阅读和外发这段内容，且不含第三方隐私或登录信息"
          />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button color="inherit" onClick={close}>
          取消
        </Button>
        <Button
          variant="contained"
          disabled={
            !permitted ||
            excerpt.trim().length > PERSONAL_MODEL_LIMIT ||
            !excerpt.trim() ||
            !item.original.includes(excerpt.trim()) ||
            question.trim().length < 2
          }
          onClick={() => {
            if (permitted) onConfirm(question, excerpt);
          }}
        >
          确认发送
        </Button>
      </DialogActions>
    </Dialog>
  );
}
