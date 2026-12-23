import type { Workflow } from "../../domain/workflows";
import { useState } from "react";
import {
  DEFAULT_PROJECT,
  loadProjects,
  loadTasks,
  makeProject,
  Project,
  projectKey,
  taskKey,
  type Task,
} from "../../domain/projects";

export function useProjects() {
  const [record, setRecord] = useState(() => {
    try {
      return { ...loadProjects(localStorage), error: false };
    } catch {
      return {
        items: [makeProject("我的研究", DEFAULT_PROJECT)],
        selected: DEFAULT_PROJECT,
        error: true,
      };
    }
  });
  const current = record.items.find((p) => p.id === record.selected)!;
  const [warning, setWarning] = useState(record.error ? "无法访问本机项目，已有内容未覆盖。" : "");
  const [tasks, setTasks] = useState<Task[]>(() => {
    try {
      return loadTasks(localStorage, current.id);
    } catch {
      return [];
    }
  });
  const [active, setActive] = useState<{
    id: string;
    key: string;
    initial?: Task;
    workflow?: Workflow;
  }>(() => {
    const id = crypto.randomUUID();
    return { id, key: id };
  });
  function reset() {
    const id = crypto.randomUUID();
    setActive({ id, key: id });
  }
  function reuse(workflow: Workflow) {
    const id = crypto.randomUUID();
    setActive({ id, key: id, workflow });
  }
  function detach() {
    setActive((a) => ({ id: crypto.randomUUID(), key: a.key }));
  }
  function update(p: Project) {
    if (record.error || !Project.safeParse(p).success) return false;
    const items = [...record.items.filter((other) => other.id !== p.id), p];
    try {
      localStorage.setItem(projectKey, JSON.stringify({ items, selected: p.id }));
      if (p.id !== current.id) {
        setTasks(loadTasks(localStorage, p.id));
        reset();
      }
      setRecord({ items, selected: p.id, error: false });
      setWarning("");
      return true;
    } catch {
      setWarning("本机存储不可用，项目未保存。");
      return false;
    }
  }
  function remember(t: Task) {
    try {
      if (record.error) return false;
      localStorage.setItem(taskKey(t.id), JSON.stringify(t));
      setTasks((list) => [t, ...list.filter((x) => x.id !== t.id)]);
      setWarning("");
      return true;
    } catch {
      setWarning("对话未保存。请检查浏览器空间，或先下载成果。");
      return false;
    }
  }
  function open(t: Task) {
    if (t.projectId !== current.id) return;
    if (t.id !== active.id) setActive({ id: t.id, key: crypto.randomUUID(), initial: t });
  }
  function remove(t: Task) {
    if (!window.confirm("删除这段对话和它的进度？单独保存的成果会保留。")) return;
    try {
      localStorage.removeItem(taskKey(t.id));
      setTasks((list) => list.filter((x) => x.id !== t.id));
      if (t.id === active.id) reset();
    } catch {
      setWarning("浏览器没有删除这段对话。");
    }
  }
  return {
    current,
    tasks,
    reportError: setWarning,
    items: record.items,
    active,
    warning,
    reuse,
    update,
    remember,
    open,
    reset,
    detach,
    remove,
  };
}
export type Projects = ReturnType<typeof useProjects>;
