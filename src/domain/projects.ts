import { Workflow } from "./workflows";
import { accountKey } from "../session";
import { Investigation } from "./investigation";
import { z } from "zod";
import { restoreCheckpoint, type WorkspaceCheckpoint } from "./workspace-checkpoint";
import { Brief } from "./brief";

export const Project = z.object({
  id: z.uuid(),
  name: z.string().trim().min(1).max(60),
  background: z.string().max(1500),
  preferences: z.string().max(1500),
  useForChat: z.boolean(),
  keepHistory: z.boolean().default(true),
  interests: z.array(z.string().trim().min(1).max(100)).max(5),
});
export type Project = z.infer<typeof Project>;
export const DEFAULT_PROJECT = "383e2d17-441d-4481-be20-b02728b8da93";
export const projectKey = accountKey("campus-lumen.projects.v1");
export const makeProject = (name = "我的研究", id = crypto.randomUUID() as string): Project => ({
  name,
  id,
  background: "",
  preferences: "",
  useForChat: false,
  keepHistory: true,
  interests: [],
});
export function profileText(p: Project) {
  return [
    p.background.trim() && "个人背景：" + p.background.trim(),
    p.preferences.trim() && "个人偏好：" + p.preferences.trim(),
  ]
    .filter(Boolean)
    .join("\n");
}
export const Turn = z.object({
  id: z.number(),
  role: z.enum(["user", "assistant"]),
  content: z.string(),
  task: z.boolean().optional(),
  search: z.boolean().optional(),
  // Only explicit conversation turns, never discovery snippets, source bodies or notes.
  conversational: z.boolean().optional(),
  clarification: z.string().max(300).optional(),
});
export type Turn = z.infer<typeof Turn>;
const saved = z.object({
  id: z.uuid(),
  projectId: z.uuid(),
  title: z.string(),
  updated: z.iso.datetime(),
  messages: z.array(Turn),
  checkpoint: z.unknown().transform((value, ctx) => {
    try {
      return restoreCheckpoint(value);
    } catch {
      ctx.addIssue({ code: "custom", message: "Bad task data" });
      return z.NEVER;
    }
  }),
  workflow: Workflow.optional(),
  artifactId: z.uuid().optional(),
  draft: Brief.optional(),
  investigation: Investigation.optional(),
});
export type Task = Omit<z.infer<typeof saved>, "checkpoint"> & { checkpoint: WorkspaceCheckpoint };
export const taskKey = (id: string) => accountKey("campus-lumen.task.v1") + "." + id;
export function loadTasks(store: Storage, projectId: string) {
  const tasks: Task[] = [];
  for (let i = 0; i < store.length; i++) {
    const key = store.key(i);
    if (!key?.startsWith(taskKey(""))) continue;
    try {
      const task = saved.parse(JSON.parse(store.getItem(key) ?? "null"));
      if (task.projectId === projectId && taskKey(task.id) === key) tasks.push(task);
    } catch {
      /* Never rewrite malformed or unsupported records. */
    }
  }
  return tasks.sort((a, b) => b.updated.localeCompare(a.updated));
}

export function loadProjects(store: Storage) {
  const raw = store.getItem(projectKey);
  if (!raw) return { items: [makeProject("我的研究", DEFAULT_PROJECT)], selected: DEFAULT_PROJECT };
  const result = z
    .object({ items: Project.array().min(1), selected: z.uuid() })
    .parse(JSON.parse(raw));
  if (!result.items.some((p) => p.id === result.selected)) throw new Error("Missing workspace");
  return result;
}

export function chatContext(
  messages: Turn[],
  input: string,
  project: Project,
  conditions: string[],
  goal: string,
) {
  const history = messages
    .filter((m) => m.conversational)
    .slice(-6)
    .map((m) => ({
      role: m.role,
      content: [m.content.slice(0, 750), m.clarification].filter(Boolean).join("\n"),
    }));
  const profile = project.useForChat ? profileText(project) : "";
  if (!history.length && !profile && !goal && !conditions.length) return input;
  return JSON.stringify({ goal: goal.slice(0, 1200), profile, conditions, history, latest: input });
}

export function localKey(key: string, project: string) {
  return accountKey(project === DEFAULT_PROJECT ? key : key + "." + project);
}
