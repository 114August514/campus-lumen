import { SOURCE_BATCH_LIMIT } from "./source-batch";
import {apiFetch,inTrial} from "./session";
import {useEffect, useRef, useState} from "react";
import {Alert, Box, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle,
  FormControlLabel, LinearProgress, Stack, TextField, Typography, useMediaQuery} from "@mui/material";
import {CampusRead, CampusResult} from "./campus";
import {Brief} from "./brief";
import type { SelectedSource } from "./SourceAnalysis";
import { SelectableDocumentList, SelectableDocumentRow } from "./SelectableDocumentRow";

const CAMPUS_MODEL_KEY="campus-lumen.campus-model.v1";

export function CampusDialog({initial,modelAvailable=false,onClose,onOpen,onPreview}:{
  initial:string;modelAvailable?:boolean;onClose:()=>void;onOpen:(brief:Brief)=>void;onPreview:(source:SelectedSource)=>void;
}) {
  const [query,setQuery]=useState(initial);
  const [results,setResults]=useState<CampusResult>();
  const [searched,setSearched]=useState("");
  const [selected,setSelected]=useState<string[]>([]);
  const [allowModel,setAllowModel]=useState(()=>{if(inTrial)return false;try{return localStorage.getItem(CAMPUS_MODEL_KEY)==="1";}catch{return false;}});
  const [error,setError]=useState("");
  const [loading,setLoading]=useState(false);
  const active=useRef<AbortController|null>(null);
  const mobile=useMediaQuery("(max-width:599px)");
  async function request(endpoint:string,body:unknown,success:(raw:unknown)=>void) {
    active.current?.abort();
    const ctl=new AbortController();
    active.current=ctl;
    setLoading(true);setError("");
    try {
      const r=await apiFetch("/api/campus/"+endpoint,{method:"POST",headers:{"content-type":"application/json"},
        body:JSON.stringify(body),signal:ctl.signal});
      if(r.status===429)throw new Error("已达到请求或额度上限，仍可使用校内摘录。");
      if(!r.ok)throw new Error(r.status===409?"公开资料版本已变化，请重新搜索。":"暂时无法读取校内资料，请重试。");
      const raw=await r.json();
      if (!ctl.signal.aborted) success(raw);
    } catch(e) {
      if(!ctl.signal.aborted)setError(e instanceof Error && e.name==="Error"?e.message:"没有收到可核对的资料。");
    } finally {if(!ctl.signal.aborted)setLoading(false);}
  }
  function search(input:string) {
    if(input.trim().length>300)return;
    const value=input.trim();
    setResults(undefined);setSelected([]);
    void request("search",{query:value},raw=>{setResults(CampusResult.parse(raw));setSearched(value);});
  }
  useEffect(()=>{
    // Coalesce the development StrictMode mount/cleanup cycle before starting uv.
    const start=window.setTimeout(()=>search(initial),0);
    return ()=>{window.clearTimeout(start);active.current?.abort();};
  },[initial]);
  function toggleModel(checked:boolean) {
    setAllowModel(checked);
    if(inTrial)return;
    try{if(checked)localStorage.setItem(CAMPUS_MODEL_KEY,"1");else localStorage.removeItem(CAMPUS_MODEL_KEY);}catch{}
  }
  function read(urls:string[],preview=false) {
    if(!results || loading)return;
    const canUseModel=modelAvailable && results.allowExternalModel===true;
    const question=query.trim()||searched||results.results.find(s=>s.url===urls[0])?.title||"校内资料";
    const input=CampusRead.safeParse({snapshot:results.snapshot,query:question,urls,...(!preview && canUseModel && allowModel ? {useModel:true} : {})});
    if(!input.success){setError("请输入 300 字以内的问题，并选择 1 至 "+SOURCE_BATCH_LIMIT+" 份资料。");return;}
    void request("read",input.data,raw=>{
      const brief=Brief.parse(raw);
      if(brief.reading?.campus?.snapshot!==input.data.snapshot || brief.choices.length!==urls.length ||
         !brief.choices.every((choice,i)=>choice.members[0]?.source.url===urls[i]))throw new Error("返回的资料与选择不一致。");
      if(!preview)return onOpen(brief);
      const s=brief.choices[0]!.members[0]!.source;
      onPreview({kind:"local",source:{...s,kind:"campus-local",characters:0},preview:true});
    });
  }
  return <Dialog open fullScreen={mobile} fullWidth maxWidth="sm" onClose={onClose} aria-labelledby="local-title">
    <DialogTitle id="local-title">校内资料</DialogTitle>
    <DialogContent dividers>
      <Stack spacing={1.5} sx={{pt:1.5}}>
        <Box component="form" onSubmit={e=>{e.preventDefault();search(query);}}>
          <Stack direction="row" spacing={1} sx={{alignItems:"flex-start"}}>
            <TextField size="small" fullWidth label="检索校内资料" autoFocus value={query} onChange={e=>setQuery(e.target.value)}
              slotProps={{htmlInput:{maxLength:300}}} placeholder="转专业、缓考、大学生研究计划"
              error={query.length>300} helperText={query.length>300?"请将检索词精简至 300 字以内。":undefined}/>
            <Button variant="contained" type="submit" disabled={loading||query.length>300}>搜索</Button>
          </Stack>
        </Box>
        <Typography component="p" variant="caption" sx={{color:"text.secondary"}}>
          {results && results.allowExternalModel!==true
            ? `USTC-Know 校内快照 · ${results.count} 份公开资料。${inTrial?'服务器检索与摘录':'当前历史校内语料仅获本机检索授权'}，不发给外部模型。`
            : modelAvailable && results?.allowExternalModel===true
              ? `USTC-Know 校内快照 · ${results.count} 份公开资料。默认摘录原文，不外发。`
              : `USTC-Know 校内快照${results?" · "+results.count+" 份公开资料":""}。检索和摘录不发给外部模型。`}
        </Typography>
        {modelAvailable && results?.allowExternalModel===true && <FormControlLabel sx={{m:0,alignItems:"flex-start"}}
          control={<Checkbox size="small" sx={{p:0.5,mt:"-2px"}} checked={allowModel} disabled={loading}
            onChange={e=>toggleModel(e.target.checked)}/>}
          label={<Typography variant="caption" color="text.secondary" sx={{display:"block"}}>
            {inTrial?"将问题和所选公开资料（每份前 16,000 字符）发给 Qoder 解读":"将问题和所选资料（每份前 16,000 字）发给已配置模型整理回答，记住偏好"}
          </Typography>}/>}
        {error && <Alert severity="warning">{error}</Alert>}
        {loading && <LinearProgress aria-label="正在读取本机索引"/>}
        {results && <>
          <Stack direction="row" sx={{alignItems:"baseline",justifyContent:"space-between",gap:1}}>
            <Typography variant="subtitle2" role="status">
              {searched?"找到 "+results.total+" 份资料":"最近发布"}
              {results.total>results.results.length?"，显示前 "+results.results.length+" 份":""}
            </Typography>
            {selected.length>0 && <Typography variant="caption" color="text.secondary">已选 {selected.length} / {SOURCE_BATCH_LIMIT}</Typography>}
          </Stack>
          {!results.total && <Typography variant="body2">校内快照中没有匹配项。可缩短关键词，或到学校官网核对。</Typography>}
          {results.results.length>0 && <SelectableDocumentList maxHeight={mobile?"none":"min(48vh,420px)"}>
            {results.results.map(r=>{
              const checked=selected.includes(r.url);
              return <SelectableDocumentRow
                key={r.providerResultId}
                checked={checked}
                disabled={loading||(!checked&&selected.length>=SOURCE_BATCH_LIMIT)}
                onToggle={()=>setSelected(checked?selected.filter(v=>v!==r.url):[...selected,r.url])}
                title={r.title}
                meta={r.author}
                date={r.publishedAt??"发布日期未知"}
                actions={<Button size="small" color="inherit" className="row-secondary-action" disabled={loading}
                  aria-label={"分析 "+r.title} onClick={()=>read([r.url])}>分析</Button>}
              />;
            })}
          </SelectableDocumentList>}
        </>}
      </Stack>
    </DialogContent>
    <DialogActions>
      <Button color="inherit" onClick={onClose}>返回</Button>
      {selected.length>0 && <Button variant="contained" disabled={loading} onClick={()=>read(selected)}>对照原文（{selected.length}/{SOURCE_BATCH_LIMIT}）</Button>}
    </DialogActions>
  </Dialog>;
}
