import { useEffect, useRef, useState } from "react";
import { Alert, Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Stack, Typography, useMediaQuery } from "@mui/material";
import type { SourceAnalysisResponse } from "./server/source-analysis";
import type { SearchProviderResult } from "./search/types";
import type { Requirement } from "./domain";

type LocalSource = { versionId: string; title: string; url: string; kind: string; acquiredAt: string; characters: number };
export type SelectedSource =
  | { kind: "local"; source: LocalSource; preview?:boolean; analysis?: SourceAnalysisResponse; focusEvidence?: {start:number;end:number;quote:string} }
  | { kind: "search"; source: SearchProviderResult };

export function LocalSources({ onSelect,onRead }: { onSelect: (source: SelectedSource) => void;onRead:(id:string)=>void }) {
  const [expanded,setExpanded]=useState(false);
  const [sources, setSources] = useState<LocalSource[] | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const active = useRef<AbortController | null>(null);
  useEffect(() => {void load();return ()=>active.current?.abort();}, []);
  async function load() {
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/sources/local", { signal: controller.signal });
      if (!response.ok) throw new Error();
      const payload = await response.json() as { sources: LocalSource[] };
      if (!Array.isArray(payload.sources)) throw new Error();
      if (!controller.signal.aborted) setSources(payload.sources);
    } catch { if (!controller.signal.aborted) setError("无法读取本地资料，请检查 API 服务。"); }
    finally { if (!controller.signal.aborted) setLoading(false); }
  }
  return <Box sx={{mt:1.25}}>
    {error && <Alert severity="warning">{error}</Alert>}
    {sources !== null && <>
      <Typography variant="caption" color="text.secondary">共 {sources.length} 份公开快照 · 按获取时间排序</Typography>
      {!sources.length && <Typography sx={{my:1}} variant="body2">搜索后勾选页面，获取的全文会保存在这里。</Typography>}
      {sources.slice().sort((a,b)=>b.acquiredAt.localeCompare(a.acquiredAt)).slice(0,expanded?undefined:3).map(source=>
        <Box key={source.versionId} sx={{py:1.25,borderBottom:1,borderColor:"divider",overflowWrap:"anywhere"}}>
          <Typography variant="body2" sx={{fontWeight:600}}>{source.title||source.url}</Typography>
          <Typography variant="caption" color="text.secondary">{source.acquiredAt.slice(0,10)} 获取 · {source.characters} 字符</Typography>
          <Stack direction="row">
            <Button size="small" sx={{px:0.75}} onClick={()=>onRead(source.versionId)}>问这份资料</Button>
            <Button size="small" sx={{px:0.75}} onClick={()=>onSelect({kind:"local",source})}>查看快照与分析</Button>
          </Stack>
        </Box>)}
    </>}
    <Button fullWidth size="small" sx={{mt:0.5}} aria-expanded={expanded}
      onClick={()=>{setExpanded(!expanded);if(!expanded)void load();}} disabled={loading}>
      {expanded?"收起资料列表":"浏览本地公开资料"}
    </Button>
  </Box>;
}

export function SourceAnalysisDialog({ selected, confirmedRequirements, onClose }: {
  selected: SelectedSource | null; confirmedRequirements: Requirement[]; onClose: () => void;
}) {
  const compact=useMediaQuery("(max-width:599px)");
  const inspect=selected?.kind==="local" && !!(selected.preview || selected.focusEvidence);
  const [result, setResult] = useState<SourceAnalysisResponse | null>(null);
  const [snapshot, setSnapshot] = useState<string | null>(null);
  const [snapshotError, setSnapshotError] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [activeEvidence, setActiveEvidence] = useState<{start:number;end:number;quote:string}|null>(null);
  const [snapshotExpanded, setSnapshotExpanded] = useState(false);
  const activeQuoteRef = useRef<HTMLElement | null>(null);
  const active = useRef<AbortController | null>(null);
  useEffect(() => {
    setResult(selected?.kind === "local" ? selected.analysis ?? null : null);
    setError(""); setLoading(false); setSnapshot(null); setSnapshotError("");
    setActiveEvidence(selected?.kind === "local" ? selected.focusEvidence ?? null : null);
    setSnapshotExpanded(inspect);
    const controller = new AbortController();
    if (selected?.kind === "local") {
      void fetch("/api/sources/local/" + encodeURIComponent(selected.source.versionId), { signal: controller.signal })
        .then(async response => {
          if (!response.ok) throw new Error();
          const data = await response.json() as { content: string };
          if (typeof data.content !== "string") throw new Error();
          if (!controller.signal.aborted) setSnapshot(data.content);
        }).catch(() => { if (!controller.signal.aborted) setSnapshotError("快照读取失败。"); });
    }
    return () => { controller.abort(); active.current?.abort(); };
  }, [selected,inspect]);
  useEffect(() => {
    if (activeEvidence && snapshotExpanded) activeQuoteRef.current?.scrollIntoView({block:"center"});
  }, [activeEvidence,snapshot,snapshotExpanded]);

  async function analyze() {
    if (!selected) return;
    const controller = new AbortController();
    active.current?.abort();
    active.current = controller;
    setLoading(true); setError("");
    try {
      const url = selected.kind === "local"
        ? "/api/sources/local/" + encodeURIComponent(selected.source.versionId) + "/analyze"
        : "/api/sources/analyze";
      const response = await fetch(url, {
        method: "POST", signal: controller.signal,
        headers: { "content-type": "application/json" },
        body: JSON.stringify(selected.kind === "search" ? {
          url: selected.source.url, title: (selected.source.title || selected.source.url).slice(0,200),
          confirmedRequirements,
        } : {confirmedRequirements}),
      });
      if (!response.ok) throw new Error(response.status === 503
        ? "模型或资料服务尚未配置。"
        : "分析未完成，可以重试。已保存的快照不会因此删除。");
      const data = await response.json() as SourceAnalysisResponse;
      if (!data.source || !Array.isArray(data.extraction?.proposals)) throw new Error("分析结果格式异常。");
      if (!controller.signal.aborted) setResult(data);
    } catch (e) {
      if (!controller.signal.aborted) setError(e instanceof Error ? e.message : "分析未完成。");
    } finally { if (!controller.signal.aborted) setLoading(false); }
  }
  function cancel() { active.current?.abort(); setLoading(false); }
  return <Dialog open={selected !== null} onClose={onClose} maxWidth="md" fullWidth fullScreen={compact}>
    <DialogTitle>{inspect?"核对原文":"来源分析"}</DialogTitle>
    <DialogContent dividers>
      <Stack spacing={2}>
        <Box>
          <Typography variant="h6">{selected?.source.title || selected?.source.url}</Typography>
          {selected && <Stack direction="row" useFlexGap sx={{alignItems:"center",gap:1.5,flexWrap:"wrap",mt:0.75}}>
            <Typography component="a" variant="body2" href={selected.source.url} target="_blank" rel="noreferrer">
              {new URL(selected.source.url).hostname}
            </Typography>
            {selected.kind==="local" && <>
              <Typography variant="caption" sx={{color:"text.secondary"}}>{selected.source.acquiredAt.slice(0,10)} 获取</Typography>
              <Box component="details">
                <Typography component="summary" variant="caption" sx={{color:"text.secondary"}}>快照版本</Typography>
                <Typography component="p" variant="caption" sx={{overflowWrap:"anywhere"}}>{selected.source.versionId}</Typography>
              </Box>
            </>}
          </Stack>}
        </Box>
        {inspect && snapshot===null && !snapshotError && <Typography role="status">正在打开快照…</Typography>}
        {snapshotError && <Alert severity="warning">{snapshotError}</Alert>}
        {activeEvidence && snapshot !== null && snapshot.slice(activeEvidence.start,activeEvidence.end)!==activeEvidence.quote &&
          <Alert severity="warning">引用位置与已保存快照不匹配；为避免错误定位，请以原始快照为准。</Alert>}
        {snapshot !== null && <Box>
          {!inspect && <Button size="small" onClick={()=>setSnapshotExpanded(value=>!value)}>
            {snapshotExpanded ? "收起原文快照" : "查看保存的原文快照"}
          </Button>}
          {snapshotExpanded && <Box tabIndex={0} aria-label="快照原文" className="snapshot-page" sx={{maxHeight:inspect?"58dvh":320}}>
            <Box component="pre" sx={{m:0,whiteSpace:"pre-wrap",overflowWrap:"anywhere",fontFamily:"var(--source-type)",fontSize:"1rem",lineHeight:1.85}}>
              {activeEvidence && snapshot.slice(activeEvidence.start,activeEvidence.end)===activeEvidence.quote ? <>
                {snapshot.slice(0,activeEvidence.start)}
                <Box component="mark" ref={activeQuoteRef as React.Ref<HTMLSpanElement>} sx={{backgroundColor:"#FFEDAF",color:"text.primary",scrollMarginBlock:32}}>
                  {snapshot.slice(activeEvidence.start,activeEvidence.end)}
                </Box>
                {snapshot.slice(activeEvidence.end)}
              </> : snapshot}
            </Box>
          </Box>}
        </Box>}
        {!inspect && <Typography variant="caption" sx={{color:"text.secondary"}}>分析时将发送公开正文和已确认条件给模型。查看原文不调用模型。</Typography>}
        {loading && <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}><CircularProgress size={18}/><Typography>正在分析资料……</Typography></Stack>}
        {error && <Alert severity="warning">{error}</Alert>}
        {result && <>
          <Typography variant="caption" color="text.secondary">快照获取时间：{result.source.acquiredAt} · {result.source.contentCharacters} 字符 · {result.extraction.textCoverage === "full" ? "已处理快照全文" : "仅处理部分文本"}</Typography>

          <Typography variant="subtitle1">候选事实（{result.extraction.proposals.length}）</Typography>
          <Typography variant="body2" color="text.secondary">原文定位只表示文字存在，模型解释仍待核验。</Typography>
          {result.extraction.proposals.length === 0 && <Typography>没有提取到候选事实，不代表该资料没有相关信息。</Typography>}
          {result.extraction.proposals.map(proposal => <Box key={proposal.id} sx={{pt:2,borderTop:1,borderColor:"divider"}}>
            <Typography variant="body1">{proposal.statement}</Typography>
            <Typography variant="caption" color="text.secondary">{proposal.categoryHint} · {proposal.temporalHint ?? "时间未知"}</Typography>
            {proposal.evidence.length ? proposal.evidence.map(e => <Box key={e.start + ":" + e.end} sx={{ borderLeft: "3px solid", borderColor: "primary.light", pl: 1.5, mt: 1 }}>
              <Typography variant="body2" sx={{ whiteSpace: "pre-wrap" }}>{e.quote}</Typography>
              <Stack direction="row" spacing={1} sx={{alignItems:"center",flexWrap:"wrap"}}>
                <Typography variant="caption" color="text.secondary">快照原文位置 {e.start}–{e.end}</Typography>
                <Button size="small" disabled={snapshot===null} onClick={()=>{
                  if(snapshot?.slice(e.start,e.end)!==e.quote){setSnapshotError("引用位置与已保存快照不匹配，请以原始快照为准。");return;}
                  setActiveEvidence({start:e.start,end:e.end,quote:e.quote});setSnapshotExpanded(true);
                }}>定位原文</Button>
              </Stack>
            </Box>) : <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>未定位到精确原文</Typography>}
          </Box>)}
        </>}
      </Stack>
    </DialogContent>
    <DialogActions>
      <Button onClick={onClose}>关闭</Button>
      {!inspect && (loading ? <Button onClick={cancel}>取消分析</Button> : <Button variant="contained" onClick={analyze}>{result ? "重新分析" : "开始分析"}</Button>)}
    </DialogActions>
  </Dialog>;
}
