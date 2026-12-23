import { apiFetch } from "../../session";
import { useEffect, useState } from "react";
import { Box, Button, ListItemButton, Stack, Typography } from "@mui/material";
import { CAMPUS_PAGE_SIZE, CampusResult } from "../../domain/campus";

// The home preview promises a literal topic in the title, not a recommendation.
// Keep the index order and every result in the full search, including body hits.
function topicPreview(topic: string, results: CampusResult["results"]) {
  const key = topic.normalize("NFKC").trim().toLowerCase();
  const matches = results.filter((row) => {
    const title = row.author ? row.title.replaceAll(row.author, " ") : row.title;
    return key && title.normalize("NFKC").toLowerCase().includes(key);
  });
  const first = matches[0];
  if (!first) return [];
  const second = matches.find((row) => row.author !== first.author) ?? matches[1];
  return second ? [first, second] : [first];
}

type Match = { topic: string; data?: CampusResult };
export function InterestFeed({
  topics,
  open,
  edit,
}: {
  topics: string[];
  open: (q: string) => void;
  edit: () => void;
}) {
  const [matches, setMatches] = useState<Match[]>([]);
  useEffect(() => {
    const active = new AbortController();
    async function load() {
      setMatches([]);
      for (const topic of topics) {
        if (active.signal.aborted) return;
        try {
          const r = await apiFetch("/api/campus/search", {
            method: "POST",
            headers: { "content-type": "application/json" },
            signal: active.signal,
            body: JSON.stringify({ query: topic, limit: CAMPUS_PAGE_SIZE }),
          });
          const data = CampusResult.parse(await r.json());
          if (!active.signal.aborted) setMatches((prev) => [...prev, { topic, data }]);
        } catch {
          if (!active.signal.aborted) setMatches((prev) => [...prev, { topic }]);
        }
      }
    }
    const timer = window.setTimeout(() => void load(), 0);
    return () => {
      window.clearTimeout(timer);
      active.abort();
    };
  }, [topics]);
  return (
    <Box component="section" aria-label="关注主题的校内资料" className="interest-feed">
      <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between", mb: 1 }}>
        <Typography variant="subtitle1" component="h2">
          关注的校内资料
        </Typography>
        <Button size="small" color="secondary" sx={{ mr: -1.25 }} onClick={edit}>
          调整关注
        </Button>
      </Stack>
      {matches.map(({ topic, data }) => {
        const preview = topicPreview(topic, data?.results ?? []);
        return (
          <ListItemButton className="interest-match" key={topic} onClick={() => open(topic)}>
            <Box className="interest-meta">
              <Typography
                component="span"
                variant="caption"
                sx={{ color: "primary.dark", fontWeight: 600 }}
              >
                {topic}
              </Typography>
              <span>
                {data ? (data.nextOffset ? "查看更多" : data.total + " 份资料") : "暂不可用，重试"}
              </span>
            </Box>
            {preview.map((row) => (
              <Box key={row.url} className="interest-line">
                <Typography
                  variant="body2"
                  className="clamp-two"
                  sx={{ fontWeight: 500, color: "text.primary" }}
                >
                  {row.title}
                </Typography>
                {row.publishedAt ? (
                  <time dateTime={row.publishedAt}>{row.publishedAt}</time>
                ) : (
                  <span>发布日期未知</span>
                )}
              </Box>
            ))}
            {data?.total === 0 && (
              <Typography variant="body2" color="text.secondary">
                暂无匹配，试试更短的关键词。
              </Typography>
            )}
          </ListItemButton>
        );
      })}
      {matches.length < topics.length && (
        <Typography role="status" variant="body2" sx={{ mt: 1, color: "text.secondary" }}>
          正在查找校内资料…
        </Typography>
      )}
    </Box>
  );
}
