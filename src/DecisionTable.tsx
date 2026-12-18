import { Box, Button, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from "@mui/material";
import OpenInFullRounded from "@mui/icons-material/OpenInFullRounded";
import CloseFullscreenRounded from "@mui/icons-material/CloseFullscreenRounded";
import { briefSources, choiceStatus, referenceId, statusLabels, type Brief } from "./brief";

export function Citations({refs,onQuote}:{refs:string[];onQuote:(id:string)=>void}) {
  return <Box component="span" sx={{display:"inline",ml:0.25}}>
    {refs.map(ref=>{
      const id=ref.slice(1);
      return <Button key={ref} size="small" aria-label={"核查引文 "+id}
        onClick={()=>onQuote(id)}
        sx={{minWidth:32,minHeight:30,px:0.65,py:0,mx:0.25,lineHeight:1.25,color:"primary.dark",
          bgcolor:"primary.light",fontSize:"0.79rem",fontVariantNumeric:"tabular-nums"}}>{id}</Button>;
    })}
  </Box>;
}

export function DecisionTable({brief,wide,toggle,onQuote}:{
  brief:Brief;wide:boolean;toggle?:()=>void;onQuote:(id:string)=>void;
}) {
  const sources=briefSources(brief);
  const rows=brief.synthesis?.table??brief.requirements.map((r,i)=>({
    label:r.description,cells:brief.choices.map(c=>({
      text:statusLabels[choiceStatus(c,i)],
      refs:c.members.flatMap(m=>{
        const s=sources.find(x=>x.member===m)!;
        return (m.findings[i]?.evidence??[]).map(e=>"E"+referenceId(s,e));
      }),
    })),
  }));
  return <Box>
    <Stack direction="row" sx={{alignItems:"center",justifyContent:"space-between",gap:1,mb:1}}>
      <Typography component="h2" variant="h4">横向比较</Typography>
      {toggle && <Button size="small" startIcon={wide?<CloseFullscreenRounded/>:<OpenInFullRounded/>}
        onClick={toggle} aria-pressed={wide}>{wide?"收起表格":"展开表格"}</Button>}
    </Stack>
    <TableContainer tabIndex={0} aria-label="横向比较，左右滚动查看候选" sx={{maxHeight:wide?"60vh":440,border:1,
      borderColor:"divider",borderRadius:0.75,overscrollBehavior:"contain",scrollPaddingInlineStart:108}}>
      <Table stickyHeader aria-label="候选横向比较" sx={{tableLayout:"fixed",minWidth:106+brief.choices.length*165,
        "& .MuiTableCell-root":{p:wide?2:1.4,fontSize:"0.875rem",lineHeight:1.65,verticalAlign:"top",overflowWrap:"anywhere"},
        "& .MuiTableCell-root:first-child":{position:"sticky",left:0,bgcolor:"background.paper",zIndex:1,width:106,fontWeight:600},
        "& .MuiTableCell-head":{bgcolor:"primary.light",color:"primary.dark",fontWeight:650},
        "& thead .MuiTableCell-root:first-child":{bgcolor:"primary.light",zIndex:3}}}>
        <TableHead><TableRow>
          <TableCell scope="col">比较维度</TableCell>
          {brief.choices.map((c,i)=><TableCell key={i} scope="col">{c.name}</TableCell>)}
        </TableRow></TableHead>
        <TableBody>{rows.map((row,i)=><TableRow key={i}>
          <TableCell component="th" scope="row">{row.label}</TableCell>
          {row.cells.map((cell,j)=><TableCell key={j}>
            {cell ? <>{cell.text} <Citations refs={cell.refs} onQuote={onQuote}/></> :
              <Box component="span" color="text.secondary">待核验</Box>}
          </TableCell>)}
        </TableRow>)}</TableBody>
      </Table>
    </TableContainer>
    <Typography variant="caption" color="text.secondary">数字链接到对应原文。表格较宽时可以左右滚动。</Typography>
  </Box>;
}
