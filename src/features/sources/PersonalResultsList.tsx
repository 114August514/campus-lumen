import { useState } from "react";
import { Box, Button, Divider, Stack, Typography } from "@mui/material";
import { personalSites, type PersonalResults } from "../../domain/channels";
import { ReadingDraft } from "../../domain/research";

function PersonalText({ text }: { text: string }) {
  const [expanded, setExpanded] = useState(false);
  const long = text.length > 360 || text.split("\n").length > 6;
  return (
    <>
      <Typography
        variant="body2"
        sx={{
          whiteSpace: "pre-wrap",
          mt: 1,
          overflowWrap: "anywhere",
          ...(!expanded && long
            ? {
                display: "-webkit-box",
                WebkitLineClamp: 6,
                WebkitBoxOrient: "vertical",
                overflow: "hidden",
              }
            : {}),
        }}
      >
        {text}
      </Typography>
      {long && (
        <Button size="small" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded ? "收起" : "展开全部"}
        </Button>
      )}
    </>
  );
}

export function PersonalResultsList({
  results,
  answers,
  site,
  manual,
  url,
  privateMode,
  busy,
  run,
  onReview,
}: {
  results: PersonalResults;
  answers: Record<string, ReturnType<typeof ReadingDraft.parse>>;
  site: (typeof personalSites)[number];
  manual: boolean;
  url: string | null | undefined;
  privateMode: boolean;
  busy: boolean;
  run: (action: "read" | "more", id?: string) => void;
  onReview: (id: string, original: string) => void;
}) {
  return (
    <Stack spacing={1.5} divider={<Divider />}>
      <Typography variant="caption" sx={{ color: "text.secondary" }} role="status">
        {results.items.length
          ? (manual && url ? new URL(url).hostname : site.name) +
            " · " +
            new Date(results.checkedAt).toLocaleString("zh-CN") +
            " 查询 · 线索待核实"
          : "未取得可展示的结果。"}
      </Typography>
      {results.items.map((item, i) => {
        const answer = item.reviewId ? answers[item.reviewId] : undefined;
        return (
          <Box key={item.itemId ?? i} sx={{ overflowWrap: "anywhere" }}>
            <Typography variant="subtitle2">{item.title}</Typography>
            <Typography variant="caption" sx={{ color: "text.secondary" }}>
              {manual ? (item.selected ? "所选文字" : "页面正文") : item.date || "发布时间未知"}
              {manual ? "" : item.excerpt ? " · " + site.detail : item.itemId ? "" : " · 仅列表"}
            </Typography>
            {item.summary && !item.excerpt && (
              <Box component="details">
                <Typography component="summary" variant="body2">
                  查看列表摘要
                </Typography>
                <Typography variant="body2" sx={{ whiteSpace: "pre-wrap" }}>
                  {item.summary}
                </Typography>
              </Box>
            )}
            {item.excerpt && <PersonalText text={item.excerpt} />}
            {item.itemId && !item.excerpt && (
              <Button size="small" disabled={busy} onClick={() => run("read", item.itemId)}>
                读取{site.detail}
              </Button>
            )}
            {item.url && !manual && (
              <Button size="small" href={item.url} target="_blank" rel="noreferrer noopener">
                访问原站
              </Button>
            )}
            {item.reviewId && item.excerpt && (
              <Button
                size="small"
                disabled={busy}
                onClick={() => onReview(item.reviewId!, item.excerpt!)}
              >
                分析这段摘录
              </Button>
            )}
            {item.reviewId && answer && (
              <Stack spacing={1}>
                {answer.passages.map((p, j) => (
                  <Box key={j}>
                    <Typography variant="body2">{p.text}</Typography>
                    {p.citations.map((ref, k) => (
                      <Typography component="blockquote" className="excerpt" key={k}>
                        {ref.quote}
                      </Typography>
                    ))}
                  </Box>
                ))}
                {answer.unanswered.map((q, j) => (
                  <Typography variant="body2" key={j}>
                    {q}
                  </Typography>
                ))}
              </Stack>
            )}
          </Box>
        );
      })}
      {privateMode &&
        !manual &&
        (results.more === "page" || results.more === "expand" ? (
          <Button disabled={busy} onClick={() => run("more")}>
            {results.more === "page" ? "加载更多" : "扩大检索范围"}
          </Button>
        ) : (
          <Typography variant="caption" color="text.secondary">
            {results.more === "end"
              ? "当前可读取的结果已显示。"
              : "此平台暂不支持续查，可到原站继续查看。"}
          </Typography>
        ))}
    </Stack>
  );
}
