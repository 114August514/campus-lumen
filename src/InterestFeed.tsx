import {useEffect,useState} from "react";
import {Box,Button,Chip,ListItemButton,Stack,Typography} from "@mui/material";
import {CampusResult} from "./campus";
import {SelectableDocumentList} from "./SelectableDocumentRow";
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
  return <Box component="section" aria-label="关注主题的校内资料" className="interest-feed">
    <Stack direction="row" sx={{alignItems:"center",justifyContent:"space-between",mb:1}}>
      <Typography variant="subtitle1" component="h2">关注的校内资料</Typography>
      <Button size="small" color="secondary" onClick={edit}>调整关注</Button>
    </Stack>
    {matches.length>0 && <SelectableDocumentList>
      {matches.map(({topic,data})=>{
        const first=data?.results[0];
        return <ListItemButton className="interest-match" key={topic} onClick={()=>open(topic)}>
          <Box className="interest-meta">
            <Chip size="small" label={topic} sx={{bgcolor:"primary.light",color:"primary.dark",fontWeight:600,height:22}}/>
            <span>{data?data.total+" 份资料":"暂不可用，重试"}</span>
            {first && (first.publishedAt?<time dateTime={first.publishedAt} className="meta-date">{first.publishedAt}</time>:<span className="meta-date">发布日期未知</span>)}
          </Box>
          {first && <Typography variant="body2" className="clamp-two" sx={{fontWeight:500,color:"text.primary"}}>{first.title}</Typography>}
          {data && !data.total && <Typography variant="body2" color="text.secondary">暂无匹配，试试更短的关键词。</Typography>}
        </ListItemButton>;
      })}
    </SelectableDocumentList>}
    {matches.length<topics.length && <Typography role="status" variant="body2" sx={{mt:1,color:"text.secondary"}}>正在查找校内资料…</Typography>}
    <Typography variant="caption" component="p" sx={{color:"text.secondary",mt:1}}>来自本机快照，最新安排请核对原站。</Typography>
  </Box>;
}
