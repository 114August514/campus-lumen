import { useEffect, useRef, useState } from "react";
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Paper, Stack, Typography } from "@mui/material";
import { deriveOpportunityCandidates, OpportunityResolution, type OpportunityResolution as Resolution, type OpportunityCheckpoint, type OpportunityReview } from "./opportunities";
import type { CandidateSource } from "./comparison";
import type { Evidence } from "./domain";

export function useOpportunityResolution() {
  const [result,setResult]=useState<Resolution|null>(null);
  const [reviews,setReviews]=useState<OpportunityCheckpoint["reviews"]>({});
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState("");
  const [open,setOpen]=useState(false);
  const active=useRef<AbortController|null>(null);
  useEffect(()=>()=>active.current?.abort(),[]);
  function reset() { active.current?.abort();setLoading(false);setResult(null);setReviews({});setError("");setOpen(false); }
  function cancel() { active.current?.abort();setLoading(false);setError("已取消本次识别；此前结果仍保留。"); }
  async function run(versionIds:string[]) {
    if(!versionIds.length||versionIds.length>4)return;
    active.current?.abort();
    const controller=new AbortController();active.current=controller;
    setLoading(true);setError("");setOpen(true);
    try {
      const response=await fetch("/api/opportunities/resolve",{method:"POST",headers:{"content-type":"application/json"},signal:controller.signal,body:JSON.stringify({versionIds})});
      if(!response.ok)throw new Error("HTTP "+response.status);
      const parsed=OpportunityResolution.parse(await response.json());
      if(JSON.stringify(parsed.versionIds)!==JSON.stringify(versionIds))throw new Error("Source mismatch");
      if(!controller.signal.aborted){setResult(parsed);setReviews({});}
    } catch { if(!controller.signal.aborted)setError("机会识别失败；此前结果仍保留，可重试。"); }
    finally { if(!controller.signal.aborted)setLoading(false); }
  }
  function review(id:string,value:OpportunityReview|null) {
    if(!result?.proposals.some(p=>p.id===id&&p.status==="possible-match"))return;
    setReviews(old=>{const next={...old};if(value===null)delete next[id];else next[id]=value;return next;});
  }
  function checkpoint():OpportunityCheckpoint|undefined {return result?{resolution:result,reviews}:undefined;}
  function restore(value:OpportunityCheckpoint|undefined) {reset();if(value){setResult(value.resolution);setReviews(value.reviews);}}
  return {result,reviews,review,checkpoint,restore,loading,error,open,setOpen,run,cancel,reset};
}
export type OpportunityWorkspace=ReturnType<typeof useOpportunityResolution>;

export function OpportunityDialog({workspace:w,selected,onOpenSnapshot}:{
  workspace:OpportunityWorkspace;selected:string[];
  onOpenSnapshot:(source:CandidateSource,evidence:Evidence)=>void;
}) {
  const result=w.result;
  const labels={program:"项目",position:"岗位", "standing-opportunity":"长期机会",competition:"竞赛",other:"其他"} as const;
  return <Dialog open={w.open} onClose={()=>w.setOpen(false)} maxWidth="md" fullWidth>
    <DialogTitle>识别实际机会</DialogTitle>
    <DialogContent dividers>
      <Stack spacing={2}>
        <Typography variant="body2">所选公开资料正文将发送给配置的模型。识别具体项目、岗位或长期机会；归并仅为候选建议，不证明资格或当前开放状态。</Typography>
        {w.loading&&<Alert severity="info">正在识别已选资料……</Alert>}
        {w.error&&<Alert severity="warning">{w.error}</Alert>}
        {result&&<>
          <Typography variant="caption" color="text.secondary">每份资料本轮最多识别 12 条；全文已分析不代表机会已穷尽。历史项目和常设渠道不代表当前正式招募。</Typography>
          {JSON.stringify(result.versionIds)!==JSON.stringify(selected)&&<Alert severity="info">以下结果来自上一次选择，当前选择已变更。</Alert>}
          <Typography variant="subtitle2">{result.sources.length} 份资料 · {deriveOpportunityCandidates({resolution:result,reviews:w.reviews}).length} 个当前独立候选</Typography>
          {result.sources.map(s=><Box key={s.source.versionId}>
            <Typography variant="body2">{s.source.title}</Typography>
            <Typography variant="caption" color="text.secondary">{s.state==="failed"?"识别失败":s.state==="no-mentions"?"未识别到明确机会":s.mentionCount+" 条机会提及"}{s.textCoverage==="partial"?" · 仅分析部分正文":""}{s.unanchoredCount?" · "+s.unanchoredCount+" 条未能定位原文":""}{s.limitReached?" · 达到本轮上限，可能还有未识别机会":""}</Typography>
          </Box>)}
          {result.proposals.map(p=><Paper key={p.id} variant="outlined" sx={{p:1.5}}>
            <Stack spacing={1}>
              <Typography variant="subtitle2">{p.title} · {labels[p.kind as keyof typeof labels]??p.kind}</Typography>
              <Typography variant="caption" color="text.secondary">{p.status==="possible-match"?(w.reviews[p.id]==="same-opportunity"?"用户确认归并关系 · 不代表资格或时效已核实":w.reviews[p.id]==="keep-separate"?"用户选择保持来源分开":"可能是同一机会 · 尚待核验"):"单一来源机会候选"}</Typography>
              {p.status==="possible-match"&&<Stack direction="row" spacing={1} sx={{flexWrap:"wrap"}}>
                <Button size="small" disabled={w.loading||w.reviews[p.id]==="same-opportunity"} onClick={()=>w.review(p.id,"same-opportunity")}>确认同一机会</Button>
                <Button size="small" disabled={w.loading||w.reviews[p.id]==="keep-separate"} onClick={()=>w.review(p.id,"keep-separate")}>保持分开</Button>
                {w.reviews[p.id]&&<Button size="small" onClick={()=>w.review(p.id,null)}>撤销确认</Button>}
              </Stack>}
              {p.mentions.map((m,i)=><Box key={m.source.versionId+":"+i} sx={{borderLeft:"2px solid",borderColor:"divider",pl:1}}>
                <Typography component="a" variant="body2" href={m.source.url} target="_blank" rel="noopener noreferrer">{m.source.title}</Typography>
                {([["名称",m.title],["主办方",m.organizer],["期次",m.period]] as const).map(([label,e])=><Stack key={label} direction="row" spacing={1} sx={{alignItems:"center",flexWrap:"wrap"}}>
                  <Typography variant="caption">{label}：{e?.quote??"原文未定位"}</Typography>
                  {e&&<Button size="small" onClick={()=>onOpenSnapshot(m.source,e)}>定位原文</Button>}
                </Stack>)}
              </Box>)}
            </Stack>
          </Paper>)}
        </>}
      </Stack>
    </DialogContent>
    <DialogActions>{w.loading&&<Button onClick={w.cancel}>取消识别</Button>}<Button onClick={()=>w.setOpen(false)}>关闭</Button></DialogActions>
  </Dialog>;
}
