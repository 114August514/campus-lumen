import { WEB_CAPTURE_LIMIT } from "../../domain/source-batch";
import { WEB_EXPANSIONS } from "../../search/types";
import { useState } from "react";
import {
  Alert,
  Box,
  Button,
  Checkbox,
  FormControlLabel,
  LinearProgress,
  Stack,
  Typography,
} from "@mui/material";
import { canonicalSearchResultKey } from "../../search/merge-results";
import type {
  DiscoverySearchResult,
  SearchDiscoveryResponse,
} from "../../server/services/search-discovery";
import type { SourceAnalysisBatchResponse } from "../../server/services/source-analysis-batch";
import type { SelectedSource } from "../sources/SourceAnalysis";

export type SearchMeta = Pick<
  SearchDiscoveryResponse,
  "provider" | "searchTimeMs" | "warnings" | "notices" | "strategy" | "queries" | "costUsd"
> & { lastSearch?: { query: string; limit: number } | undefined };
type Batch = SourceAnalysisBatchResponse["results"];
const states: Record<Batch[number]["status"], string> = {
  done: "已保存并分析",
  "not-returned": "服务未返回正文",
  "retrieval-failed": "全文获取失败",
  "persistence-failed": "原文保存失败",
  "extraction-failed": "已保存，分析失败",
  cancelled: "已中断",
};
function webUrl(value: string) {
  try {
    const url = new URL(value);
    if ((url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password)
      return url;
  } catch {
    /* Show the title without an unsafe link. */
  }
}

function Highlights({ items }: { items: string[] }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <>
      {(expanded ? items : items.slice(0, 2)).map((p, i) => (
        <Typography key={i} variant="body2" sx={{ mt: 0.75 }}>
          {p}
        </Typography>
      ))}
      {items.length > 2 && (
        <Button
          size="small"
          color="inherit"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? "收起摘要" : "展开其余 " + (items.length - 2) + " 段摘要"}
        </Button>
      )}
    </>
  );
}

export function DiscoveryResults({
  results,
  meta,
  checked,
  batch,
  busy,
  error,
  searching,
  onMore,
  onToggle,
  onCapture,
  onCancel,
  onSelect,
  onRead,
  onCompare,
}: {
  results: DiscoverySearchResult[];
  meta: SearchMeta | null;
  checked: string[];
  batch: Batch;
  busy: boolean;
  error: string;
  onToggle: (url: string) => void;
  onCapture: () => void;
  onCancel: () => void;
  onSelect: (source: SelectedSource) => void;
  searching: boolean;
  onMore: () => void;
  onRead: () => void;
  onCompare: () => void;
}) {
  const acquired = batch.filter((item) => item.source).length;
  return (
    <Box component="section" aria-label="网页搜索结果" className="discoveries">
      <Box className="discovery-bar">
        <Stack direction="row" useFlexGap sx={{ alignItems: "center", gap: 1, flexWrap: "wrap" }}>
          <Typography component="h2" variant="subtitle1" sx={{ mr: "auto" }}>
            {results.length} 个网页
          </Typography>
          {busy ? (
            <Button onClick={onCancel}>取消全文获取</Button>
          ) : (
            <>
              {acquired > 0 && (
                <Button size="small" onClick={onCompare}>
                  比较已获取资料
                </Button>
              )}
              {acquired > 0 && !checked.length && (
                <Button size="small" variant="contained" onClick={onRead}>
                  研读已获取资料
                </Button>
              )}
              {(!acquired || checked.length > 0) && (
                <Button
                  variant="contained"
                  size="small"
                  disabled={!checked.length}
                  onClick={onCapture}
                >
                  获取全文并分析（{checked.length}/{WEB_CAPTURE_LIMIT}）
                </Button>
              )}
            </>
          )}
        </Stack>
        {busy && <LinearProgress sx={{ my: 1 }} aria-label="正在获取全文" />}
        <Typography variant="caption" component="p" sx={{ color: "text.secondary", mt: 0.5 }}>
          {checked.length
            ? "保存所选网页，正文和已确认条件将发给模型。"
            : acquired
              ? "已保存 " +
                acquired +
                " 份原文。" +
                (acquired < results.length ? "其余摘要未核实。" : "")
              : "摘要未核实。"}
        </Typography>
      </Box>
      {error && <Alert severity="warning">{error}</Alert>}
      {meta?.notices.map((m, i) => (
        <Alert key={i} severity="info">
          {m}
        </Alert>
      ))}
      {meta?.warnings.map((m, i) => (
        <Alert key={i} severity="warning">
          {m}
        </Alert>
      ))}
      {results.map((item) => {
        const url = webUrl(item.url);
        const acquired = batch.find(
          (b) => canonicalSearchResultKey(b.url) === canonicalSearchResultKey(item.url),
        );
        const source = acquired?.source;
        const selected = checked.includes(item.url);
        return (
          <Box
            component="article"
            className={selected ? "search-result-card is-selected" : "search-result-card"}
            key={canonicalSearchResultKey(item.url)}
          >
            <Stack direction="row" sx={{ alignItems: "center", flexWrap: "wrap", gap: 1, mb: 0.5 }}>
              <Typography variant="caption" sx={{ color: "text.secondary", flex: 1 }}>
                {url?.hostname ?? "无效网址"}
                {item.publishedAt ? "　来源标注 " + item.publishedAt.slice(0, 10) : ""}
              </Typography>
              {!source && url?.protocol === "https:" && (
                <FormControlLabel
                  sx={{ m: 0, gap: 0.5 }}
                  control={
                    <Checkbox
                      size="small"
                      sx={{ p: 0.4 }}
                      checked={selected}
                      disabled={busy || (!selected && checked.length >= WEB_CAPTURE_LIMIT)}
                      onChange={() => onToggle(item.url)}
                    />
                  }
                  label={
                    <Typography variant="body2" sx={{ fontWeight: selected ? 600 : 400 }}>
                      加入全文获取
                    </Typography>
                  }
                />
              )}
            </Stack>
            {url ? (
              <Typography
                component="a"
                variant="subtitle1"
                className="search-result-link"
                href={url.href}
                target="_blank"
                rel="noopener noreferrer"
              >
                {item.title || url.hostname}
              </Typography>
            ) : (
              <Typography variant="subtitle1">{item.title || "无法打开的来源"}</Typography>
            )}
            {acquired && (
              <Typography
                variant="caption"
                component="p"
                sx={{
                  mt: 0.5,
                  fontWeight: 600,
                  color: acquired.status === "done" ? "success.main" : "warning.main",
                }}
              >
                {states[acquired.status]}
              </Typography>
            )}
            {source && acquired ? (
              <>
                {acquired.extraction?.proposals.slice(0, 3).map((p) => (
                  <Box key={p.id} sx={{ my: 1 }}>
                    {p.statement !== p.evidence[0]?.quote && (
                      <Typography variant="body2">{p.statement}</Typography>
                    )}
                    {p.evidence[0] ? (
                      <Typography component="blockquote" variant="body2" className="excerpt">
                        {p.evidence[0].quote}
                      </Typography>
                    ) : (
                      <Typography variant="caption" color="warning.main">
                        未找到对应原文
                      </Typography>
                    )}
                  </Box>
                ))}
                <Stack
                  direction="row"
                  useFlexGap
                  sx={{ alignItems: "center", flexWrap: "wrap", gap: 1 }}
                >
                  <Typography variant="caption" sx={{ color: "text.secondary" }}>
                    {source.acquiredAt.slice(0, 10)} 获取
                    {acquired.extraction?.textCoverage === "partial" ? "　仅读取了部分正文" : ""}
                  </Typography>
                  <Button
                    size="small"
                    onClick={() =>
                      onSelect({
                        kind: "local",
                        source: {
                          versionId: source.sourceVersionId,
                          title: source.title,
                          url: source.url,
                          kind: "public-discovery",
                          acquiredAt: source.acquiredAt,
                          characters: source.contentCharacters,
                        },
                        ...(acquired.extraction
                          ? { analysis: { source, extraction: acquired.extraction } }
                          : {}),
                      })
                    }
                  >
                    {acquired.status === "extraction-failed" ? "查看原文并重试" : "查看原文"}
                  </Button>
                </Stack>
              </>
            ) : (
              <>
                <Highlights items={item.highlights} />
                <Stack
                  direction="row"
                  useFlexGap
                  sx={{ alignItems: "center", mt: 0.5, gap: 1, flexWrap: "wrap" }}
                >
                  {item.matchedQueries.length > 1 && (
                    <Typography variant="caption" sx={{ color: "text.secondary" }}>
                      {item.matchedQueries.length} 条查询命中
                    </Typography>
                  )}
                  {url?.protocol === "https:" ? (
                    <Button size="small" onClick={() => onSelect({ kind: "search", source: item })}>
                      查看来源详情
                    </Button>
                  ) : (
                    <Typography variant="caption">
                      暂不支持全文获取：目前仅接受公开 HTTPS 链接。
                    </Typography>
                  )}
                </Stack>
              </>
            )}
          </Box>
        );
      })}
      <Button fullWidth disabled={busy || searching} onClick={onMore}>
        {searching
          ? "正在搜索…"
          : meta?.lastSearch?.limit === WEB_EXPANSIONS.at(-1)
            ? "换词继续搜索"
            : "继续搜索网页"}
      </Button>
      {meta && (
        <Box component="details" sx={{ mt: 2, color: "text.secondary" }}>
          <Typography component="summary" variant="body2">
            检索详情
          </Typography>
          <Typography component="p" variant="caption" sx={{ my: 0.75 }}>
            {meta.provider}　检索费用{" "}
            {meta.costUsd === null ? "未知" : "约 $" + meta.costUsd.toFixed(3)}（不含模型）
          </Typography>
          {meta.queries.map((q, i) => (
            <Typography component="p" key={i} variant="caption">
              检索角度 {i + 1}：{q.query} · {q.purpose}
            </Typography>
          ))}
        </Box>
      )}
    </Box>
  );
}
