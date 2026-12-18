import { useEffect, useRef, useState } from "react";
import { Alert, Box, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography, useMediaQuery } from "@mui/material";
import { recoverComparison, CandidateComparison, ComparisonRequest, ComparisonSources, type CandidateSource } from "./comparison";
import type { ComparisonCheckpoint, ComparisonResult } from "./workspace-checkpoint";
import type { Requirement } from "./domain";
import { useOpportunityResolution } from "./useOpportunityResolution";

type Result = ComparisonResult;
const shouldRetry=(r:Result)=>r.state!=="done" || r.comparison?.modelStatus==="unavailable";
const statusLabels = { met: "可能符合", violated: "可能不符合", unknown: "待核验", conflicting: "存在冲突" } as const;

export function useComparison() {
  const opportunities=useOpportunityResolution();
  const [sources, setSources] = useState<CandidateSource[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [results, setResults] = useState<Result[]>([]);
  const [evaluatedRequirements, setEvaluatedRequirements] = useState<Requirement[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const active = useRef<AbortController | null>(null);
  const listRequest = useRef<AbortController | null>(null);
  useEffect(() => () => { active.current?.abort(); listRequest.current?.abort(); }, []);
  function cancel() {
    active.current?.abort();
    setLoading(false);
    setResults(old => old.map(r => r.state === "pending" ? { ...r, state: "cancelled" } : r));
  }
  function reset() {
    opportunities.reset(); cancel(); listRequest.current?.abort(); setRefreshing(false); setSources([]); setSelected([]); setResults([]);
    setEvaluatedRequirements([]); setError(""); setOpen(false);
  }
  async function refresh(preselect?: string[]) {
    listRequest.current?.abort();
    const controller = new AbortController(); listRequest.current = controller;
    setRefreshing(true); setError("");
    try {
      const response = await fetch("/api/comparison/sources", {signal: controller.signal});
      if (!response.ok) throw new Error();
      const data = ComparisonSources.parse(await response.json());
      if (!controller.signal.aborted) {
        setSources(data.sources);
        setSelected(old => (preselect ?? old).filter(id => data.sources.some(s => s.versionId === id)).slice(0,4));
      }
    } catch { if (!controller.signal.aborted) setError("无法读取候选资料。"); }
    finally { if (!controller.signal.aborted) setRefreshing(false); }
  }
  function toggle(id: string) {
    setSelected(old => old.includes(id) ? old.filter(x => x !== id) : old.length < 4 ? [...old, id] : old);
  }
  async function run(requirements: Requirement[]) {
    const chosen = sources.filter(s => selected.includes(s.versionId));
    if (!chosen.length || !ComparisonRequest.safeParse({versionId: chosen[0]!.versionId, requirements}).success) {
      setError("请选择资料，并确认 1–12 项条件。"); return;
    }
    await execute(chosen.map(source => ({source, state:"pending"})), requirements);
  }
  async function resume(requirements: Requirement[]) {
    if (loading || JSON.stringify(requirements) !== JSON.stringify(evaluatedRequirements)) {
      setError("条件已变化，请重新比较。"); return;
    }
    if (!results.some(shouldRetry)) return;
    await execute(results.map(r => !shouldRetry(r) ? r : {source:r.source,state:"pending"}), evaluatedRequirements);
  }
  async function execute(initial: Result[], requirements: Requirement[]) {
    cancel();
    const controller = new AbortController(); active.current = controller;
    setError(""); setLoading(true); setEvaluatedRequirements(requirements.map(r => ({...r})));
    setResults(initial); setOpen(true);
    const queue = initial.filter(r => r.state === "pending").map(r => r.source);
    async function worker() {
      while (!controller.signal.aborted && queue.length) {
        const source = queue.shift()!;
        try {
          const response = await fetch("/api/comparison/assess", {
            method: "POST", headers: {"content-type":"application/json"}, signal: controller.signal,
            body: JSON.stringify({ versionId: source.versionId, requirements }),
          });
          if (!response.ok) throw new Error();
          const comparison = CandidateComparison.parse(await response.json());
          if (comparison.source.versionId !== source.versionId ||
            JSON.stringify(comparison.assessments.map(r => r.requirement)) !== JSON.stringify(requirements))
            throw new Error("Mismatched evaluation");
          if (!controller.signal.aborted) setResults(old => old.map(r => r.source.versionId === source.versionId ? {...r, state:"done", comparison} : r));
        } catch {
          if (controller.signal.aborted) return;
          const prior=results.find(r=>r.source.versionId===source.versionId)?.comparison;
          const saved=recoverComparison(prior,source,requirements);
          setResults(old=>old.map(r=>r.source.versionId!==source.versionId ? r :
            saved ? {source,state:"done",comparison:saved} : {source,state:"failed"}));
        }
      }
    }
    await Promise.all([worker(), worker()]);
    if (!controller.signal.aborted) setLoading(false);
  }
  function exportResult() {
    const blob = new Blob([JSON.stringify({ format: "campus-lumen-comparison-v1", generatedAt: new Date().toISOString(),
      note: "Provisional source-based assessments, not verified eligibility decisions. No candidates excluded.",
      requirements: evaluatedRequirements, results }, null, 2)], {type:"application/json"});
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = "campus-lumen-comparison.json"; anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function checkpoint(): ComparisonCheckpoint {
    const opportunity=opportunities.checkpoint();
    const opportunityAssessment = opportunities.assessment.state;
    return {sources,selected,results,evaluatedRequirements,...(opportunity?{opportunity,opportunityAssessment}:{})};
  }
  function restore(value: ComparisonCheckpoint) {
    opportunities.reset(); cancel(); listRequest.current?.abort(); setRefreshing(false); setError(""); setOpen(false);
    opportunities.restore(value.opportunity,value.opportunityAssessment);
    setSources(value.sources); setSelected(value.selected); setEvaluatedRequirements(value.evaluatedRequirements);
    setResults(value.results.map(r => r.state === "pending" ? {...r,state:"cancelled"} : r));
  }
  return { opportunities, checkpoint, restore, resume, sources, selected, results, evaluatedRequirements, loading, refreshing, error, open, setOpen, refresh, toggle, run, cancel, reset, exportResult };
}
export type ComparisonWorkspace = ReturnType<typeof useComparison>;

export function ComparisonPanel({ workspace: w, requirements }: {workspace: ComparisonWorkspace; requirements: Requirement[]}) {
  const count=requirements.filter(r=>r.importance!=="unresolved").length;
  return <Stack spacing={1.25}>
    <Stack direction="row" sx={{alignItems:"center",justifyContent:"space-between"}}>
      <Typography variant="subtitle2">已选 {w.selected.length} / 4 份</Typography>
      <Button size="small" disabled={w.refreshing||w.loading} onClick={()=>w.refresh()}>
        {w.sources.length?"重新加载候选资料":"加载候选资料"}
      </Button>
    </Stack>
    {w.error && <Alert severity="warning">{w.error}</Alert>}
    {w.refreshing && <Typography role="status" variant="body2">正在读取资料库…</Typography>}
    {!w.refreshing && !w.sources.length && !w.error && <Typography variant="body2">先搜索公开网页并获取全文，或加载本机已经保存的资料。</Typography>}
    <Box sx={{maxHeight:"36dvh",overflowY:"auto"}}>
      {w.sources.map(s=><FormControlLabel key={s.versionId} disableTypography
        sx={{display:"flex",m:0,py:1,borderRadius:1,bgcolor:w.selected.includes(s.versionId)?"primary.light":"transparent"}}
        control={<Checkbox checked={w.selected.includes(s.versionId)} disabled={w.loading || (!w.selected.includes(s.versionId) && w.selected.length>=4)}
          onChange={()=>w.toggle(s.versionId)}/>}
        label={<Box sx={{pr:1,minWidth:0}}>
          <Typography variant="body2" sx={{fontWeight:500}}>{s.title}</Typography>
          <Typography variant="caption" sx={{color:"text.secondary"}}>{s.acquiredAt.slice(0,10)} 获取</Typography>
        </Box>}/>)}
    </Box>
    {!w.loading && w.results.some(shouldRetry) && <Button disabled={JSON.stringify(requirements)!==JSON.stringify(w.evaluatedRequirements)}
      onClick={()=>w.resume(requirements)}>继续未完成评估</Button>}
    <Typography variant="body2" sx={{color:"text.secondary"}}>
      {count?"比较时将所选正文和 "+count+" 项已确认条件发给模型。":"先在「需求」中确认硬性条件或偏好。"}
    </Typography>
    <Button variant="contained" disabled={w.loading||!w.selected.length||!requirements.length||requirements.length>12} onClick={()=>w.run(requirements)}>开始候选比较</Button>
    {w.results.length>0 && <Button onClick={()=>w.setOpen(true)}>查看最近比较</Button>}
    {w.loading && <Button onClick={w.cancel}>取消比较</Button>}
    {requirements.length>12 && <Typography variant="caption" color="warning.main">最多比较 12 项条件，请先精简。</Typography>}
    <Typography variant="body2" sx={{pt:1.5,borderTop:1,borderColor:"divider"}}>一份资料里有多个项目？</Typography>
    <Typography variant="caption" sx={{color:"text.secondary"}}>先分开识别，再逐个查看。需要解读正文时会发给模型。</Typography>
    <Button variant="outlined" disabled={w.loading||w.opportunities.busy||!w.selected.length} onClick={()=>w.opportunities.run(w.selected)}>识别实际机会</Button>
    {(w.opportunities.result||w.opportunities.loading)&&<Button onClick={()=>w.opportunities.setOpen(true)}>查看机会识别结果</Button>}
  </Stack>;
}

export function ComparisonDialog({workspace:w, requirements, onOpenSnapshot, onBrief,briefError}: {
  onBrief:(()=>void)|undefined;briefError:string;
  workspace: ComparisonWorkspace; requirements: Requirement[];
  onOpenSnapshot: (source:CandidateSource,evidence:{start:number;end:number;quote:string})=>void;
}) {
  const compact=useMediaQuery("(max-width:699px)");
  const stale = JSON.stringify(requirements) !== JSON.stringify(w.evaluatedRequirements);
  return <Dialog open={w.open} onClose={() => w.setOpen(false)} fullWidth maxWidth="lg" fullScreen={compact}>
    <DialogTitle>候选资料对比</DialogTitle>
    <DialogContent dividers>
      <Stack spacing={2}>
        <Typography variant="body2">模型按整份资料比较。引用可核对原文，缺少信息的条件保留为未知。</Typography>
        {stale && <Alert severity="warning">条件已变化：此处展示上次评估时的条件。请重新比较。</Alert>}
        <Box tabIndex={0} aria-label="横向滚动核对比较结果" sx={{overflowX:"auto",pb:0.5}}>
          <Table size="small" aria-label="候选资料对比表">
            <TableHead><TableRow><TableCell>条件</TableCell>{w.results.map(r => <TableCell key={r.source.versionId} sx={{minWidth:220,verticalAlign:"top",bgcolor:"background.default"}}>
              <Typography variant="subtitle2">{r.source.title}</Typography>
              <Typography variant="caption" color="text.secondary" sx={{display:"block"}}>{r.source.acquiredAt.slice(0,10)} 获取</Typography>
              <Typography component="a" href={r.source.url} title={r.source.url} target="_blank" rel="noopener noreferrer"
                variant="caption" sx={{display:"block",overflowWrap:"anywhere",color:"primary.main"}}>{new URL(r.source.url).hostname}</Typography>
              <Box component="details"><Typography component="summary" variant="caption">快照版本</Typography>
                <Typography variant="caption" sx={{display:"block",overflowWrap:"anywhere",maxWidth:260}}>{r.source.versionId}</Typography></Box>
              {r.comparison?.modelStatus === "unavailable" && <Alert severity="warning" variant="outlined" sx={{mt:1}}>
                模型评估暂不可用。已保留同一版本和条件下的已有结果，其余条件待核验。
              </Alert>}
              {r.comparison?.warnings.map((warning,index)=><Alert key={warning.code+warning.requirementId+index}
                severity="warning" variant="outlined" sx={{mt:1,whiteSpace:"normal"}}>
                <Typography variant="body2">{warning.message}</Typography>
                {warning.evidence.map(e=><Box key={e.start+":"+e.end} sx={{mt:.5}}>
                  <Typography variant="caption" sx={{display:"block"}}>原文依据（{e.start}–{e.end}）：{e.quote}</Typography>
                  <Button size="small" onClick={()=>onOpenSnapshot(r.source,e)}>定位原文</Button>
                </Box>)}
              </Alert>)}
              {r.comparison?.textCoverage === "partial" && <Typography variant="caption" sx={{display:"block"}}>仅评估部分正文</Typography>}
            </TableCell>)}</TableRow></TableHead>
            <TableBody>{w.evaluatedRequirements.map(req => <TableRow key={req.id}>
              <TableCell sx={{verticalAlign:"top",minWidth:140}}>{req.description}<Typography variant="caption" color="text.secondary" sx={{display:"block"}}>{req.importance === "hard" ? "硬性条件" : req.importance === "soft" ? "软性偏好" : "未确定"}</Typography></TableCell>
              {w.results.map(r => {
                const row = r.comparison?.assessments.find(a => a.requirement.id === req.id);
                return <TableCell key={r.source.versionId} sx={{verticalAlign:"top",overflowWrap:"anywhere"}}>
                  {row ? <Stack spacing={0.7}>
                    <Typography variant="subtitle2">{statusLabels[row.status]}</Typography>
                    <Typography variant="body2">{row.reason}</Typography>
                    {row.evidence.map(e => <Box key={e.start + ":" + e.end} sx={{pt:0.5}}>
                      <Typography component="blockquote" className="excerpt">{e.quote}</Typography>
                      <Stack direction="row" spacing={1} sx={{alignItems:"center",flexWrap:"wrap"}}>
                        <Typography variant="caption" color="text.secondary">原文位置 {e.start}–{e.end}</Typography>
                        <Button size="small" onClick={()=>onOpenSnapshot(r.source,e)}>定位原文</Button>
                      </Stack>
                    </Box>)}

                  </Stack> : <Typography variant="body2" color="text.secondary">{r.state === "pending" ? "评估中…" : r.state === "cancelled" ? "已取消 · 未评估" : "评估失败 · 可重试"}</Typography>}
                </TableCell>;
              })}
            </TableRow>)}</TableBody>
          </Table>
        </Box>
        <Typography variant="caption" color="text.secondary">导出的文件包含本次条件、引文位置和未完成项。</Typography>
      </Stack>
    </DialogContent>
    {briefError && <Alert severity="warning">{briefError}</Alert>}
    <DialogActions sx={{flexWrap:"wrap"}}>
      <Button color="inherit" onClick={()=>w.setOpen(false)}>关闭</Button>
      {w.loading && <Button onClick={w.cancel}>取消比较</Button>}
      <Button disabled={w.loading || !w.results.some(r => r.state === "done")} onClick={w.exportResult}>导出对比 JSON</Button>
      {onBrief && <Button variant="contained" onClick={onBrief}>生成研究简报</Button>}
    </DialogActions>
  </Dialog>;
}
