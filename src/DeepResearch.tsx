import {useEffect,useRef,useState} from "react";
import {Alert,Box,Button,Dialog,DialogActions,DialogContent,DialogTitle,LinearProgress,MenuItem,
  Stack,TextField,Typography,useMediaQuery} from "@mui/material";
import {Investigation,ResearchUpdate,AuthorizedInvestigation} from "./investigation";
import {briefSources,type Brief} from "./brief";
import type {RequirementWorkspace} from "./useRequirementWorkspace";
import type {CandidateSource} from "./comparison";

export async function runInvestigation(input:Investigation,signal:AbortSignal,onUpdate:(v:ResearchUpdate)=>void) {
  const response=await fetch("/api/research/run",{method:"POST",signal,headers:{"content-type":"application/json"},
    body:JSON.stringify(AuthorizedInvestigation.parse({...input,approved:true}))});
  if (!response.ok||!response.body)throw new Error(response.status===503?"需要配置网页搜索和模型服务。":"请核对问题和检索范围。");
  const reader=response.body.pipeThrough(new TextDecoderStream()).getReader();
  let pending="";
  let done=false;
  function receive(line:string){
    if(!line.trim()||signal.aborted)return;
    const update=ResearchUpdate.parse(JSON.parse(line));
    if(update.kind==="error")throw new Error(update.message);
    if(update.kind==="result")done=true;
    onUpdate(update);
  }
  for(;;){
    const next=await reader.read();
    if(next.done)break;
    const lines=(pending+next.value).split("\n");
    pending=lines.pop()??"";
    lines.forEach(receive);
  }
  receive(pending);
  if(!done&&!signal.aborted)throw new Error("连接已中断，已完成的轮次仍可使用。");
}

export function DeepResearch({requirements:w,initial,save,onReady,onPreview,onBusy,profile}:{
  requirements:RequirementWorkspace;initial?:Investigation|undefined;profile:string;
  save:(state:Investigation|undefined)=>void;onReady:(b:Brief)=>void;
  onPreview:(s:CandidateSource)=>void;onBusy:(b:boolean)=>void;
}){
  const [state,setState]=useState(initial);
  const [draft,setDraft]=useState<Investigation>();
  const [running,setRunning]=useState(false);
  const [status,setStatus]=useState(initial?"已暂停，确认后继续":"");
  const [completed,setCompleted]=useState(false);
  const [error,setError]=useState("");
  const compact=useMediaQuery("(max-width:599px)");
  const active=useRef<AbortController|null>(null);
  useEffect(()=>()=>active.current?.abort(),[]);
  const suggested=w.proposal?.plan;
  function review(){
    setDraft(state??{
      plan:{goal:[w.context,profile,...w.confirmed.filter(r=>r.importance!=="unresolved").map(r=>r.description)].filter(Boolean).join("\n"),
        queries:[suggested?.publicQuery??"",suggested?.verifyQuery??""],pages:2},
      completed:[],amendment:"",
    });
  }
  function pause(){
    active.current?.abort();
    setRunning(false);onBusy(false);setStatus("已暂停，已完成的轮次会保留。");
  }
  async function start(input:Investigation){
    if(running)return;
    const controller=new AbortController();active.current=controller;
    setRunning(true);onBusy(true);setError("");setDraft(undefined);setCompleted(false);
    let latest=input;
    setState(latest);save(latest);setStatus("正在准备检索…");
    try{
      await runInvestigation(input,controller.signal,event=>{
        if(event.kind==="progress")setStatus(event.label);
        if(event.kind==="pass"){
          latest={...latest,completed:[...latest.completed,event.pass]};
          setState(latest);save(latest);setStatus("正在核对新资料…");
        }
        if(event.kind==="result"){
          const allowed=new Set(latest.completed.flatMap(r=>r.pages.map(p=>p.versionId)));
          if(!event.result.investigation||!briefSources(event.result).every(s=>allowed.has(s.member.source.versionId)))
            throw new Error("成果引用不属于本次研究。");
          setCompleted(true);setStatus("已生成深度研究简报");save(undefined);onReady(event.result);
        }
      });
    }catch(e){
      if(!controller.signal.aborted){
        setStatus("研究暂停");
        setError(e instanceof Error&&e.name==="Error"?e.message:"未收到可核验的结果，可确认后继续。");
      }
    }finally{if(!controller.signal.aborted){setRunning(false);onBusy(false);}}
  }
  const valid=draft&&Investigation.safeParse(draft).success&&draft.plan.goal.trim().length+draft.amendment.trim().length<=3999;
  const remaining=2-(draft?.completed.length??0);
  const previous=state?.completed??[];
  return <>
    <Stack spacing={1.5} className="investigation" sx={{minWidth:0,flexBasis:state?"100%":"auto"}}>
      {!state?<Button size="small" variant="contained" disabled={w.loading||!w.text.trim()} onClick={review} sx={{alignSelf:"flex-start"}}>深度研究</Button>:<>
        <Stack direction="row" useFlexGap sx={{flexWrap:"wrap",alignItems:"center",gap:1}}>
          <Typography variant="subtitle1" component="h2" role="status" sx={{flex:1}}>{status}</Typography>
          {running&&<Button variant="outlined" onClick={pause}>暂停并补充要求</Button>}
        </Stack>
        {running && <LinearProgress aria-label="深度研究进度"/>}
        {previous.map((r,i)=><Box key={i}>
          <Typography variant="subtitle2">第 {i+1} 轮　{r.query}</Typography>
          {r.gap && <Typography variant="body2" sx={{color:"text.secondary"}}>补查原因　{r.gap}</Typography>}
          {r.focus!==r.query && <Typography variant="body2">{r.focus}</Typography>}
          {r.pages.map(p=><Button key={p.versionId} size="small" onClick={()=>onPreview(p)}
            sx={{display:"block",maxWidth:"100%",textAlign:"left",overflowWrap:"anywhere"}}>{p.title}</Button>)}
          {!r.pages.length&&<Typography variant="body2">本轮没有获得新的可读网页。</Typography>}
          {r.skipped>0&&<Typography variant="caption">{r.skipped} 个网页未能获取。</Typography>}
        </Box>)}
        {error && <Alert severity="warning">{error}</Alert>}
        <Stack direction="row" sx={{gap:1,flexWrap:"wrap"}}>
          {!running && <>
            {!completed && <Button variant="contained" onClick={review}>调整并继续</Button>}
            <Button color="inherit" onClick={()=>{setState(undefined);save(undefined);setError("");}}>{completed?"收起过程":"结束本次研究"}</Button>
          </>}
        </Stack>
      </>}
    </Stack>
    {draft && <Dialog open fullScreen={compact} fullWidth maxWidth="sm" onClose={()=>setDraft(undefined)} aria-labelledby="deep-heading">
      <DialogTitle id="deep-heading">{state?"继续深度研究":"核对研究计划"}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2} sx={{pt:1}}>
          <TextField label="研究目标与背景（发给模型）" size="small" value={draft.plan.goal} multiline maxRows={5}
            onChange={e=>setDraft({...draft,plan:{...draft.plan,goal:e.target.value}})}/>
          {state&&<TextField label="补充要求（发给模型）" multiline maxRows={4} size="small" value={draft.amendment}
            slotProps={{htmlInput:{maxLength:1000}}} onChange={e=>setDraft({...draft,amendment:e.target.value})}/>}
          <Typography variant="body2">模型根据首轮资料找出缺口，再用第二条检索词补查。Exa 仅收到下列检索词和要读取的网址。</Typography>
          {draft.plan.queries.map((q,i)=><TextField key={i} size="small" multiline value={q} disabled={i<draft.completed.length}
            label={(i===0?"首轮检索":"交叉核查")+(i<draft.completed.length?"（已完成）":"")}
            slotProps={{htmlInput:{maxLength:300}}}
            onChange={e=>{const updated=structuredClone(draft);updated.plan.queries[i]=e.target.value;setDraft(updated);}}/>)}
          {!state&&<TextField select size="small" label="每轮最多读取" value={draft.plan.pages}
            onChange={e=>setDraft({...draft,plan:{...draft.plan,pages:Number(e.target.value)===1?1:2}})}>
            <MenuItem value={1}>1 个网页</MenuItem><MenuItem value={2}>2 个网页</MenuItem>
          </TextField>}
          <Stack spacing={0.75}>
            <Typography variant="subtitle2">本次最多检索 {remaining} 次，读取 {remaining*draft.plan.pages} 个新网页，调用模型 {remaining+1} 次。</Typography>
            <Typography variant="caption" sx={{color:"text.secondary"}}>
              只读取公开网页，每页最多发给模型 16,000 字符，快照保存在本机。不读取校内资料、项目文件或个人笔记。
            </Typography>
            <Typography variant="caption" sx={{color:"text.secondary"}}>暂停无法撤回已发出的请求。继续时可能重试未完成的步骤。</Typography>
          </Stack>
          {!valid && <Alert severity="info">请填写两个检索词（每条 2 至 300 字），目标与补充合计不超过 3,999 字。</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button color="inherit" onClick={()=>setDraft(undefined)}>返回</Button>
        <Button variant="contained" disabled={!valid} onClick={()=>void start(draft)}>{state?"确认并继续":"确认并开始研究"}</Button>
      </DialogActions>
    </Dialog>}
  </>;
}
