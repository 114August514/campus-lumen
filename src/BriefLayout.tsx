import type { ReactNode } from "react";
import { Box, Paper, Tab, Tabs, useMediaQuery } from "@mui/material";

export type BriefPane="sources"|"brief"|"questions";
type Props={
  wide?:boolean;
  pane:BriefPane;
  setPane:(value:BriefPane)=>void;
  toolbar:ReactNode;
  panels:Record<BriefPane,ReactNode>;
};
const names:Record<BriefPane,string>={sources:"来源",brief:"简报",questions:"追问"};

export function BriefLayout({pane,setPane,toolbar,panels,wide=false}:Props) {
  const compact=useMediaQuery("(max-width:1023px)");
  const narrow=compact || wide;
  return <Box sx={{height:"100%",minHeight:0,display:"flex",flexDirection:"column",bgcolor:"background.default"}}>
    <Box sx={{px:narrow?1.5:3,pt:narrow?1:2}}>{toolbar}</Box>
    <Box sx={{p:narrow?1.5:3,pt:narrow?1:2,flex:1,minHeight:0,display:"flex",flexDirection:"column"}}>
      {compact && !wide && <Tabs variant="fullWidth" value={pane} onChange={(_,v:BriefPane)=>setPane(v)}
        aria-label="简报面板" sx={{mb:1}}>
        {Object.entries(names).map(([key,label])=><Tab key={key} value={key} label={label}/>)}
      </Tabs>}
      <Box sx={{display:"flex",flex:1,minHeight:0,gap:narrow?0:2}}>
        {(Object.keys(names) as BriefPane[]).map(key=>
          <Paper key={key} aria-label={names[key]} component="section" hidden={narrow && key!==pane}
            variant="outlined" sx={{display:narrow && key!==pane?"none":"flex",flexDirection:"column",
              overflow:"hidden",overflowWrap:"anywhere",minHeight:0,minWidth:0,
              flex:narrow || key==="brief"?"1 1 0":key==="sources"?"0 0 22%":"0 0 28%"}}>
            {panels[key]}
          </Paper>)}
      </Box>
    </Box>
  </Box>;
}
