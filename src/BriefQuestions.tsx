import { useEffect, useRef, useState } from "react";
import { Alert, Box, Button, Divider, Stack, TextField, Typography } from "@mui/material";
import SendRounded from "@mui/icons-material/SendRounded";
import { Answer, BriefQuestion, briefSize, MAX_QUESTION_CHARS, validAnswer, type Brief, type Context } from "./brief";

export function BriefQuestions({brief,contexts,onAppend,onQuote}:{
  brief:Brief; contexts:Context[];
  onAppend:(turn:Brief["turns"][number])=>void; onQuote:(id:string)=>void;
}) {
  const [question,setQuestion]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const active=useRef<AbortController|null>(null);
  const end=useRef<HTMLDivElement|null>(null);
  const tooLong=briefSize(contexts)>MAX_QUESTION_CHARS;
  useEffect(()=>()=>active.current?.abort(),[]);
  useEffect(()=>{end.current?.scrollIntoView({block:"nearest"});},[brief.turns.length,busy,error]);
  function cancel() {
    active.current?.abort();
    setBusy(false);
    setError("已停止等待回答，问题已保留。");
  }
  async function ask() {
    const request=BriefQuestion.safeParse({question,contexts});
    if (!request.success || tooLong || busy || brief.turns.length>=30) return;
    const controller=new AbortController();
    active.current=controller;
    setBusy(true);
    setError("");
    try {
      const response=await fetch("/api/brief/ask",{method:"POST",headers:{"content-type":"application/json"},
        signal:controller.signal,body:JSON.stringify(request.data)});
      if (!response.ok) {
        const problem=await response.json().catch(()=>({})) as {code?:string};
        throw new Error(response.status===422?"所选引文已无法核对，请重新获取资料或取消勾选该来源。":
          response.status===503?"模型暂不可用。仍可阅读简报、查看原文和下载。":
          problem.code==="uncited"?"回答引用了未选资料，已拦截。请缩小问题范围后重试。":
          problem.code==="invalid-answer"?"回答结构不完整，请重试本次提问。":
          problem.code==="timeout"?"等待回答超时，可以重试本次提问。":"没有收到可核对的回答。请稍后重试。");
      }
      const answer=Answer.parse(await response.json());
      if (!validAnswer(answer,contexts)) throw new Error("回答引用了未选来源，请重试。");
      if (controller.signal.aborted) return;
      onAppend({question:request.data.question,answer});
      setQuestion("");
    } catch (e) {
      if (!controller.signal.aborted) setError(e instanceof Error && e.name==="Error" ? e.message:"请求未完成，请保留问题稍后重试。");
    } finally { if (!controller.signal.aborted) setBusy(false); }
  }
  return <>
    <Stack sx={{p:2,py:1.75}}>
      <Typography variant="subtitle1" component="h2">基于资料追问</Typography>
      <Typography variant="caption" color="text.secondary">范围限于勾选的 {contexts.length} 份证据</Typography>
    </Stack>
    <Divider/>
    <Stack spacing={2} sx={{flex:1,minHeight:0,overflowY:"auto",p:2}}>
      {!brief.turns.length && <>
        <Typography variant="body2">{brief.reading?"可以继续问引文里的细节，或修改问题重新阅读资料。":"把影响决定的问题问清楚。可以从这里开始。"}</Typography>
        {(brief.reading ? ["请用更简单的话解释这些规定。","哪些细节还没有原文依据？"] :
          ["哪些条件最值得先核实？","这些选择在时间和要求上有什么取舍？"]).map(q=>
          <Button key={q} size="small" variant="outlined" disabled={busy} sx={{textAlign:"left",justifyContent:"flex-start"}}
            onClick={()=>setQuestion(q)}>{q}</Button>)}
      </>}
      {brief.turns.map(({question,answer},i)=><Stack key={i} spacing={1}>
        <Typography sx={{p:1.5,bgcolor:"primary.light",borderRadius:1,alignSelf:"flex-end"}} variant="body2">{question}</Typography>
        <Typography variant="caption" color="text.secondary">模型解读</Typography>
        {answer.passages.map((p,j)=><Box key={j}>
          <Typography variant="body2">{p.text}</Typography>
          {p.references.map(id=><Button size="small" key={id} onClick={()=>onQuote(id)}>原文 {id}</Button>)}
        </Box>)}
        {answer.unanswered.map((text,j)=><Typography key={j} variant="body2" color="text.secondary">仍需核实 · {text}</Typography>)}
      </Stack>)}
      {busy && <Typography role="status" variant="body2">正在核对所选引文…</Typography>}
      {error && <Alert severity="warning">{error}</Alert>}
      <div ref={end}/>
    </Stack>
    <Divider/>
    <Stack spacing={1.2} sx={{p:2}}>
      {(!contexts.length || tooLong || brief.turns.length>=30) &&
        <Alert severity="info">{!contexts.length?"请在来源中勾选有引文的项目。":tooLong?"引文较多，请减少勾选的来源。":"这份简报已保存 30 次追问，请下载后新建简报。"}</Alert>}
      <TextField size="small" multiline maxRows={4} label="向所选资料提问" value={question} disabled={busy}
        onKeyDown={e=>{if(e.key==="Enter" && !e.shiftKey && !e.nativeEvent.isComposing){e.preventDefault();void ask();}}}
        onChange={e=>setQuestion(e.target.value)} slotProps={{htmlInput:{maxLength:1200}}}/>
      <Typography variant="caption" color="text.secondary">仅发送本次问题、所选资料名称及引文给模型。不会联网搜索，也不发送个人笔记。</Typography>
      {busy?<Button variant="outlined" onClick={cancel}>取消追问</Button>:
        <Button variant="contained" endIcon={<SendRounded/>} onClick={ask}
          disabled={!question.trim()||!contexts.length||tooLong||brief.turns.length>=30}>发送追问</Button>}
    </Stack>
  </>;
}
