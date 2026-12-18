import { useEffect, useRef, useState } from "react";
import { Alert, Box, Button, Divider, Stack, TextField, Typography } from "@mui/material";
import { IntentProposal, IntentRequest } from "./requirements";
import type { RequirementCheckpoint } from "./workspace-checkpoint";
import type { Requirement } from "./domain";

export function useRequirementWorkspace() {
  const [text, setText] = useState("");
  const [proposal, setProposal] = useState<IntentProposal | null>(null);
  const [confirmed, setConfirmed] = useState<Requirement[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [manual, setManual] = useState("");
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);

  function cancel() { active.current?.abort(); setLoading(false); }
  function reset() {
    cancel(); setText(""); setProposal(null); setConfirmed([]); setManual(""); setAnswers({}); setError("");
  }
  function editText(value: string) {
    cancel(); setText(value); setProposal(null); setAnswers({}); setError("");
  }
  async function generate(input = text) {
    const parsed = IntentRequest.safeParse({ text: input });
    if (!parsed.success) { setError("请输入 1–8000 字的需求描述。"); return; }
    cancel();
    setText(input);
    if (input !== text) { setProposal(null); setAnswers({}); }
    const controller = new AbortController();
    active.current = controller;
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/requirements/propose", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify(parsed.data), signal: controller.signal,
      });
      if (!response.ok) throw new Error(response.status === 503 ? "模型服务尚未配置，可直接手动添加条件。" : "需求理解未完成，请重试或手动添加条件。");
      const next = IntentProposal.parse(await response.json());
      if (next.suggestions.some(s => s.requirement.origin !== "inferred" || s.requirement.importance !== "unresolved"))
        throw new Error("模型返回了未确认的约束。");
      if (!controller.signal.aborted) { setProposal(next); setAnswers({}); }
    } catch (e) {
      if (!controller.signal.aborted) setError(e instanceof Error && e.name !== "ZodError" ? e.message : "需求建议格式异常。");
    } finally { if (!controller.signal.aborted) setLoading(false); }
  }
  function add(description: string, importance: Requirement["importance"], suggestionId?: string) {
    const trimmed = description.trim();
    if (!trimmed || trimmed.length > 500) return;
    setConfirmed(current => [...current.filter(r => r.description !== trimmed), {
      id: crypto.randomUUID(), description: trimmed, importance, origin: "user",
    }]);
    if (suggestionId) setProposal(current => current ? { ...current, suggestions: current.suggestions.filter(s => s.requirement.id !== suggestionId) } : null);
  }
  function addManual(importance: Requirement["importance"]) {
    add(manual, importance); setManual("");
  }
  function revise(id:string,description:string,importance:Requirement["importance"]) {
    const clean=description.trim();
    if (!clean || clean.length>500 || confirmed.some(r=>r.id!==id && r.description===clean)) return false;
    setConfirmed(items=>items.map(r=>r.id===id?{...r,description:clean,importance}:r));
    return true;
  }
  function remove(id: string) { setConfirmed(current => current.filter(r => r.id !== id)); }
  function applyAnswers() {
    if (!proposal) return;
    const additions = proposal.questions.flatMap((question, i) => answers[i]?.trim() ? ["问题：" + question + "\n回答：" + answers[i]!.trim()] : []);
    if (!additions.length) return;
    const next = [text, ...additions].join("\n\n");
    if (next.length > 8000) { setError("需求描述超过 8000 字，请精简。"); return; }
    editText(next);
  }
  function checkpoint(): RequirementCheckpoint { return {text, proposal, confirmed, manual, answers}; }
  function restore(value: RequirementCheckpoint) {
    cancel(); setText(value.text); setProposal(value.proposal); setConfirmed(value.confirmed);
    setManual(value.manual); setAnswers(value.answers); setError("");
  }
  return { checkpoint, restore, text, proposal, confirmed, loading, error, manual, answers, setManual, setAnswers, editText, generate, cancel, reset, add, addManual, revise, remove, applyAnswers };
}
export type RequirementWorkspace = ReturnType<typeof useRequirementWorkspace>;

const labels = { hard: "硬性条件", soft: "软性偏好", unresolved: "未知与冲突" } as const;

export function RequirementPanel({ workspace: w }: { workspace: RequirementWorkspace }) {
  const [allSuggestions,setAllSuggestions]=useState(false);
  const [editing,setEditing]=useState<Requirement>();
  const [duplicate,setDuplicate]=useState(false);
  return <Stack spacing={1.5} sx={{"& .MuiButton-sizeSmall":{px:0.75}}}>
    <TextField label="你的目标与条件" multiline minRows={2} maxRows={6} fullWidth size="small"
      value={w.text} onChange={event => w.editText(event.target.value)}
      slotProps={{ htmlInput: { maxLength: 8000 } }}
      placeholder="描述你想做什么、有什么限制或偏好" />
    <Typography variant="caption" color="text.secondary">生成建议时会把上面的文字发给模型。</Typography>
    {w.loading ? <Button variant="outlined" onClick={w.cancel}>取消需求理解</Button> :
      <Button variant="outlined" disabled={!w.text.trim()} onClick={() => w.generate()}>生成需求建议</Button>}
    {w.error && <Alert severity="warning">{w.error}</Alert>}
    {w.proposal && <>
      <Box component="details">
        <Typography component="summary" variant="body2" sx={{color:"text.secondary"}}>模型理解的目标</Typography>
        <Typography variant="body2" sx={{mt:0.75}}>{w.proposal.goal}</Typography>
      </Box>
      {w.proposal.suggestions.slice(0,allSuggestions?undefined:3).map(s => <Box key={s.requirement.id} sx={{pt:1.5,borderTop:1,borderColor:"divider"}}>
        <Typography variant="body2">{s.requirement.description}</Typography>
        <Typography variant="caption" sx={{color:"text.secondary"}}>{"待确认 · 建议"+labels[s.suggestedImportance]}</Typography>
        {s.userQuote && <Box component="details" sx={{mt:0.5,color:"text.secondary"}}>
          <Typography component="summary" variant="caption">核对原话</Typography>
          <Typography variant="body2">{s.userQuote}</Typography>
        </Box>}
        <Stack direction="row" useFlexGap sx={{ flexWrap: "wrap" }}>
          <Button size="small" onClick={() => w.add(s.requirement.description, "hard", s.requirement.id)}>确认为硬性</Button>
          <Button size="small" onClick={() => w.add(s.requirement.description, "soft", s.requirement.id)}>确认为偏好</Button>
          <Button size="small" onClick={() => w.add(s.requirement.description, "unresolved", s.requirement.id)}>保留未知</Button>
        </Stack>
      </Box>)}
      {w.proposal.suggestions.length>3 && <Button variant="text" aria-expanded={allSuggestions}
        onClick={()=>setAllSuggestions(open=>!open)}>{allSuggestions?"收起其他建议":"查看其余 "+(w.proposal.suggestions.length-3)+" 条建议"}</Button>}
      {w.proposal.questions.length > 0 && <Box>
        <Typography variant="subtitle2" sx={{ mb: 1 }}>补充信息（可选）</Typography>
        <Stack spacing={1}>
          {w.proposal.questions.map((q, i) => <Box key={i}>
            <Typography component="label" htmlFor={"clarification-" + i} variant="body2" sx={{ display: "block", mb: 0.5, overflowWrap: "anywhere" }}>{q}</Typography>
            <TextField id={"clarification-" + i} value={w.answers[i] ?? ""}
              onChange={event => w.setAnswers(prev => ({ ...prev, [i]: event.target.value }))}
              multiline size="small" fullWidth placeholder="可选回答" />
          </Box>)}
          <Button size="small" variant="outlined" disabled={!Object.values(w.answers).some(a => a.trim())} onClick={w.applyAnswers}>将回答补充到需求</Button>

        </Stack>
      </Box>}
      <Divider />
    </>}
    {(["hard", "soft", "unresolved"] as const).filter(importance=>w.confirmed.some(r=>r.importance===importance)).map(importance => <Box key={importance} sx={{py:0.5}}>
      <Typography className="requirement-title">{labels[importance]}</Typography>
      {w.confirmed.filter(r => r.importance === importance).map(r => editing?.id===r.id ?
        <Stack key={r.id} spacing={1} sx={{mt:1}}>
          <TextField autoFocus multiline size="small" label="修改条件" value={editing.description}
            slotProps={{htmlInput:{maxLength:500}}} onChange={e=>{setEditing({...editing,description:e.target.value});setDuplicate(false);}}/>
          <Stack direction="row" useFlexGap sx={{flexWrap:"wrap"}}>
            {(["hard","soft","unresolved"] as const).map(value=><Button key={value} size="small" aria-pressed={value===editing.importance}
              variant={value===editing.importance?"contained":"text"} onClick={()=>setEditing({...editing,importance:value})}>{labels[value]}</Button>)}
          </Stack>
          {duplicate && <Alert severity="warning">该条件已存在，请改用不同的描述。</Alert>}
          <Stack direction="row">
            <Button disabled={!editing.description.trim()} onClick={()=>{
              if (w.revise(r.id,editing.description,editing.importance)) setEditing(undefined);
              else setDuplicate(true);
            }}>保存修改</Button>
            <Button onClick={()=>setEditing(undefined)}>取消修改</Button>
          </Stack>
        </Stack> :
        <Stack key={r.id} sx={{mt:0.5}}>
        <Typography variant="body2" sx={{ overflowWrap: "anywhere" }}>{r.description}</Typography>
        <Stack direction="row">
          <Button size="small" aria-label={"编辑 "+r.description} onClick={()=>{setEditing(r);setDuplicate(false);}}>编辑</Button>
          <Button size="small" aria-label={"移除 " + r.description} onClick={() => w.remove(r.id)}>移除</Button>
        </Stack>
      </Stack>)}
    </Box>)}
    <TextField size="small" label="手动添加条件" value={w.manual} onChange={e => w.setManual(e.target.value)} slotProps={{ htmlInput: { maxLength: 500 } }} />
    <Stack direction="row" useFlexGap sx={{ flexWrap: "wrap" }}>
      <Button size="small" disabled={!w.manual.trim()} onClick={() => w.addManual("hard")}>添加硬性条件</Button>
      <Button size="small" disabled={!w.manual.trim()} onClick={() => w.addManual("soft")}>添加偏好</Button>
      <Button size="small" disabled={!w.manual.trim()} onClick={() => w.addManual("unresolved")}>添加未知</Button>
    </Stack>

  </Stack>;
}
