import { localKey } from "../domain/projects";
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  Menu,
  MenuItem,
  Snackbar,
  Tooltip,
  Typography,
} from "@mui/material";
import MoreHorizRounded from "@mui/icons-material/MoreHorizRounded";
import type { RequirementWorkspace } from "../features/conversation/RequirementWorkspace";
import type { ComparisonWorkspace } from "../features/comparison/ComparisonWorkspace";
import {
  CHECKPOINT_KEY,
  createCheckpoint,
  restoreCheckpoint,
  type DiscoveryCheckpoint,
} from "../domain/workspace-checkpoint";
import { useState } from "react";

export type SavedCheckpoint = ReturnType<typeof restoreCheckpoint>;
type Saved = SavedCheckpoint;
type Change = "save" | "restore" | "remove";
export const savedTitle = (v: Saved) =>
  v.requirement.proposal?.goal ||
  v.requirement.text.split("\n")[0] ||
  v.discovery?.meta?.queries[0]?.query ||
  v.requirement.confirmed[0]?.description ||
  "已选资料";

export function hasWork(r: RequirementWorkspace, c: ComparisonWorkspace, d?: DiscoveryCheckpoint) {
  return !!(
    r.context.trim() ||
    r.confirmed.length ||
    r.editing ||
    c.selected.length ||
    c.results.length ||
    c.opportunities.result ||
    d?.results.length ||
    d?.acquired.length
  );
}

export function WorkspaceControls({
  projectId,
  requirements,
  comparison,
  discovery,
  onRestore,
  onInfo,
}: {
  projectId: string;
  requirements: RequirementWorkspace;
  comparison: ComparisonWorkspace;
  discovery: DiscoveryCheckpoint;
  onRestore: (saved: SavedCheckpoint) => void;
  onInfo: () => void;
}) {
  const key = localKey(CHECKPOINT_KEY, projectId);
  const [anchor, setAnchor] = useState<HTMLElement>();
  const [saved, setSaved] = useState<Saved | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState(false);
  const [pending, setPending] = useState<Change>();
  const meaningful = hasWork(requirements, comparison, discovery);
  const close = () => setAnchor(undefined);
  function open(button: HTMLElement) {
    setNotice("");
    setError(false);
    setAnchor(button);
    try {
      const raw = localStorage.getItem(key);
      setSaved(raw ? restoreCheckpoint(JSON.parse(raw)) : null);
    } catch {
      setSaved(null);
      setError(true);
      setNotice("无法读取本机进度，请检查浏览器存储。");
    }
  }
  function apply(change: Change) {
    close();
    setPending(undefined);
    try {
      if (change === "save") {
        if (!meaningful || requirements.editing) return;
        const value = createCheckpoint(
          requirements.checkpoint(),
          comparison.checkpoint(),
          undefined,
          discovery.results.length || discovery.acquired.length ? discovery : undefined,
        );
        localStorage.setItem(key, JSON.stringify(value));
        setNotice("已保存此工作区。成果请单独保存。");
      } else if (change === "restore") {
        if (!saved) {
          setNotice("没有已保存的工作区。");
          return;
        }
        onRestore(saved);
        setError(!!saved.opportunityReviewChanged);
        setNotice(
          saved.opportunityReviewChanged
            ? "已恢复工作区。请重新核对期次冲突或名额可疑的记录。"
            : "已恢复保存的工作区。未完成的请求不会自动继续。",
        );
      } else {
        localStorage.removeItem(key);
        setSaved(null);
        setNotice("已删除本浏览器保存的副本，当前任务仍保留。");
      }
    } catch {
      setError(true);
      setNotice("无法更新本机进度。请检查浏览器存储后重试。");
    }
  }
  function request(change: Change) {
    close();
    if (saved && (change !== "restore" || meaningful)) setPending(change);
    else apply(change);
  }
  return (
    <>
      <Tooltip title="工作区操作" enterDelay={450} disableFocusListener>
        <IconButton
          size="small"
          aria-label="工作区操作"
          aria-haspopup="menu"
          aria-expanded={!!anchor}
          onClick={(e) => open(e.currentTarget)}
        >
          <MoreHorizRounded />
        </IconButton>
      </Tooltip>
      <Menu
        anchorEl={anchor ?? null}
        open={!!anchor}
        onClose={close}
        slotProps={{ paper: { sx: { minWidth: 214, maxWidth: 284, p: 0.5 } } }}
      >
        {saved && (
          <Box sx={{ px: 2, py: 1 }}>
            <Typography variant="body2" className="clamp-two">
              {savedTitle(saved)}
            </Typography>
            <Typography variant="caption" sx={{ color: "text.secondary" }}>
              {new Date(saved.savedAt).toLocaleString("zh-CN")} 保存
            </Typography>
          </Box>
        )}
        {requirements.editing && (
          <Typography variant="caption" component="p" sx={{ px: 2, py: 0.5 }}>
            请先完成当前条件的编辑。
          </Typography>
        )}
        <MenuItem
          disabled={!meaningful || !!requirements.editing || error}
          onClick={() => request("save")}
        >
          保存工作区
        </MenuItem>
        <MenuItem disabled={error} onClick={() => request("restore")}>
          恢复工作区
        </MenuItem>
        <MenuItem
          onClick={() => {
            close();
            onInfo();
          }}
        >
          检索与保存说明
        </MenuItem>
        {saved && <Divider />}
        {saved && (
          <MenuItem sx={{ color: "error.main" }} onClick={() => request("remove")}>
            删除保存副本
          </MenuItem>
        )}
      </Menu>
      {pending && saved && (
        <Dialog open maxWidth="xs" fullWidth onClose={() => setPending(undefined)}>
          <DialogTitle>
            {pending === "save"
              ? "覆盖上次进度？"
              : pending === "restore"
                ? "恢复上次进度？"
                : "删除进度副本？"}
          </DialogTitle>
          <DialogContent>
            <Typography sx={{ mb: 1 }}>{savedTitle(saved)}</Typography>
            <Typography variant="body2">
              {pending === "save"
                ? "此浏览器只保留一份进度。上面的副本将被当前任务替换。"
                : pending === "restore"
                  ? "当前任务和未保存的条件将被替换。"
                  : "只删除本机进度。当前任务、资料和成果会保留。"}
            </Typography>
          </DialogContent>
          <DialogActions>
            <Button color="inherit" onClick={() => setPending(undefined)}>
              取消
            </Button>
            <Button
              variant="contained"
              color={pending === "remove" ? "error" : "primary"}
              onClick={() => apply(pending)}
            >
              {pending === "save" ? "确认覆盖" : pending === "restore" ? "确认恢复" : "确认删除"}
            </Button>
          </DialogActions>
        </Dialog>
      )}
      {notice && (
        <Snackbar open autoHideDuration={5200} onClose={() => setNotice("")}>
          <Alert severity={error ? "warning" : "info"} onClose={() => setNotice("")}>
            {notice}
          </Alert>
        </Snackbar>
      )}
    </>
  );
}
