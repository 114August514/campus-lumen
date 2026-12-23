import { apiFetch } from "../../session";
import { useEffect, useRef, useState } from "react";
import { IntentProposal, IntentRequest } from "../../domain/requirements";
import type { RequirementCheckpoint } from "../../domain/workspace-checkpoint";
import type { Requirement } from "../../domain/evidence";

export type PropertyKind = Requirement["importance"] | "information";
export type PropertyEdit = {
  kind: PropertyKind;
  value: string;
  id?: string;
  suggestion?: string;
  infoIndex?: number;
};
export type Clarification = { question: string; answer: string };
export type DetailDraft = { text: string; background: string; clarifications: Clarification[] };

export function fullContext(
  { text, background, clarifications }: DetailDraft,
  information: string[],
) {
  return [
    text.trim(),
    background.trim() && !text.includes(background.trim()) ? "背景：" + background.trim() : "",
    ...information.filter((v) => !text.includes(v)).map((v) => "想了解：" + v),
    ...clarifications
      .filter((c) => c.answer.trim())
      .map((c) => "问题：" + c.question + "\n回答：" + c.answer.trim()),
  ]
    .filter(Boolean)
    .join("\n\n");
}

export function useRequirementWorkspace() {
  const [direct, setDirect] = useState(false);
  const [text, setText] = useState("");
  const [proposal, setProposal] = useState<IntentProposal | null>(null);
  const [confirmed, setConfirmed] = useState<Requirement[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [background, setBackground] = useState<string>();
  const [information, setInformation] = useState<string[]>();
  const [clarifications, setClarifications] = useState<Clarification[]>([]);
  const [editing, setEditing] = useState<PropertyEdit | null>(null);
  const [details, setDetails] = useState<DetailDraft | null>(null);
  const [legacyAnswers, setLegacyAnswers] = useState<Record<number, string>>({});
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  const profile = background ?? proposal?.background?.join("，") ?? "";
  const requested = information ?? proposal?.information ?? [];
  const pending = direct
    ? []
    : (proposal?.questions
        .filter((q) => !clarifications.some((a) => a.question === q))
        .slice(0, 1) ?? []);
  const context = fullContext(
    { text, background: background ?? "", clarifications },
    information ?? [],
  );

  function cancel() {
    active.current?.abort();
    setLoading(false);
  }
  function reset() {
    cancel();
    setDirect(false);
    setText("");
    setProposal(null);
    setConfirmed([]);
    setError("");
    setBackground(undefined);
    setInformation(undefined);
    setClarifications([]);
    setDetails(null);
    setEditing(null);
    setLegacyAnswers({});
  }
  function showDetails(initial?: string) {
    const extra =
      initial && text && text !== initial ? [{ question: "补充说明", answer: initial }] : [];
    setDetails({
      text: text || initial || "",
      background: profile,
      clarifications: [
        ...clarifications,
        ...extra,
        ...pending.map((q) => ({
          question: q,
          answer: legacyAnswers[proposal!.questions.indexOf(q)] ?? "",
        })),
      ],
    });
  }
  async function generate(input?: string, reviewedContext?: string, skip = direct) {
    const parsed = IntentRequest.safeParse({
      text: reviewedContext ?? input ?? context,
      ...(skip ? { direct: true } : {}),
    });
    if (!parsed.success) {
      setError("请将问题和补充内容控制在 8,000 字以内。");
      return;
    }
    cancel();
    if (input !== undefined) setText(input);
    setDirect(skip);
    const controller = new AbortController();
    active.current = controller;
    setLoading(true);
    setError("");
    try {
      const response = await apiFetch("/api/requirements/propose", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(parsed.data),
        signal: controller.signal,
      });
      if (response.status === 429)
        throw new Error((await response.json()).error || "额度不足或有任务正在运行。");
      if (!response.ok)
        throw new Error(
          response.status === 503
            ? "模型服务尚未配置，可手动添加条件。"
            : "整理失败，请重试或手动添加。",
        );
      const next = IntentProposal.parse(await response.json());
      if (
        next.suggestions.some(
          (s) => s.requirement.origin !== "inferred" || s.requirement.importance !== "unresolved",
        )
      )
        throw new Error("无法确认建议的来源，请重试。");
      if (!controller.signal.aborted) {
        setProposal(next);
        setLegacyAnswers({});
        return next;
      }
    } catch (e) {
      if (!controller.signal.aborted)
        setError(
          e instanceof Error && e.name === "Error" ? e.message : "无法读取建议，请稍后重试。",
        );
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }
  function applyDetails(value: DetailDraft) {
    cancel();
    if (value.text !== text) setProposal(null);
    setText(value.text.trim());
    if (value.background.trim() !== profile) setBackground(value.background.trim());
    const saved = value.clarifications.filter((c) => c.answer.trim());
    if (JSON.stringify(saved) !== JSON.stringify(clarifications))
      setProposal((old) => {
        if (!old) return old;
        const { plan: _discardedPlan, ...rest } = old;
        return rest;
      });
    setClarifications(saved);
    setLegacyAnswers({});
    setDetails(null);
    setError("");
  }
  function discardProperty(item: PropertyEdit) {
    if (item.id) setConfirmed((old) => old.filter((r) => r.id !== item.id));
    if (item.infoIndex !== undefined)
      setInformation(requested.filter((_, i) => i !== item.infoIndex));
    if (item.suggestion)
      setProposal((p) =>
        p
          ? { ...p, suggestions: p.suggestions.filter((s) => s.requirement.id !== item.suggestion) }
          : null,
      );
    setEditing(null);
  }
  function storeProperty(item: PropertyEdit) {
    const description = item.value.trim();
    const existing =
      confirmed.some((r) => r.id !== item.id && r.description === description) ||
      requested.some((v, i) => i !== item.infoIndex && v === description);
    if (!description || description.length > 500 || existing) return false;
    if (item.kind === "information") {
      if (item.id) setConfirmed((old) => old.filter((r) => r.id !== item.id));
      setInformation(
        item.infoIndex === undefined
          ? [...requested, description]
          : requested.map((v, i) => (i === item.infoIndex ? description : v)),
      );
    } else {
      const next: Requirement = {
        id: item.id ?? crypto.randomUUID(),
        description,
        importance: item.kind,
        origin: "user",
      };
      if (item.infoIndex !== undefined)
        setInformation(requested.filter((_, i) => i !== item.infoIndex));
      setConfirmed((old) =>
        item.id ? old.map((r) => (r.id === item.id ? next : r)) : [...old, next],
      );
    }
    if (item.suggestion)
      setProposal((p) =>
        p
          ? { ...p, suggestions: p.suggestions.filter((s) => s.requirement.id !== item.suggestion) }
          : null,
      );
    setEditing(null);
    return true;
  }
  function checkpoint(): RequirementCheckpoint {
    return {
      text,
      direct,
      proposal,
      confirmed,
      manual: "",
      answers: legacyAnswers,
      background,
      information,
      clarifications,
    };
  }
  function restore(value: RequirementCheckpoint) {
    reset();
    setDirect(value.direct ?? false);
    setText(value.text);
    setProposal(value.proposal);
    setConfirmed(value.confirmed);
    setBackground(value.background);
    setInformation(value.information);
    setClarifications(value.clarifications ?? []);
    setLegacyAnswers(value.answers);
    if (value.manual) setEditing({ value: value.manual, kind: "hard" });
  }
  return {
    checkpoint,
    restore,
    text,
    direct,
    context,
    proposal,
    confirmed,
    loading,
    error,
    generate,
    cancel,
    reset,
    profile,
    requested,
    clarifications,
    pending,
    details,
    showDetails,
    setDetails,
    applyDetails,
    editing,
    setEditing,
    discardProperty,
    storeProperty,
  };
}
export type RequirementWorkspace = ReturnType<typeof useRequirementWorkspace>;
