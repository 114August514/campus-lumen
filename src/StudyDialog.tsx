import { useEffect, useRef, useState } from "react";
import { Alert, Box, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle,
  FormControlLabel, LinearProgress, Stack, TextField, ToggleButton, ToggleButtonGroup, Typography, useMediaQuery } from "@mui/material";
import SearchRounded from "@mui/icons-material/SearchRounded";
import { Brief, briefSources, readingTitles, validAnswer } from "./brief";
import type { CandidateSource } from "./comparison";
import { ReadingRequest } from "./research";

export type StudySelection=Pick<ReadingRequest,"format"|"question"|"versionIds">;

const actions={answer:"生成答复",digest:"整理要点",checklist:"生成清单"};

export function StudyDialog({initial,sources,refreshing,failed,onRefresh,onPreview,onClose,onReady,onSearch}:{
  initial:StudySelection;sources:CandidateSource[];refreshing:boolean;failed:boolean;
  onRefresh:()=>void;onPreview:(source:CandidateSource)=>void;
  onClose:()=>void;onReady:(brief:Brief)=>void;onSearch:(query:string)=>void;
}) {
  const [question,setQuestion]=useState(initial.question);
  const [format,setFormat]=useState(initial.format);
  const [ids,setIds]=useState(initial.versionIds);
  const [filter,setFilter]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const active=useRef<AbortController|null>(null);
  const mobile=useMediaQuery("(max-width:599px)");
  useEffect(()=>()=>active.current?.abort(),[]);
  const selected=ids.filter(id=>sources.some(s=>s.versionId===id));
  const available=sources.filter(s=>[s.title,new URL(s.url).hostname].some(t=>t.toLowerCase().includes(filter.toLowerCase().trim())));
  const request=ReadingRequest.safeParse({question,format,versionIds:selected});
  function cancel() {
    active.current?.abort();
    setBusy(false);
    setError("已停止等待。问题和勾选的资料仍保留。");
  }
  async function submit() {
    if (!request.success || busy || refreshing) return;
    const controller=new AbortController();
    active.current=controller;
    setBusy(true);
    setError("");
    try {
      const response=await fetch("/api/brief/read",{method:"POST",headers:{"content-type":"application/json"},
        body:JSON.stringify(request.data),signal:controller.signal});
      if (!response.ok) {
        const problem=await response.json().catch(()=>({})) as {code?:string};
        throw new Error(response.status===503?"模型暂不可用。仍可查看已保存的原文。":
          response.status===422?"无法核对所选资料，请刷新列表后重新选择。":
          problem.code==="uncited"?"有引文无法在所选快照中准确定位，未展示这次回答。可以重试或缩小范围。":
          problem.code==="timeout"?"阅读超时，可以减少资料或重试。":"没有收到可核对的回答，请重试。");
      }
      const brief=Brief.parse(await response.json());
      const scope=briefSources(brief);
      if (!brief.reading || brief.goal!==request.data.question || brief.reading.format!==format ||
        !scope.every(s=>selected.includes(s.member.source.versionId)) ||
        !validAnswer(brief.reading.answer,scope.flatMap(s=>s.context?[s.context]:[])))
        throw new Error("返回的资料与本次选择不符，未展示结果。");
      if (!controller.signal.aborted) onReady(brief);
    } catch(e) {
      if (!controller.signal.aborted) setError(e instanceof Error && e.name==="Error" ? e.message:"未能完成研读，请重试。");
    } finally { if (!controller.signal.aborted) setBusy(false); }
  }
  return <Dialog open fullWidth maxWidth="sm" fullScreen={mobile} onClose={busy?cancel:onClose}
    aria-labelledby="study-title">
    <DialogTitle id="study-title">问已有资料</DialogTitle>
    <DialogContent dividers>
      <Stack spacing={2}>
        <TextField multiline autoFocus={!question} minRows={2} maxRows={5} value={question}
          label="你想了解什么？" placeholder="可以问一个问题，也可以说明希望怎样整理。"
          slotProps={{htmlInput:{maxLength:4000}}} disabled={busy} error={question.trim().length>4000}
          helperText={question.trim().length>4000?"请将问题精简到 4,000 字以内。":undefined}
          onChange={e=>setQuestion(e.target.value)}/>
        <ToggleButtonGroup color="primary" fullWidth exclusive size="small" aria-label="成果形式"
          value={format} disabled={busy} onChange={(_,f:StudySelection["format"]|null)=>{if(f)setFormat(f);}}>
          {Object.entries(readingTitles).map(([key,label])=><ToggleButton sx={{minHeight:42}} key={key} value={key}>{label}</ToggleButton>)}
        </ToggleButtonGroup>
        <Box>
          <Stack direction="row" sx={{alignItems:"center",justifyContent:"space-between",mb:0.5}}>
            <Typography variant="subtitle1" component="h2">公开快照 · 已选 {selected.length}/4</Typography>
            <Button size="small" disabled={busy||refreshing} onClick={onRefresh}>刷新列表</Button>
          </Stack>
          {refreshing && <LinearProgress aria-label="正在读取资料库"/>}
          {!refreshing && failed && <Alert severity="warning">暂时无法读取资料库。请稍后刷新。</Alert>}
          {!refreshing && !failed && ids.length!==selected.length && <Alert severity="info">部分原始版本已不可用，请重新选择。</Alert>}
          {sources.length>6 && <TextField label="按标题或网站筛选" fullWidth size="small" disabled={busy} sx={{mt:1,mb:1}}
            value={filter} onChange={e=>setFilter(e.target.value)}/>}
          <Box sx={{maxHeight:mobile?"none":"32vh",overflowY:"auto",overscrollBehavior:"contain"}}>
            {available.map(s=>{
              const checked=selected.includes(s.versionId);
              return <Stack key={s.versionId} direction="row" sx={{alignItems:"center",py:0.75,borderBottom:1,borderColor:"divider"}}>
                <FormControlLabel sx={{minWidth:0,flex:1,m:0,alignItems:"center"}} disabled={busy||(!checked&&selected.length>=4)}
                  control={<Checkbox checked={checked} onChange={()=>setIds(checked?selected.filter(id=>id!==s.versionId):[...selected,s.versionId])}/>}
                  label={<Box sx={{overflowWrap:"anywhere"}}>
                    <Typography variant="body2" sx={{fontWeight:550}}>{s.title||new URL(s.url).hostname}</Typography>
                    <Typography variant="caption" color="text.secondary">{new URL(s.url).hostname} · {s.acquiredAt.slice(0,10)} 获取</Typography>
                  </Box>}/>
                <Button size="small" sx={{flexShrink:0}} onClick={()=>onPreview(s)}>预览</Button>
              </Stack>;
            })}
            {filter && !available.length && <Typography variant="body2">未找到匹配的资料。换一个标题或网站试试。</Typography>}
          </Box>
          {!refreshing && !failed && !sources.length && <Typography variant="body2">这里还没有快照。先搜索公开来源，勾选可信的页面获取全文。</Typography>}
          {!selected.length && <Button size="small" startIcon={<SearchRounded/>} sx={{mt:1}} disabled={busy||question.trim().length<2}
            onClick={()=>onSearch(question)}>改用公开检索</Button>}
        </Box>
        {selected.length>0 && filter.trim() && <Typography variant="body2">将使用 {sources.filter(s=>selected.includes(s.versionId)).map(s=>s.title).join("、")}</Typography>}
      </Stack>
    </DialogContent>
    <Box sx={{px:3,pt:1.5}}>
      <Typography variant="caption" color="text.secondary">只把本次问题、成果形式和勾选的公开快照发给模型，每份最多 16,000 个字符。不会联网搜索或发送个人笔记。</Typography>
      {busy && <><LinearProgress sx={{my:1}}/><Typography role="status" variant="body2">正在研读 {selected.length} 份资料并核对引文…</Typography></>}
      {error && <Alert severity="warning" sx={{mt:1}}>{error}</Alert>}
    </Box>
    <DialogActions sx={{p:2}}>
      {busy ? <Button onClick={cancel}>取消研读</Button> : <>
        <Button onClick={onClose}>返回</Button>
        <Button variant="contained" disabled={!request.success||refreshing} onClick={submit}>{actions[format]}</Button>
      </>}
    </DialogActions>
  </Dialog>;
}
