import { useState } from "react";
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControlLabel,
  IconButton,
  ListItemButton,
  Stack,
  TextField,
  Typography,
  useMediaQuery,
} from "@mui/material";
import DeleteOutlineRounded from "@mui/icons-material/DeleteOutlineRounded";
import type { Projects } from "./useProjects";
import { makeProject, type Task } from "../../domain/projects";
import type { RequirementWorkspace } from "../conversation/useRequirementWorkspace";

export function TaskRows({
  projects,
  onOpen,
  full = false,
  tasks = projects.tasks,
}: {
  projects: Projects;
  onOpen: (t: Task) => void;
  full?: boolean;
  tasks?: Task[];
}) {
  return (
    <>
      {tasks.slice(0, full ? undefined : 5).map((task) => (
        <Stack direction="row" sx={{ alignItems: "center" }} key={task.id}>
          <ListItemButton
            selected={task.id === projects.active.id}
            onClick={() => onOpen(task)}
            aria-label={"继续 " + task.title}
            title={task.title}
            sx={{ minWidth: 0, py: 1, px: full ? 1 : 1.5, overflowWrap: "anywhere" }}
          >
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="body2" noWrap={!full}>
                {task.title}
              </Typography>
              {full && (
                <Typography
                  variant="caption"
                  sx={{ color: "text.secondary", fontVariantNumeric: "tabular-nums" }}
                >
                  {new Date(task.updated).toLocaleString("zh-CN")}
                  {"\u3000"}
                  {task.messages.filter((m) => m.role === "user").length} 次提问
                  {task.draft ? "　含成果草稿" : task.artifactId ? "　含已保存成果" : ""}
                </Typography>
              )}
            </Box>
          </ListItemButton>
          {full && (
            <IconButton
              size="small"
              aria-label={"删除对话 " + task.title}
              onClick={() => projects.remove(task)}
            >
              <DeleteOutlineRounded fontSize="small" />
            </IconButton>
          )}
        </Stack>
      ))}
    </>
  );
}

export function ProjectDialog({
  fresh,
  projects: p,
  requirements: w,
  onClose,
}: {
  fresh: boolean;
  projects: Projects;
  requirements: RequirementWorkspace;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(() => (fresh ? makeProject("") : p.current));
  const [interests, setInterests] = useState(draft.interests.join("\n"));
  const [error, setError] = useState("");
  const mobile = useMediaQuery("(max-width:599px)");
  function save() {
    const list = [
      ...new Set(
        interests
          .split("\n")
          .map((q) => q.trim())
          .filter(Boolean),
      ),
    ];
    if (list.length > 5 || list.some((q) => q.length > 100)) {
      setError("可保存 5 个关注主题，每个最多 100 字。");
      return;
    }
    const next = {
      ...draft,
      name: draft.name.trim(),
      background: draft.background.trim(),
      preferences: draft.preferences.trim(),
      interests: list,
    };
    if (!next.background && !next.preferences) next.useForChat = false;
    if (p.update(next)) onClose();
    else setError("未保存。请检查项目名与浏览器空间。");
  }
  const canFill = !fresh && (w.profile || w.confirmed.some((r) => r.importance === "soft"));
  return (
    <Dialog
      open
      fullWidth
      fullScreen={mobile}
      maxWidth="xs"
      onClose={onClose}
      aria-labelledby="project-editor"
    >
      <DialogTitle id="project-editor">{fresh ? "新建项目" : "项目设置"}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2} sx={{ pt: 0.5 }}>
          <TextField
            autoFocus={fresh}
            size="small"
            label="项目名称"
            value={draft.name}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            slotProps={{ htmlInput: { maxLength: 60 } }}
          />
          {!fresh && (
            <>
              <Stack spacing={1.5}>
                <TextField
                  label="我的背景"
                  size="small"
                  multiline
                  minRows={2}
                  value={draft.background}
                  onChange={(e) => setDraft({ ...draft, background: e.target.value })}
                  slotProps={{ htmlInput: { maxLength: 1500 } }}
                />
                <TextField
                  size="small"
                  label="长期偏好"
                  multiline
                  minRows={2}
                  value={draft.preferences}
                  onChange={(e) => setDraft({ ...draft, preferences: e.target.value })}
                  slotProps={{ htmlInput: { maxLength: 1500 } }}
                />
                {(canFill || draft.background || draft.preferences) && (
                  <Stack direction="row" useFlexGap sx={{ gap: 1, flexWrap: "wrap" }}>
                    {canFill && (
                      <Button
                        size="small"
                        variant="outlined"
                        onClick={() =>
                          setDraft({
                            ...draft,
                            background: w.profile.slice(0, 1500),
                            preferences: w.confirmed
                              .filter((r) => r.importance === "soft")
                              .map((r) => r.description)
                              .join("\n")
                              .slice(0, 1500),
                          })
                        }
                      >
                        从本次需求填入
                      </Button>
                    )}
                    {(draft.background || draft.preferences) && (
                      <Button
                        color="inherit"
                        size="small"
                        onClick={() =>
                          setDraft({ ...draft, background: "", preferences: "", useForChat: false })
                        }
                      >
                        清空背景与偏好
                      </Button>
                    )}
                  </Stack>
                )}
                <Box>
                  <FormControlLabel
                    control={
                      <Checkbox
                        checked={draft.useForChat}
                        onChange={(e) => setDraft({ ...draft, useForChat: e.target.checked })}
                      />
                    }
                    label="对话时将背景和偏好一并发给模型"
                  />
                  <Typography
                    component="p"
                    variant="caption"
                    color="text.secondary"
                    sx={{ pl: 3.5 }}
                  >
                    仅限本项目后续对话，网页搜索不自动附带。
                  </Typography>
                </Box>
              </Stack>
              <Divider />
              <TextField
                label="关注主题"
                size="small"
                multiline
                minRows={2}
                value={interests}
                onChange={(e) => setInterests(e.target.value)}
                helperText="每行一个，最多 5 个。首页仅匹配校内资料。"
              />
            </>
          )}
          <Box>
            <FormControlLabel
              control={
                <Checkbox
                  checked={draft.keepHistory}
                  onChange={(e) => setDraft({ ...draft, keepHistory: e.target.checked })}
                />
              }
              label="在此浏览器保存本项目的对话和进度"
            />
          </Box>
          {error && <Alert severity="warning">{error}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button color="inherit" onClick={onClose}>
          取消
        </Button>
        <Button variant="contained" disabled={!draft.name.trim()} onClick={save}>
          {fresh ? "创建并使用" : "保存"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
