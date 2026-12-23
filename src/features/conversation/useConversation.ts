import { instructions, type Workflow } from "../../domain/workflows";
import { chatContext, type Turn as Message } from "../../domain/projects";
import { useState } from "react";
import type { RequirementWorkspace } from "./useRequirementWorkspace";
import type { Project } from "../../domain/projects";

type Options = {
  initial: Message[] | undefined;
  project: Project;
  workflow: Workflow | undefined;
  requirements: RequirementWorkspace;
  setComposer: (text: string) => void;
  onStart: () => void;
  hidePanel: () => void;
};
export function useConversation({
  initial,
  project,
  workflow,
  requirements,
  setComposer,
  onStart,
  hidePanel,
}: Options) {
  const shareProfile = project.useForChat && !workflow;
  const [messages, setMessages] = useState<Message[]>(initial ?? []);
  async function converse(goal: string, previous: Message[], skip = false, resume = false) {
    const now = Date.now();
    const turn: Message = {
      id: now,
      role: "user",
      task: true,
      content: goal,
      conversational: true,
    };
    if (!resume) {
      setComposer("");
      setMessages([...previous, turn]);
    }
    onStart();
    const history = chatContext(
      previous,
      goal,
      { ...project, useForChat: shareProfile },
      requirements.confirmed.filter((r) => r.importance !== "unresolved").map((r) => r.description),
      previous.length ? requirements.text : "",
    );
    const reviewed = workflow
      ? JSON.stringify({
          latest: goal,
          workflow: instructions(workflow),
          rounds: workflow.rounds,
          format: workflow.format,
          context: history,
        })
      : history;
    const next = resume
      ? requirements.text
      : previous.length
        ? [requirements.text, goal].filter(Boolean).join("\n").slice(-8000)
        : goal;
    const direct = skip || requirements.direct;
    const response = await requirements.generate(next, reviewed, direct);
    if (response && (response.reply || (!direct && response.questions[0])))
      setMessages((old) => [
        ...old,
        {
          id: now + 1,
          role: "assistant",
          content: response.reply ?? "",
          conversational: true,
          ...(!direct && response.questions[0] ? { clarification: response.questions[0] } : {}),
        },
      ]);
  }
  function directAnswer() {
    hidePanel();
    const last = [...messages].reverse().find((m) => m.role === "user" && m.conversational);
    void converse(last?.content || requirements.context, messages, true, !!last);
  }

  return { messages, setMessages, shareProfile, converse, directAnswer };
}
