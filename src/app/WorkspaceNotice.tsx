import { TaskRows } from "../features/projects/ProjectDialog";
import { type Projects } from "../features/projects/useProjects";
import { type Turn as Message, type Task } from "../domain/projects";
import {
  Alert,
  Button,
  Dialog,
  DialogContent,
  DialogTitle,
  IconButton,
  Stack,
  Typography,
} from "@mui/material";
import CloseRounded from "@mui/icons-material/CloseRounded";
import { savedTitle, type SavedCheckpoint } from "./WorkspaceControls";

type Props = {
  title: string;
  onClose: () => void;
  projects: Projects;
  onOpen: (t: Task) => void;
  messages: Message[];
  recent: SavedCheckpoint | null;
  hasProgress: boolean;
  onRestore: (r: SavedCheckpoint) => void;
  showArtifacts: () => void;
};
export function WorkspaceNotice({
  title,
  onClose,
  projects,
  onOpen,
  messages,
  recent,
  hasProgress,
  onRestore,
  showArtifacts,
}: Props) {
  return (
    <Dialog open={Boolean(title)} onClose={() => onClose()} maxWidth="xs" fullWidth>
      <DialogTitle sx={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        {title}
        <IconButton size="small" onClick={() => onClose()} aria-label="关闭">
          <CloseRounded fontSize="small" />
        </IconButton>
      </DialogTitle>
      <DialogContent dividers>
        {title === "最近对话" ? (
          <Stack spacing={1.5}>
            <TaskRows projects={projects} onOpen={onOpen} full />
            {!projects.tasks.length && messages.length > 0 && (
              <Button
                variant="outlined"
                onClick={onClose}
                sx={{ textAlign: "left", justifyContent: "flex-start" }}
              >
                返回当前对话 · {messages[0]?.content.slice(0, 70)}
              </Button>
            )}
            {recent ? (
              <>
                <Typography variant="subtitle2">
                  本机保存于 {new Date(recent.savedAt).toLocaleString("zh-CN")}
                </Typography>
                <Typography>{savedTitle(recent)}</Typography>
                {hasProgress && (
                  <Alert severity="warning">继续后将替换当前任务和未保存的修改。</Alert>
                )}
                <Button variant="contained" onClick={() => onRestore(recent)}>
                  继续上次保存的任务
                </Button>
              </>
            ) : (
              !projects.tasks.length && <Typography>这个项目还没有保存的对话。</Typography>
            )}
            <Button
              onClick={() => {
                onClose();
                showArtifacts();
              }}
            >
              查看已保存的成果
            </Button>
          </Stack>
        ) : title === "工作区设置" ? (
          <Stack spacing={1.5}>
            <Typography variant="body2">搜索前可编辑检索词，选择是否附上已确认的条件。</Typography>
            <Typography variant="body2">勾选后，Exa 会收到已确认的硬性条件和偏好。</Typography>
            <Typography variant="body2">
              保存的网页可在资料库查看。笔记和成果仅存此浏览器。
            </Typography>
            <Typography variant="body2">未确认的条件和笔记不会随检索词发送。</Typography>
          </Stack>
        ) : (
          <Stack spacing={1.5}>
            <>
              <Typography>Campus Lumen 是独立开发的大学生信息工作台，并非学校官方服务。</Typography>
              <Typography variant="body2">
                「问资料」可生成答复、要点或清单。点引文编号核对原文。
              </Typography>
              <Typography variant="body2">
                「搜索网页」会先请你确认检索词。勾选网页获取全文，再研读或比较。
              </Typography>
              <Typography variant="body2">按回车发送问题，在工作区确认比较条件。</Typography>
              <Typography variant="body2">
                需要登录时，请在原站完成。不会在此处请求或保存你的账号凭据。
              </Typography>
            </>
          </Stack>
        )}
      </DialogContent>
    </Dialog>
  );
}
