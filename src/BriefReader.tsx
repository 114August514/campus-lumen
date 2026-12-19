import { Citations } from "./DecisionTable";
import { AuthorControls, DecisionContent } from "./BriefAuthor";
import { useMemo, useState } from "react";
import { Alert, Box, Button, Checkbox, Chip, Dialog, Divider, FormControlLabel, IconButton,
  Stack, TextField, Tooltip, Typography } from "@mui/material";
import ArrowBackRounded from "@mui/icons-material/ArrowBackRounded";
import DownloadRounded from "@mui/icons-material/DownloadRounded";
import BookmarkBorderRounded from "@mui/icons-material/BookmarkBorderRounded";
import { BriefLayout, type BriefPane } from "./BriefLayout";
import { BriefQuestions } from "./BriefQuestions";
import { briefSources, briefType, choiceStatus, importanceLabels, nextSteps, referenceId, statusLabels,
  type Brief, type BriefSource } from "./brief";
import { downloadBrief } from "./brief-file";
import type { BriefWorkspace } from "./useBrief";
import type { CandidateSource } from "./comparison";
import type { Evidence } from "./domain";

type Open=(source:CandidateSource,evidence?:Evidence)=>void;
const tone={met:"success",violated:"warning",conflicting:"error",unknown:"default"} as const;

function Sources({sources,selected,toggle,onOpen}:{
  sources:BriefSource[];selected:number[];toggle:(id:number)=>void;onOpen:Open;
}) {
  return <>
    <Stack sx={{p:2,py:1.75}}>
      <Typography component="h2" variant="subtitle1">引用来源</Typography>
      <Typography variant="caption" color="text.secondary">勾选范围只影响下一次追问</Typography>
    </Stack>
    <Divider/>
    <Box sx={{overflowY:"auto",flex:1,minHeight:0}}>
      {sources.map(({number,member,name,context,quotes})=><Box key={number}>
        <Stack spacing={0.75} sx={{p:2}}>
          <Stack direction="row" spacing={1} sx={{alignItems:"flex-start"}}>
            <Checkbox size="small" sx={{p:0.25}} checked={selected.includes(number)} disabled={!context}
              onChange={()=>toggle(number)} slotProps={{input:{"aria-label":"追问包含来源 "+number}}}/>
            <Typography variant="body2" sx={{fontWeight:600}}>{number}. {name}</Typography>
          </Stack>
          {name!==member.source.title && <Typography variant="body2">{member.source.title}</Typography>}
          <Typography variant="caption" color="text.secondary">
            {member.source.acquiredAt.slice(0,10)} 获取 · {quotes.length} 条引文
          </Typography>
          <Stack direction="row" useFlexGap sx={{flexWrap:"wrap"}}>
            <Button size="small" onClick={()=>onOpen(member.source)}>查看快照</Button>
            <Button component="a" size="small" href={member.source.url} target="_blank" rel="noopener noreferrer">访问原站</Button>
          </Stack>
          {quotes.length>0 && <Box component="details">
            <Typography component="summary" variant="body2" color="primary.dark" sx={{cursor:"pointer"}}>查看引文范围</Typography>
            {quotes.map(q=><Box key={q.id} sx={{mt:1}}>
              <Typography variant="body2" sx={{whiteSpace:"pre-wrap"}}>{q.evidence.quote}</Typography>
              <Button size="small" onClick={()=>onOpen(member.source,q.evidence)}>定位原文 {q.id}</Button>
            </Box>)}
          </Box>}
        </Stack>
        <Divider/>
      </Box>)}
    </Box>
  </>;
}

function Reading({brief,sources,update,onOpen,wide,toggle,locate,search}:{
  wide:boolean;toggle:()=>void;locate:(id:string)=>void;search:(query:string)=>void;
  brief:Brief;sources:BriefSource[];update:BriefWorkspace["update"];onOpen:Open;
}) {
  if (brief.reading) {
    const {answer,format}=brief.reading;
    return <Stack component="article" spacing={2.25} sx={{p:{xs:2,sm:3},overflowY:"auto",minHeight:0}}>
      <Box>
        <Typography component="h1" variant="h3" sx={{lineHeight:1.5,whiteSpace:"pre-wrap"}}>{brief.goal}</Typography>
        <Typography color="text.secondary" variant="body2" sx={{mt:0.75}}>
          {brief.createdAt.slice(0,10)} · 根据 {sources.length} 份公开快照整理 · 点编号核对原文
        </Typography>
      </Box>
      {brief.openQuestions.map(q=><Alert key={q} severity="warning">{q}</Alert>)}
      {sources.some(s=>s.member.incomplete) && <Alert severity="info">
        来源 {sources.filter(s=>s.member.incomplete).map(s=>s.number).join("、")} 仅读取前 16,000 个字符。后文可能包含其他条件。
      </Alert>}
      {!answer.passages.length && <Typography>所选资料还不足以回答这个问题。</Typography>}
      {answer.passages.map((p,i)=><Stack direction="row" key={i} spacing={1} sx={{alignItems:"flex-start"}}>
        {format==="checklist" && <Checkbox checked={brief.completed.includes(i)} sx={{p:0.25}}
          slotProps={{input:{"aria-label":"完成步骤 "+(i+1)}}}
          onChange={()=>update({completed:brief.completed.includes(i)?brief.completed.filter(x=>x!==i):[...brief.completed,i]})}/>}
        {format==="digest" && <Typography color="primary.main" sx={{minWidth:20,fontWeight:650}}>{i+1}.</Typography>}
        <Typography component="div" sx={{whiteSpace:"pre-wrap",lineHeight:1.85,fontSize:"1rem",minWidth:0}}>
          {p.text} <Citations refs={p.references.map(id=>"E"+id)} onQuote={locate}/>
        </Typography>
      </Stack>)}
      {answer.unanswered.length>0 && <Stack spacing={1}>
        <Typography variant="h4" component="h2">还需核实</Typography>
        {answer.unanswered.map((q,i)=><Box key={i}>
          <Typography>{q}</Typography>
          <Button size="small" onClick={()=>search(q)}>检查并补查公开来源</Button>
        </Box>)}
      </Stack>}
      <Divider/>
      <TextField label="我的笔记" multiline minRows={2} value={brief.note} onChange={e=>update({note:e.target.value})}
        slotProps={{htmlInput:{maxLength:4000}}} helperText="只保存在本机，下载文件会包含笔记。"/>
    </Stack>;
  }
  const steps=nextSteps(brief);
  const partial=sources.some(s=>s.member.incomplete);
  const differences=brief.requirements.filter((_,i)=>new Set(brief.choices.map(c=>choiceStatus(c,i))).size>1);
  const subtitle=brief.choices.length===1?"按已确认的条件核对这个选择。":differences.length?
    "先看判断有差异的条件 · "+differences.map(r=>r.description).join("、"):"各候选的判断相同，可逐项查看证据与待核查事项。";
  return <Stack component="article" spacing={2} sx={{px:{xs:2,sm:3},py:2.5,overflowY:"auto",minHeight:0}}>
    <Box>
      <Typography component="h1" variant="h3" sx={{lineHeight:1.45}}>
        {brief.goal.trim().split("\n")[0] || (brief.mode==="source"?"资料比较":"我的机会选择")}
      </Typography>
      {brief.goal.includes("\n") && <Box component="details" sx={{mt:1}}>
        <Typography component="summary" variant="body2" color="primary.dark" sx={{cursor:"pointer"}}>查看完整需求与补充回答</Typography>
        <Typography variant="body2" sx={{whiteSpace:"pre-wrap",my:1}}>{brief.goal}</Typography>
      </Box>}
      <Typography variant="body2" color="text.secondary" sx={{mt:0.75}}>
        {brief.createdAt.slice(0,10)} 生成 · {brief.choices.length} 个候选 · {brief.mode==="source"?"整份资料比较":"逐个机会评估"}
      </Typography>
    </Box>
    {partial && <Alert severity="info">部分资料读取或评估尚未完成。以下保留已有结果，未完成项仍需核实。</Alert>}
    {!brief.synthesis && <AuthorControls brief={brief} update={update}/>}
    <DecisionContent brief={brief} onQuote={locate} wide={wide} toggle={toggle} update={update} search={search}/>
    <Divider/>
    <Typography component="h2" variant="h4">逐项评估依据</Typography>
    {!brief.synthesis && <Typography variant="body1">{subtitle}</Typography>}
    <Typography variant="body2" color="text.secondary">
      以下是生成时的模型判断。选择原文编号可回到保存的快照，当前开放状态以发布方为准。
    </Typography>
    {brief.requirements.map((r,i)=><Box key={r.id}>
      <Divider sx={{mb:2}}/>
      <Stack direction="row" spacing={1} sx={{alignItems:"baseline"}}>
        <Chip size="small" variant="outlined" label={importanceLabels[r.importance]}/>
        <Typography component="h2" variant="subtitle1">{r.description}</Typography>
      </Stack>
      {brief.choices.map((choice,j)=>{
        const status=choiceStatus(choice,i);
        return <Stack key={j} spacing={0.5} sx={{mt:1.5}}>
          <Stack direction="row" spacing={1} sx={{alignItems:"flex-start"}}>
            <Chip size="small" color={tone[status]} label={statusLabels[status]} variant="outlined"/>
            <Typography variant="body2" sx={{fontWeight:600}}>{choice.name}</Typography>
          </Stack>
          {choice.members.map(m=>{
            const source=sources.find(s=>s.member===m)!;
            const f=m.findings[i];
            return <Box key={source.number} sx={{pl:1.5,borderLeft:"2px solid",borderColor:"divider"}}>
              <Typography variant="body2">
                {choice.members.length>1 && "来源 "+source.number+" · "+statusLabels[f?.status??"unknown"]+"　"}
                {f?.reason??"这份来源的评估尚未完成。"}
              </Typography>
              {f?.evidence.map(e=><Button size="small" key={e.start+"-"+e.end} onClick={()=>onOpen(m.source,e)}>
                原文 {referenceId(source,e)}
              </Button>)}
            </Box>;
          })}
        </Stack>;
      })}
    </Box>)}
    <Divider/>
    {!brief.synthesis && <Box>
      <Typography component="h2" variant="subtitle1">核查清单</Typography>
      {steps.map((text,i)=><Box key={i}><FormControlLabel control={<Checkbox checked={brief.completed.includes(i)} size="small"
        onChange={()=>update({completed:brief.completed.includes(i)?brief.completed.filter(x=>x!==i):[...brief.completed,i]})}/>}
        label={<Typography variant="body2">{text}</Typography>}/></Box>)}
    </Box>}
    <TextField label="我的决定与下一步" placeholder="例如，先向主办方确认资格，再决定是否准备材料。" multiline
      minRows={2} value={brief.note} onChange={e=>update({note:e.target.value})}
      slotProps={{htmlInput:{maxLength:4000}}} helperText="个人笔记只保存在本机，下载文件时会一并包含。"/>
  </Stack>;
}

export function BriefReader({brief,w,onOpen,onAdjust,onSearch}:{
  onSearch:(query:string)=>void;
  brief:Brief;w:BriefWorkspace;onOpen:Open;onAdjust:()=>void;
}) {
  const [wide,setWide]=useState(false);
  const [pane,setPane]=useState<BriefPane>("brief");
  const sources=useMemo(()=>briefSources(brief),[brief]);
  const [selected,setSelected]=useState(()=>sources.filter(s=>s.context).map(s=>s.number));
  const contexts=sources.flatMap(s=>selected.includes(s.number)&&s.context?[s.context]:[]);
  function locate(id:string) {
    for (const s of sources) {
      const quote=s.quotes.find(q=>q.id===id);
      if (quote) return onOpen(s.member.source,quote.evidence);
    }
  }
  const close=()=>w.setOpen(false);
  return <Dialog fullScreen open onClose={close} aria-labelledby="brief-heading">
    <BriefLayout wide={wide} pane={pane} setPane={setPane} toolbar={<>
      <Stack direction="row" sx={{alignItems:"center",gap:0.75,flexWrap:"wrap"}}>
        <Tooltip title="返回任务"><IconButton aria-label="返回任务" onClick={close}><ArrowBackRounded/></IconButton></Tooltip>
        <Typography id="brief-heading" variant="h4" component="h2" sx={{flex:1}}>{briefType(brief)}</Typography>
        <Typography role="status" variant="caption" color="text.secondary">{w.dirty?"未保存":"已存本机"}</Typography>
        <Tooltip title="下载 Markdown 文件"><IconButton aria-label={brief.reading?"下载成果":"下载简报"} onClick={()=>downloadBrief(brief)}><DownloadRounded/></IconButton></Tooltip>
        <Button variant="contained" size="small" onClick={w.save} disabled={!w.dirty}>{brief.reading?"保存成果":"保存简报"}</Button>
      </Stack>
      <Stack direction="row" sx={{alignItems:"center",pl:{xs:0,sm:1},justifyContent:"space-between"}}>
        <Typography variant="caption" color="text.secondary">保存到此浏览器，下载可带走引文和笔记。</Typography>
        <Button size="small" sx={{flexShrink:0}} onClick={()=>{close();onAdjust();}}>{brief.reading?"修改问题和来源":"调整需求"}</Button>
      </Stack>
      {w.error && <Alert severity="warning">{w.error}</Alert>}
    </>} panels={{
      sources:<Sources sources={sources} selected={selected} onOpen={onOpen}
        toggle={n=>setSelected(old=>old.includes(n)?old.filter(i=>i!==n):[...old,n])}/>,
      brief:<Reading brief={brief} sources={sources} update={w.update} onOpen={onOpen} wide={wide}
        toggle={()=>{setPane("brief");setWide(!wide);}} locate={locate}
        search={query=>{close();onSearch(query);}}/>,
      questions:<BriefQuestions brief={brief} contexts={contexts} onQuote={locate}
        onAppend={turn=>w.update({turns:[...brief.turns,turn]})}/>,
    }}/>
  </Dialog>;
}

export function BriefLibrary({w,onRead}: {w:BriefWorkspace;onRead:()=>void}) {
  return <Stack spacing={1}>
    <Typography variant="subtitle1" component="h2">研究成果</Typography>
    <Button variant="outlined" onClick={onRead}>根据资料生成答复、要点或清单</Button>
    {w.error && <Alert severity="warning">{w.error}</Alert>}
    {w.canOpportunity && <Button variant="contained" onClick={()=>w.create("opportunity")}>从机会评估生成简报</Button>}
    {w.canSource && <Button variant="outlined" onClick={()=>w.create("source")}>从资料对比生成简报</Button>}
    {!w.canOpportunity && !w.canSource && <Typography variant="body2">需要决策简报时，在「比较」中选取资料并核对条件。</Typography>}
    {w.active && w.dirty && <Button variant="text" onClick={()=>w.show(w.active!)}>继续编辑未保存的{briefType(w.active)}</Button>}
    <Divider/>
    <Typography variant="subtitle2">本浏览器已保存</Typography>
    {!w.library && <Alert severity="warning">暂时无法读取简报。浏览器存储可能不可用。</Alert>}
    {w.library?.length===0 && <Typography variant="body2" color="text.secondary">还没有保存的成果。</Typography>}
    {w.library?.map(brief=><Box key={brief.id} sx={{pb:1,borderBottom:1,borderColor:"divider"}}>
      <Button startIcon={<BookmarkBorderRounded/>} sx={{textAlign:"left",justifyContent:"flex-start",overflowWrap:"anywhere"}}
        onClick={()=>w.show(brief)}>{brief.goal.slice(0,80)||brief.choices[0]?.name}</Button>
      <Stack direction="row" sx={{alignItems:"center",justifyContent:"space-between"}}>
        <Typography variant="caption">{brief.createdAt.slice(0,10)} · {briefType(brief)}</Typography>
        <Button size="small" onClick={()=>w.remove(brief)}>删除</Button>
      </Stack>
    </Box>)}
  </Stack>;
}
