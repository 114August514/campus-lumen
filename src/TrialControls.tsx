import {useEffect,useState} from "react";
import LogoutRounded from "@mui/icons-material/LogoutRounded";
import QuestionAnswerOutlined from "@mui/icons-material/QuestionAnswerOutlined";
import {Button,IconButton,Tooltip,Typography,Snackbar} from "@mui/material";
import {Online} from "./Online";
import {apiFetch} from "./session";

export function TrialControls({query}:{query:string}){
  const [remaining,setRemaining]=useState<number>();
  const [failure,setFailure]=useState(false);
  const [ask,setAsk]=useState(false);
  useEffect(()=>{
    let ctl:AbortController;
    const update=()=>{
      ctl?.abort();ctl=new AbortController();
      void apiFetch("/api/health",{signal:ctl.signal}).then(r=>r.json()).then(v=>setRemaining(v.remaining)).catch(()=>{});
    };
    update();window.addEventListener("lumen-usage",update);
    return ()=>{ctl.abort();window.removeEventListener("lumen-usage",update)};
  },[]);
  async function logout(){
    try{
      const res=await apiFetch("/api/logout",{method:"POST",headers:{"Content-Type":"application/json"},body:"{}"});
      if(!res.ok)throw Error();
      try{localStorage.setItem("lumen-logout",String(Date.now()))}catch{}
      location.replace("/");
    }catch{setFailure(true)}
  }
  return <>
    <Tooltip title="试用额度每天 10 次，累计 70 次。深度研究按轮计，校内检索免费。">
      <Typography variant="caption" sx={{whiteSpace:"nowrap",color:"text.secondary"}}>剩余 {remaining??"—"} 次</Typography>
    </Tooltip>
    <Button size="small" onClick={()=>setAsk(true)} startIcon={<QuestionAnswerOutlined/>}
      sx={{minWidth:0,px:1,"@media(max-width:760px)":{"& .MuiButton-startIcon":{display:"none"}}}}>联网问答</Button>
    <Tooltip title="退出登录"><IconButton size="small" aria-label="退出登录" onClick={()=>void logout()}><LogoutRounded fontSize="small"/></IconButton></Tooltip>
    <Snackbar open={failure} onClose={()=>setFailure(false)} message="退出失败，请检查网络后重试。"/>
    {ask&&<Online answer initial={query} close={()=>setAsk(false)}/>}
  </>;
}
