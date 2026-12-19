import { useEffect, useRef, useState } from "react";
import { appendOpportunityPage, canGroupAliases, mentionKey, OpportunityResolution, resolutionMentions, type OpportunityCheckpoint,
  type OpportunityReview } from "./opportunities";

function toggle(keys: string[], key: string) {
  return keys.includes(key) ? keys.filter(k=>k!==key) : [...keys, key];
}

export function useOpportunityResolution() {
  const [value, setValue] = useState<OpportunityCheckpoint>();
  const [aliasKeys, setAliasKeys] = useState<string[]>([]);
  const [loading,setLoading] = useState(false);
  const [error,setError] = useState("");
  const [open,setOpen] = useState(false);
  const active = useRef<AbortController|null>(null);
  useEffect(()=>()=>active.current?.abort(),[]);

  function restore(saved?: OpportunityCheckpoint) {
    active.current?.abort();
    setLoading(false);
    setValue(saved);
    setAliasKeys([]);
    setError("");
    setOpen(false);
  }
  function cancel() {
    active.current?.abort();
    setLoading(false);
    setError("已取消本次识别；此前结果仍保留。");
  }
  async function run(versionIds:string[], cursor?: number) {
    if (!versionIds.length || versionIds.length > 4) return;
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    setLoading(true);
    setError("");
    setOpen(true);
    try {
      const response = await fetch("/api/opportunities/resolve",{
        method:"POST", headers:{"content-type":"application/json"}, signal:controller.signal,
        body:JSON.stringify({versionIds, cursor}),
      });
      if (response.status===503) {
        setError("该正文需要配置模型才能识别。此前结果仍保留。");
        return;
      }
      if (!response.ok) throw new Error("HTTP "+response.status);
      const parsed = OpportunityResolution.parse(await response.json());
      if (JSON.stringify(parsed.versionIds)!==JSON.stringify(versionIds)) throw new Error("Source mismatch");
      if (controller.signal.aborted) return;
      if (cursor && value) setValue(appendOpportunityPage(value,parsed));
      else {
        if (value && parsed.sources.every(s=>s.state==="failed")) throw new Error("Resolution failed");
        setValue({resolution:parsed,reviews:{}});
      }
      setAliasKeys([]);
    } catch {
      if (!controller.signal.aborted) setError("机会识别失败；此前结果仍保留，可重试。");
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }

  const proposals = value?.resolution.proposals ?? [];
  const linked = new Set(value?.aliases?.flat());
  const selected = (value ? resolutionMentions(value.resolution) : []).filter(m=>aliasKeys.includes(mentionKey(m)));
  const canLink = canGroupAliases(selected);
  function review(id:string, decision:OpportunityReview|null) {
    if (!value || !proposals.some(p=>p.id===id && p.status==="possible-match" &&
        !p.mentions.some(m=>linked.has(mentionKey(m))))) return;
    const reviews = {...value.reviews};
    if (decision===null) delete reviews[id];
    else reviews[id] = decision;
    setValue({...value,reviews});
    setAliasKeys([]);
  }
  function link() {
    if (!value || !canLink) return;
    setValue({...value,aliases:[...(value.aliases??[]),selected.map(mentionKey)]});
    setAliasKeys([]);
  }
  function unlink(id: string) {
    if (value) setValue({...value,aliases:(value.aliases??[]).filter(keys=>!keys.includes(id))});
  }
  function accept(id: string) {
    if (value) setValue({...value,accepted:toggle(value.accepted??[],id)});
  }
  return {
    result:value?.resolution, value, review, checkpoint:()=>value, restore, loading, error, open, setOpen, run, cancel,
    reset:()=>restore(), linked, aliasKeys, selectAlias:(id:string)=>setAliasKeys(toggle(aliasKeys,id)),
    canLink, link, unlink, accept,
  };
}
export type OpportunityWorkspace = ReturnType<typeof useOpportunityResolution>;
