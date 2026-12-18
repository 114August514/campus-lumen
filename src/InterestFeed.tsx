import {useEffect,useState} from "react";
import {Box,Button,ListItemButton,Stack,Typography} from "@mui/material";
import {CampusResult} from "./campus";
type Match={topic:string;data?:CampusResult};
export function InterestFeed({topics,open,edit}:{topics:string[];open:(q:string)=>void;edit:()=>void}){
  const [matches,setMatches]=useState<Match[]>([]);
  useEffect(()=>{
    const active=new AbortController();
    async function load(){
      setMatches([]);
      for(const topic of topics){
        if(active.signal.aborted)return;
        try{
          const r=await fetch("/api/campus/search",{method:"POST",headers:{"content-type":"application/json"},
            signal:active.signal,body:JSON.stringify({query:topic,limit:3})});
          const data=CampusResult.parse(await r.json());
          if(!active.signal.aborted)setMatches(prev=>[...prev,{topic,data}]);
        }catch{if(!active.signal.aborted)setMatches(prev=>[...prev,{topic}]);}
      }
    }
    const timer=window.setTimeout(()=>void load(),0);
    return ()=>{window.clearTimeout(timer);active.abort();};
  },[topics]);
  return <Box component="section" aria-label="关注主题的校内资料" sx={{mt:3}}>
    <Stack direction="row" sx={{alignItems:"center",justifyContent:"space-between"}}>
      <Typography variant="subtitle1" component="h2">关注主题的校内资料</Typography>
      <Button size="small" color="inherit" onClick={edit}>调整关注</Button>
    </Stack>
    {matches.map(({topic,data})=><ListItemButton className="document-title" key={topic} onClick={()=>open(topic)}
      sx={{py:1.5,borderTop:1,borderColor:"divider",display:"block"}}>
      <Typography variant="caption" sx={{color:"text.secondary"}}>{topic}　{data?data.total+" 份相关资料":"暂不可用，点击重试"}</Typography>
      {data?.results[0] && <Typography variant="body2">{data.results[0].title}　{data.results[0].publishedAt??"日期未知"}</Typography>}
      {data && !data.total && <Typography variant="body2">本机索引暂无匹配，试试更短的词。</Typography>}
    </ListItemButton>)}
    {matches.length<topics.length && <Typography role="status" variant="body2">正在查找相关公开资料…</Typography>}
    <Typography variant="caption" sx={{color:"text.secondary"}}>来自本机已采集的版本。历史结果不代表当前开放。</Typography>
  </Box>;
}
