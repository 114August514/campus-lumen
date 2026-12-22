import {Virtuoso} from "react-virtuoso";
import { SOURCE_BATCH_LIMIT } from "./source-batch";
import {apiFetch,inTrial,metered} from "./session";
import {useEffect, useRef, useState} from "react";
import {Alert, Box, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle,
  FormControlLabel, LinearProgress, Stack, TextField, Typography, useMediaQuery} from "@mui/material";
import {CAMPUS_PAGE_SIZE, CampusRead, CampusResult} from "./campus";
import {Brief} from "./brief";
import type { SelectedSource } from "./SourceAnalysis";
import { SelectableDocumentRow } from "./SelectableDocumentRow";


export function CampusDialog({initial,saveDraft,saveError,modelAvailable=false,onClose,onOpen,onPreview}:{
  initial:string|Brief;saveDraft:(()=>void)|undefined;saveError:string;modelAvailable?:boolean;onClose:()=>void;onOpen:(brief:Brief)=>void;onPreview:(source:SelectedSource)=>void;
}) {
  const [dialog,setDialog]=useState<HTMLDivElement|null>(null);
  const [list,setList]=useState<HTMLDivElement|null>(null);
  const [query,setQuery]=useState(typeof initial==="string"?initial:initial.goal);
  const [results,setResults]=useState<CampusResult>();
  const [searched,setSearched]=useState("");
  const [selected,setSelected]=useState<string[]>([]);
  const [review,setReview]=useState<string[]>();
  const [permitted,setPermitted]=useState(false);
  const [error,setError]=useState("");
  const [pageError,setPageError]=useState("");
  const [loading,setLoading]=useState(false);
  const active=useRef<AbortController|null>(null);
  const mobile=useMediaQuery("(max-width:599px)");
  async function request(endpoint:string,body:unknown,success:(raw:unknown)=>void,fail=setError) {
    active.current?.abort();
    const ctl=new AbortController();
    active.current=ctl;
    setLoading(true);setError("");setPageError("");
    try {
      const r=await apiFetch("/api/campus/"+endpoint,{method:"POST",headers:{"content-type":"application/json"},
        body:JSON.stringify(body),signal:ctl.signal});
      if(r.status===429)throw new Error("已达到请求或额度上限，仍可使用校内摘录。");
      if(!r.ok)throw new Error(r.status===409?"公开资料版本已变化，请重新搜索。":"暂时无法读取校内资料，请重试。");
      const raw=await r.json();
      if (!ctl.signal.aborted) success(raw);
    } catch(e) {
      if(!ctl.signal.aborted)fail(e instanceof Error && e.name==="Error"?e.message:"没有收到可核对的资料。");
    } finally {if(!ctl.signal.aborted)setLoading(false);}
  }
  function search(input:string) {
    if(input.trim().length>300)return;
    const value=input.trim();
    setResults(undefined);setSelected([]);
    void request("search",{query:value},raw=>{setResults(CampusResult.parse(raw));setSearched(value);});
  }
  function loadMore(keyboard=false) {
    if(!results?.nextOffset||loading)return;
    const offset=results.nextOffset;
    void request("search",{query:searched,snapshot:results.snapshot,offset},raw=>{
      const page=CampusResult.parse(raw);
      if(page.snapshot!==results.snapshot)throw new Error("公开资料版本已变化，请重新搜索。");
      setResults({...page,allowExternalModel:results.allowExternalModel||page.allowExternalModel,results:[...results.results,...page.results]});
      if(keyboard)requestAnimationFrame(()=>{
        const row=list?.querySelector(`[data-index="${offset}"] .document-row`);
        row?.querySelector<HTMLElement>("input:enabled,button:enabled")?.focus({preventScroll:true});
        row?.scrollIntoView({block:"nearest"});
      });
    },setPageError);
  }
  function scroll(e:React.UIEvent<HTMLDivElement>){
    const el=e.currentTarget;
    if(!pageError && !error && query.trim()===searched && el.scrollTop>0 && el.scrollHeight-el.clientHeight-el.scrollTop<=2)loadMore();
  }
  useEffect(()=>{
    // Coalesce the development StrictMode mount/cleanup cycle before starting uv.
    const start=window.setTimeout(()=>{
      if(typeof initial==="string")return search(initial);
      const campus=initial.reading?.campus;
      if(!campus)return;
      const urls=initial.choices.map(c=>c.members[0]!.source.url);
      // Reload the exact selection, including later pages. Never restore a transfer grant.
      void request("search",{query:initial.goal,snapshot:campus.snapshot,selected:urls},raw=>{
        const data=CampusResult.parse(raw);
        if(data.snapshot!==campus.snapshot||data.results.length!==urls.length||
          data.results.some((r,i)=>r.url!==urls[i]||r.providerResultId!==campus.documents[i]?.documentId)){
          setError("所选资料已变化，请重新搜索。");return;
        }
        setResults(data);setSelected(urls);setSearched(initial.goal);
      });
    },0);
    return ()=>{window.clearTimeout(start);active.current?.abort();};
  },[initial]);
  const canAnalyze=(urls:string[])=>modelAvailable && results?.allowExternalModel===true &&
    urls.every(url=>results.results.some(r=>r.url===url&&r.allowExternalModel!==false));
  const questionFor=(urls:string[])=>query.trim()||searched||results?.results.find(s=>s.url===urls[0])?.title||"校内资料";
  function read(urls:string[],preview=false,useModel=false) {
    if(!results || loading)return;
    const question=questionFor(urls);
    const input=CampusRead.safeParse({snapshot:results.snapshot,query:question,urls,...(!preview && useModel && permitted && canAnalyze(urls) ? {useModel:true} : {})});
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
  function row(r:CampusResult["results"][number]){
    const checked=selected.includes(r.url);
    return <SelectableDocumentRow key={r.providerResultId}
      checked={checked} disabled={loading||(!checked&&selected.length>=SOURCE_BATCH_LIMIT)}
      onToggle={()=>setSelected(checked?selected.filter(v=>v!==r.url):[...selected,r.url])}
      title={r.title} meta={r.author} date={r.publishedAt??"发布日期未知"}
      onPreview={()=>read([r.url],true)} previewDisabled={loading}/>;
  }
  const parent=mobile?dialog:list;
  return <><Dialog open fullScreen={mobile} fullWidth maxWidth="sm" onClose={onClose} aria-labelledby="local-title">
    <DialogTitle id="local-title">校内资料</DialogTitle>
    <DialogContent dividers ref={setDialog} onScroll={mobile?scroll:undefined}>
      <Stack spacing={1.5} sx={{pt:1.5}}>
        <Box component="form" onSubmit={e=>{e.preventDefault();search(query);}}>
          <Stack direction="row" spacing={1} sx={{alignItems:"flex-start"}}>
            <TextField size="small" fullWidth label="检索校内资料" autoFocus value={query} onChange={e=>setQuery(e.target.value)}
              slotProps={{htmlInput:{maxLength:300}}}
              error={query.length>300} helperText={query.length>300?"请将检索词精简至 300 字以内。":undefined}/>
            <Button variant="contained" type="submit" disabled={loading||query.length>300}>搜索</Button>
          </Stack>
        </Box>
        {saveDraft && <Alert severity="info" action={<Button size="small" onClick={saveDraft}>保存当前成果</Button>}>
          {saveError||"当前成果未保存。"}
        </Alert>}
        {error && <Alert severity="warning">{error}</Alert>}
        {loading && <LinearProgress aria-label="正在查找校内资料"/>}
        {results && <>
          <Stack direction="row" sx={{alignItems:"baseline",justifyContent:"space-between",gap:1}}>
            <Typography variant="subtitle2" role="status">
              {searched?"":"最近发布 · "}{results.nextOffset?"已显示 "+results.results.length+" 份":"共 "+results.results.length+" 份资料"}
            </Typography>
            {selected.length>0 && <Typography variant="caption" color="text.secondary">已选 {selected.length} / {SOURCE_BATCH_LIMIT}</Typography>}
          </Stack>
          {!results.results.length && <Typography variant="body2">未找到相关资料，试试更短的关键词。</Typography>}
          {results.results.length>0 && <Box ref={setList} className="selectable-list" onScroll={mobile?undefined:scroll}
            sx={mobile?{}:{maxHeight:"min(48vh,420px)",overflowY:"auto",overscrollBehavior:"contain"}}>
            {results.nextOffset || results.results.length>CAMPUS_PAGE_SIZE ?
              parent && <Virtuoso customScrollParent={parent} data={results.results}
                minOverscanItemCount={CAMPUS_PAGE_SIZE} computeItemKey={(_,r)=>r.providerResultId}
                itemContent={(_,r)=>row(r)}/> : results.results.map(row)}
            {pageError && <Alert severity="warning">{pageError}</Alert>}
            {results.nextOffset ? <Button fullWidth disabled={loading} onClick={e=>query.trim()!==searched?search(query):loadMore(e.detail===0)}>
              {query.trim()!==searched?"搜索新关键词":pageError?"重试加载":"加载更多"}
            </Button> : results.results.length>CAMPUS_PAGE_SIZE && <Typography align="center" variant="body2" color="text.secondary" sx={{py:1}}>
              已显示全部 {results.results.length} 份资料
            </Typography>}
          </Box>}
        </>}
      </Stack>
    </DialogContent>
    <DialogActions>
      <Button color="inherit" onClick={onClose}>返回</Button>
      {selected.length>0 && canAnalyze(selected) && <Button disabled={loading} onClick={()=>{setPermitted(false);setReview(selected);}}>模型分析</Button>}
      {selected.length>0 && <Button variant="contained" disabled={loading} onClick={()=>read(selected)}>对照原文（{selected.length}/{SOURCE_BATCH_LIMIT}）</Button>}
    </DialogActions>
  </Dialog>
  {review && <Dialog open fullWidth maxWidth="xs" onClose={()=>setReview(undefined)} aria-labelledby="campus-confirm">
    <DialogTitle id="campus-confirm">分析所选资料</DialogTitle>
    <DialogContent dividers>
      <Stack spacing={1.5}>
        <Typography variant="body2">{questionFor(review)}</Typography>
        {review.map(url=><Typography variant="body2" key={url}>{results?.results.find(r=>r.url===url)?.title}</Typography>)}
        <Typography variant="body2">将问题、标题、获取时间和每份正文前 16,000 字符发给{inTrial?" Qoder"+(metered?"，扣 1 次额度":""):"外部模型"}。</Typography>
        <FormControlLabel control={<Checkbox checked={permitted} onChange={e=>setPermitted(e.target.checked)}/>}
          label="我确认来源允许本次外发，内容不含第三方隐私"/>
      </Stack>
    </DialogContent>
    <DialogActions>
      <Button color="inherit" onClick={()=>setReview(undefined)}>取消</Button>
      <Button onClick={()=>{setReview(undefined);read(review);}}>仅摘录原文</Button>
      <Button variant="contained" disabled={!permitted} onClick={()=>{setReview(undefined);read(review,false,true);}}>确认发送</Button>
    </DialogActions>
  </Dialog>}</>;
}
