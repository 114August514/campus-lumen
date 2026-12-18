import {useEffect,useRef,useState} from "react";
import {Alert,Box,Button,Checkbox,Dialog,DialogActions,DialogContent,DialogTitle,IconButton,LinearProgress,ListItemButton,
  Stack,TextField,Typography,useMediaQuery} from "@mui/material";
import DeleteOutlineRounded from "@mui/icons-material/DeleteOutlineRounded";
import UploadFileRounded from "@mui/icons-material/UploadFileRounded";
import {fileKey,fileOrigin,localFiles,ProjectFile} from "./project-files";
import {Brief} from "./brief";
import type {SelectedSource} from "./SourceAnalysis";

export function ProjectFiles({project,initial,onClose,onPreview,onReady}:{
  project:string;initial:string;onClose:()=>void;onPreview:(s:SelectedSource)=>void;onReady:(b:Brief)=>void;
}){
  const [files,setFiles]=useState(()=>{try{return localFiles(project);}catch{return null;}});
  const [ids,setIds]=useState<string[]>([]);
  const [question,setQuestion]=useState(initial);
  const [busy,setBusy]=useState("");
  const [error,setError]=useState("");
  const mobile=useMediaQuery("(max-width:599px)");
  const input=useRef<HTMLInputElement>(null);
  const abort=useRef<AbortController|null>(null);
  useEffect(()=>()=>abort.current?.abort(),[]);
  function replace(next:ProjectFile[]){
    localStorage.setItem(fileKey(project),JSON.stringify(next));setFiles(next);
  }
  async function run(label:string,work:(signal:AbortSignal)=>Promise<void>){
    if(busy)return;
    const controller=new AbortController();abort.current=controller;
    setBusy(label);setError("");
    try{await work(controller.signal);}
    catch(e){if(!controller.signal.aborted)setError(e instanceof DOMException && e.name==="QuotaExceededError"?
      "本机空间不足，文件未保存。可先移除不需要的文件。":"未能完成本机读取，请检查格式或改用可复制文字的文件。");}
    finally{if(!controller.signal.aborted)setBusy("");}
  }
  function upload(file:File){
    if(!files)return;
    if(file.size>10*1024*1024){setError("文件超过 10 MB。");return;}
    void run("正在本机解析文件",async signal=>{
      const body=new FormData();body.set("file",file);
      const r=await fetch("/api/files/parse",{method:"POST",signal,body});
      if(!r.ok)throw new Error();
      const item=ProjectFile.parse(await r.json());
      signal.throwIfAborted();
      replace([item,...files.filter(v=>v.versionId!==item.versionId)]);
      setIds(old=>[...new Set([item.versionId,...old])].slice(0,4));
    });
  }
  function read(){
    if(!files||!ids.length||!question.trim())return;
    const selected=files.filter(f=>ids.includes(f.versionId));
    void run("正在查找相关原句",async signal=>{
      const r=await fetch("/api/files/read",{method:"POST",signal,headers:{"content-type":"application/json"},
        body:JSON.stringify({files:selected,question})});
      if(!r.ok)throw new Error();
      const result=Brief.parse(await r.json());
      if(!result.reading?.files||result.choices.length!==selected.length ||
        !result.choices.every((c,i)=>c.members[0]?.source.versionId===selected[i]?.versionId))throw new Error();
      signal.throwIfAborted();onReady(result);
    });
  }
  return <Dialog open maxWidth="sm" fullWidth fullScreen={mobile} onClose={onClose} aria-labelledby="files-title">
    <DialogTitle id="files-title">项目文件</DialogTitle>
    <DialogContent dividers>
      <Stack spacing={2}>
        <Typography variant="body2">文件由本机服务解析，提取的文字只保存在这个浏览器的当前项目，不发送给模型或搜索服务。</Typography>
        <input ref={input} type="file" hidden accept=".txt,.md,.csv,.pdf,.docx,.xlsx,.pptx" aria-label="选择项目文件"
          onChange={event=>{const file=event.target.files?.[0];if(file)upload(file);event.target.value="";}}/>
        <Stack direction="row" sx={{gap:1,alignItems:"center",flexWrap:"wrap"}}>
          <Button variant="outlined" disabled={!!busy||!files} startIcon={<UploadFileRounded/>} onClick={()=>input.current?.click()}>导入文件</Button>
          <Typography variant="caption" sx={{color:"text.secondary"}}>PDF、DOCX、XLSX、PPTX、TXT、MD、CSV，最大 10 MB</Typography>
        </Stack>
        {!files && <Alert severity="warning">无法读取此项目的文件，未覆盖原记录。</Alert>}
        {files && files.length>0 && <Box>
          {files.map(file=><Stack key={file.versionId} className="document-row" direction="row">
            <Checkbox checked={ids.includes(file.versionId)} disabled={!!busy||(!ids.includes(file.versionId)&&ids.length>=4)}
              slotProps={{input:{"aria-label":"选择 "+file.title}}}
              onChange={()=>setIds(old=>old.includes(file.versionId)?old.filter(v=>v!==file.versionId):[...old,file.versionId])}/>
            <ListItemButton className="document-title" onClick={()=>onPreview({kind:"local",preview:true,fileText:file.text,
              source:{...file,url:fileOrigin(file.versionId),kind:"project-file",characters:file.text.length}})}>
              <span className="clamp-two">{file.title}</span>
              <span className="row-hint">{file.acquiredAt.slice(0,10)} 导入　{file.text.length} 字符　{file.status==="partial"?"部分解析":"已解析"}</span>
            </ListItemButton>
            <IconButton size="small" aria-label={"移除文件 "+file.title} disabled={!!busy} onClick={()=>{
              if(!window.confirm("移除项目文件后，已保存的摘录仍保留，但不能再定位原文。确认移除吗？"))return;
              try{replace(files.filter(f=>f!==file));setIds(old=>old.filter(id=>id!==file.versionId));}catch{setError("未移除文件，请检查存储。");}
            }}><DeleteOutlineRounded fontSize="small"/></IconButton>
          </Stack>)}
        </Box>}
        {busy && <><LinearProgress/><Typography variant="body2" role="status">{busy}…</Typography></>}
        {error && <Alert severity="warning">{error}</Alert>}
        <TextField label="在所选文件中查找" size="small" value={question} onChange={e=>setQuestion(e.target.value)}
          slotProps={{htmlInput:{maxLength:300}}} placeholder="例如，报名截止时间" helperText="最多选择 4 份文件，根据关键词定位原句。"/>
      </Stack>
    </DialogContent>
    <DialogActions>
      <Button onClick={onClose} color="inherit">{busy?"停止并返回":"返回"}</Button>
      <Button variant="contained" disabled={!ids.length||!question.trim()||question.length>300||!!busy} onClick={read}>查看相关摘录</Button>
    </DialogActions>
  </Dialog>;
}
