import { useEffect, useRef } from "react";
import { Box, Button, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from "@mui/material";
import OpenInFullRounded from "@mui/icons-material/OpenInFullRounded";
import CloseFullscreenRounded from "@mui/icons-material/CloseFullscreenRounded";
import { briefSources, choiceStatus, referenceId, statusColors, statusLabels, type Brief } from "./brief";

export function Citations({refs,onQuote}:{refs:string[];onQuote:(id:string)=>void}) {
  return <Box component="span" sx={{display:"inline",ml:0.25}}>
    {refs.map(ref=>{
      const id=ref.slice(1);
      return <Button key={ref} size="small" aria-label={"核查引文 "+id}
        onClick={()=>onQuote(id)}
        sx={{minWidth:{xs:32,sm:22},minHeight:{xs:30,sm:20},px:0.5,py:0,mx:0.2,lineHeight:1.2,color:"primary.dark",
          bgcolor:"primary.light",fontSize:"0.75rem",borderRadius:"4px",fontWeight:500,verticalAlign:"1px",fontVariantNumeric:"tabular-nums"}}>{id}</Button>;
    })}
  </Box>;
}

export function DecisionTable({brief,wide,toggle,onQuote}:{
  brief:Brief;wide:boolean;toggle?:()=>void;onQuote:(id:string)=>void;
}) {
  const table=useRef<HTMLDivElement>(null);
  useEffect(()=>{if(wide)table.current?.focus();},[wide]);
  const sources=briefSources(brief);
  const columns=brief.reading?.comparison?.columns??brief.choices;
  const rows=(brief.reading?.comparison??brief.synthesis)?.table.map(row=>({
    label:row.label,
    cells:row.cells.map(cell=>cell?{...cell,color:undefined as string|undefined}:null),
  }))??brief.requirements.map((r,i)=>({
    label:r.description,cells:brief.choices.map(c=>{
      const st=choiceStatus(c,i);
      return {
        text:statusLabels[st],
        color:statusColors[st],
        refs:c.members.flatMap(m=>{
          const s=sources.find(x=>x.member===m)!;
          return (m.findings[i]?.evidence??[]).map(e=>"E"+referenceId(s,e));
        }),
      };
    }),
  }));
  return <Box>
    <Stack direction="row" sx={{alignItems:"center",justifyContent:"space-between",gap:1,mb:1}}>
      <Typography component="h2" variant="h4">横向比较</Typography>
      {toggle && <Button size="small" startIcon={wide?<CloseFullscreenRounded/>:<OpenInFullRounded/>}
        onClick={toggle} aria-pressed={wide}>{wide?"收起表格":"展开表格"}</Button>}
    </Stack>
    <TableContainer ref={table} tabIndex={0} aria-label="横向比较，左右滚动查看候选" sx={{maxHeight:wide?"calc(100dvh - 180px)":520,border:1,
      borderColor:"divider",borderRadius:0.75,overscrollBehavior:"contain",scrollPaddingInlineStart:148,scrollPaddingBlockStart:48}}>
      <Table stickyHeader aria-label="候选横向比较" sx={{tableLayout:"fixed",minWidth:148+columns.length*185,
        "& .MuiTableCell-root":{p:wide?{xs:1.25,md:2}:1.5,verticalAlign:"top",overflowWrap:"anywhere"},
        "& .MuiTableCell-root:not(:last-of-type)":{borderRight:1,borderColor:"divider"},
        "& .MuiTableCell-root.dimension":{position:"sticky",left:0,bgcolor:"background.paper",zIndex:1,width:148,fontWeight:600},
        "& .MuiTableCell-head":{bgcolor:"background.default",color:"text.primary",fontWeight:600},
        "& thead .MuiTableCell-root.dimension":{bgcolor:"background.default",zIndex:3}}}>
        <TableHead><TableRow>
          <TableCell className="dimension" scope="col">比较维度</TableCell>
          {columns.map((c,i)=><TableCell key={i} scope="col">{c.name}</TableCell>)}
        </TableRow></TableHead>
        <TableBody>{rows.map((row,i)=><TableRow key={i}>
          <TableCell className="dimension" component="th" scope="row">{row.label}</TableCell>
          {row.cells.map((cell,j)=><TableCell key={j}>
            {cell ? <><Box component="span" sx={cell.color?{color:cell.color,fontWeight:600}:undefined}>{cell.text}</Box> <Citations refs={cell.refs} onQuote={onQuote}/></> :
              <Box component="span" color="text.secondary">待核验</Box>}
          </TableCell>)}
        </TableRow>)}</TableBody>
      </Table>
    </TableContainer>

  </Box>;
}
