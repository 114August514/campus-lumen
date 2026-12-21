import {publicLink} from "./public-link";
import {apiFetch,inTrial} from "./session";
import {useEffect,useRef,useState} from "react";
import {Alert,Autocomplete,Box,Button,Checkbox,Dialog,DialogActions,DialogContent,DialogTitle,Divider,
  FormControlLabel,LinearProgress,MenuItem,Stack,Tab,Tabs,TextField,Typography,useMediaQuery} from "@mui/material";
import {directPages,personalResults,personalSiteFor,personalSites,type PersonalResults} from "./channels";
import type {SelectedSource} from "./SourceAnalysis";
import {ReadingDraft} from "./research";
import {CandidateSource} from "./comparison";

function message(code:string){
  switch(code){
    case "NEED_LOGIN":return "请先在本机 Agent Reach 登录该平台，再自行发起查询。";
    case "NEED_SETUP":return "本机工具尚未就绪，请检查 Agent Reach 专用浏览器。";
    case "RATE_LIMITED":case "PLATFORM_BLOCKED":return "平台限制了这次访问，已停止。";
    case "NOT_FOUND":return "未找到可读取的内容。";
    case "TIMEOUT":return "本次查询超时，已停止等待。";
    default:return "未读到内容，请检查登录和访问权限。";
  }
}

export function SourceLookup({personal,render,links,waiting,onClose,onOpen}:{
  links:boolean;waiting:string|null;personal:boolean;render:boolean;onClose:()=>void;onOpen:(source:SelectedSource)=>void;
}){
  const mobile=useMediaQuery("(max-width:599px)");
  const [address,setAddress]=useState(waiting??"");
  const [gated,setGated]=useState(waiting);
  const [login,setLogin]=useState<"check"|"required"|"opened">("check");
  const [privateMode,setPrivate]=useState(false);
  const [source,setSource]=useState<typeof directPages[number]|null>(null);
  const [site,setSite]=useState(personalSites[0]!);
  const [query,setQuery]=useState("");
  const [detail,setDetail]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [review,setReview]=useState<{id:string;original:string}>();
  const [excerpt,setExcerpt]=useState("");
  const [question,setQuestion]=useState("");
  const [permitted,setPermitted]=useState(false);
  const [answer,setAnswer]=useState<ReturnType<typeof ReadingDraft.parse>>();
  const [results,setResults]=useState<PersonalResults>();
  const active=useRef<AbortController|null>(null);
  useEffect(()=>()=>active.current?.abort(),[]);
  function clear(){
    setGated(null);setLogin("check");setResults(undefined);setError("");setAnswer(undefined);setReview(undefined);setQuestion("");setExcerpt("");setPermitted(false);
  }
  function reset(){
    clear();setAddress("");setDetail(false);setQuery("");setSource(null);
  }
  function close(){active.current?.abort();onClose()}
  const url=source?.url??(links?publicLink(address):undefined);
  const adapter=gated&&personal&&!new URL(gated).search?personalSiteFor(gated):undefined;
  const valid=privateMode?query.trim().length>=2&&!query.trim().startsWith("-"):!!url;
  async function resume(){
    if(!gated||!adapter||busy)return;
    const ctl=new AbortController();active.current=ctl;
    setBusy(true);setError("");
    try{
      const r=await apiFetch("/api/channels/personal",{method:"POST",signal:ctl.signal,credentials:"omit",cache:"no-store",
        headers:{"Content-Type":"application/json","X-Lumen-Intent":"reviewed"},
        body:JSON.stringify({site:adapter.id,approved:true,url:gated,detail:true,login:login==="required"})});
      const data=await r.json();
      if(ctl.signal.aborted)return;
      if(data.error==="NEED_LOGIN"){setLogin("required");return;}
      if(!r.ok){setLogin("check");setError(data.error==="NEED_SETUP"?"此渠道无法在这里打开登录窗口，请先在本机 Agent Reach 完成登录。":message(data.error));return;}
      if(data.opened){setLogin("opened");return;}
      const output=personalResults.parse(data);
      if(output.site!==adapter.id||output.items[0]?.url!==gated)throw Error();
      setSite(adapter);setDetail(true);setResults(output);setGated(null);
    }catch{if(!ctl.signal.aborted){setLogin("check");setError("当前渠道未能读取此链接。");}}
    finally{if(!ctl.signal.aborted)setBusy(false);}
  }
  useEffect(()=>{
    if(login!=="opened"||busy||!gated)return;
    const resumeOnReturn=()=>{void resume();};
    window.addEventListener("focus",resumeOnReturn,{once:true});
    return ()=>window.removeEventListener("focus",resumeOnReturn);
  },[login,busy,gated]);
  async function run(){
    if(!valid||busy)return;
    clear();setBusy(true);
    const ctl=new AbortController();active.current=ctl;
    try{
      const res=await apiFetch("/api/channels/"+(privateMode?"personal":"public"),{
        method:"POST",signal:ctl.signal,cache:"no-store",credentials:"omit",
        headers:{"Content-Type":"application/json","X-Lumen-Intent":"reviewed"},
        body:JSON.stringify(privateMode?{approved:true,site:site.id,query:query.trim(),detail}:{approved:true,url}),
      });
      const data=await res.json();
      if(ctl.signal.aborted)return;
      if(!privateMode && data.error==="AUTH_REQUIRED" && url){setGated(url);return;}
      if(!res.ok){setError(privateMode?message(data.error):data.error==="BLOCKED"?"网页限制访问、发生跳转或格式暂不支持。请核对最终网址。":"未能读取正文，请检查网址或稍后重试。");return}
      if(privateMode){
        const output=personalResults.parse(data);
        if(output.site!==site.id)throw new Error();
        setResults(output);
      }else{
        const saved=CandidateSource.parse(data);
        if(saved.url!==url)throw new Error();
        onOpen({kind:"local",preview:true,source:{...saved,kind:"public-discovery",characters:data.characters}});
      }
    }catch{if(!ctl.signal.aborted)setError("本次读取未完成，请检查本机服务。")}
    finally{if(!ctl.signal.aborted)setBusy(false)}
  }
  async function analyze(){
    if(!review||busy||!permitted)return;
    const ctl=new AbortController();active.current=ctl;
    setReview(undefined);setBusy(true);setError("");
    try{
      const response=await apiFetch("/api/channels/personal/analyze",{
        method:"POST",signal:ctl.signal,cache:"no-store",credentials:"omit",
        headers:{"Content-Type":"application/json","X-Lumen-Intent":"reviewed"},
        body:JSON.stringify({reviewId:review.id,original:review.original,excerpt,question,useModel:true,permissionConfirmed:true}),
      });
      if(!response.ok)throw new Error();
      const value=ReadingDraft.parse(await response.json());
      if(!ctl.signal.aborted)setAnswer(value);
    }catch{if(!ctl.signal.aborted)setError("未获得可核对的回答。请重新查询后再授权。");}
    finally{if(!ctl.signal.aborted)setBusy(false);}
  }
  return <><Dialog open fullWidth fullScreen={mobile} maxWidth="sm" onClose={close} aria-labelledby="lookup-title">
    <DialogTitle id="lookup-title">查找来源</DialogTitle>
    {personal&&<Tabs variant="fullWidth" value={Number(privateMode)} aria-label="来源范围"
      onChange={(_,i)=>{reset();setPrivate(i===1)}}>
      <Tab disabled={busy} label="公开资料"/><Tab disabled={busy} label="个人渠道"/>
    </Tabs>}
    <DialogContent dividers>
      <Stack spacing={2} sx={{pt:1}}>
        {!privateMode?<Autocomplete freeSolo={links} inputValue={address}
          onInputChange={(_,value,reason)=>{if(reason==="input"||reason==="clear"){clear();setAddress(value);setSource(null);}}}
          options={directPages.filter(entry=>!entry.render||render)} disabled={busy} value={source}
          getOptionKey={entry=>typeof entry==="string"?entry:entry.url} getOptionLabel={entry=>typeof entry==="string"?entry:entry.name}
          onChange={(_,entry)=>{clear();setSource(typeof entry==="string"?null:entry);setAddress(typeof entry==="string"?entry:entry?.name??"")}}
          noOptionsText="没有匹配的公开入口" clearText="清除" openText="查看入口" closeText="收起"
          renderInput={params=><TextField {...params} label={links?"公开网址或站点名称":"可直接读取的网页"} size="small"
            helperText={source?.url??(links&&address&&!url?"请输入不含登录信息的公开 HTTPS 网址，或选择推荐站点。":undefined)}/>}/>:<>
          <TextField select size="small" label="平台" value={site.id} disabled={busy}
            onChange={e=>{reset();setSite(personalSites.find(s=>s.id===e.target.value)!)}}
            helperText={site.topic+" · "+(site.adapter==="opencli"?"OpenCLI":"Agent Reach")+
              (site.verified?"":" · 待实测")}>
            {personalSites.map(s=><MenuItem key={s.id} value={s.id}>{s.name}</MenuItem>)}
          </TextField>
          <TextField size="small" label="站内检索词" value={query} disabled={busy} autoComplete="off"
            slotProps={{htmlInput:{maxLength:120}}} onChange={e=>{clear();setQuery(e.target.value)}}/>
          {site.detail&&<FormControlLabel label={"同时读取首条"+site.detail+"（最多 2,400 字符）"}
            control={<Checkbox checked={detail} disabled={busy} onChange={e=>{clear();setDetail(e.target.checked)}}/>}/>}
        </>}
        {gated&&<Box>
          <Typography variant="body2">{adapter?login==="check"?"此页需要账号，可授权本机工具读取这一页。":login==="required"?"本机会话不可用，请在个人浏览器中登录。":"请在打开的本机窗口完成登录，之后继续读取。":"此页需要账号，当前环境未接入该站的个人登录。可在原站自行查看。"}</Typography>
          {adapter?<Button disabled={busy} onClick={resume}>{login==="check"?"授权本机读取":login==="required"?"登录并继续":"我已登录，继续"}</Button>:
            <Button component="a" href={gated} target="_blank" rel="noreferrer noopener">访问原站</Button>}
          <Button onClick={close}>跳过此来源</Button>
        </Box>}
        {!gated&&!results&&<Typography variant="body2" sx={{color:"text.secondary"}}>
          {privateMode?"本机查询"+site.name+"，最多 3 条。不入库，关闭即清空。模型分析需另行确认。":
            <>{links?"网址将交给 Vlab 匿名读取":source?.render?"匿名浏览器读取本页可见正文":"仅读取所选网页"}，不调用模型。{inTrial?"存入当前账号的服务器资料库，扣 1 次额度。":"保存到本机资料库。"}</>}
        </Typography>}
        {busy&&<><LinearProgress/><Typography role="status" variant="body2">正在读取…</Typography></>}
        {error&&<Alert severity="warning">{error}</Alert>}
        {results&&<Stack spacing={1.5} divider={<Divider/>}>
          <Typography variant="caption" sx={{color:"text.secondary"}} role="status">
            {results.items.length?site.name+" · "+new Date(results.checkedAt).toLocaleString("zh-CN")+" 查询 · 线索待核实":"未取得可展示的结果。"}
          </Typography>
          {results.items.map((item,i)=><Box key={i}>
            <Typography variant="subtitle2">{item.title}</Typography>
            <Typography variant="caption" sx={{color:"text.secondary"}}>
              {item.date||"发布时间未知"} · {item.excerpt?site.detail+"摘录":"仅列表"}
            </Typography>
            {item.excerpt&&<Typography variant="body2" sx={{whiteSpace:"pre-wrap",mt:1}}>{item.excerpt}</Typography>}
            {i===0&&detail&&!item.excerpt&&<Typography variant="body2">{item.error?message(item.error):"未取得首条详情。"}</Typography>}
            {item.url&&<Button size="small" href={item.url} target="_blank" rel="noreferrer noopener">访问原站</Button>}
            {item.reviewId&&item.excerpt&&!answer&&!error&&<Button size="small" disabled={busy} onClick={()=>{
              setReview({id:item.reviewId!,original:item.excerpt!});setExcerpt(item.excerpt!);setQuestion("");setPermitted(false);
            }}>分析这段摘录</Button>}
            {item.reviewId&&answer&&<Stack spacing={1}>
              {answer.passages.map((p,j)=><Box key={j}>
                <Typography variant="body2">{p.text}</Typography>
                {p.citations.map((ref,k)=><Typography component="blockquote" className="excerpt" key={k}>{ref.quote}</Typography>)}
              </Box>)}
              {answer.unanswered.map((q,j)=><Typography variant="body2" key={j}>{q}</Typography>)}
            </Stack>}
          </Box>)}
        </Stack>}
      </Stack>
    </DialogContent>
    <DialogActions>
      <Button color="inherit" onClick={close}>{busy?"停止并关闭":"关闭"}</Button>
      {!gated&&(privateMode||!results)&&<Button variant="contained" disabled={busy||!valid} onClick={()=>void run()}>
        {privateMode?"授权本次查询":"保存并查看原文"}
      </Button>}
    </DialogActions>
  </Dialog>
  {review&&<Dialog open fullWidth maxWidth="xs" onClose={()=>setReview(undefined)} aria-labelledby="excerpt-review">
    <DialogTitle id="excerpt-review">分析这段摘录</DialogTitle>
    <DialogContent dividers>
      <Stack spacing={2} sx={{pt:1}}>
        <TextField label="问题" value={question} onChange={e=>{setQuestion(e.target.value);setPermitted(false);}}
          size="small" slotProps={{htmlInput:{maxLength:300}}}/>
        <TextField label="发给外部模型的摘录" multiline minRows={2} maxRows={6} value={excerpt}
          onChange={e=>{setExcerpt(e.target.value);setPermitted(false);}} error={!review.original.includes(excerpt.trim())}
          helperText="可删去首尾内容，只保留一段连续原文。模型只收到问题和这段文字。"/>
        <FormControlLabel control={<Checkbox checked={permitted} onChange={e=>setPermitted(e.target.checked)}/>}
          label="我有权阅读和外发这段内容，且不含第三方隐私或登录信息"/>
      </Stack>
    </DialogContent>
    <DialogActions>
      <Button color="inherit" onClick={()=>setReview(undefined)}>取消</Button>
      <Button variant="contained" disabled={!permitted||!excerpt.trim()||!review.original.includes(excerpt.trim())||question.trim().length<2}
        onClick={analyze}>确认发送</Button>
    </DialogActions>
  </Dialog>}</>;
}
