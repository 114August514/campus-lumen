import AccountTreeOutlined from "@mui/icons-material/AccountTreeOutlined";
import TravelExploreOutlined from "@mui/icons-material/TravelExploreOutlined";
import { TaskRows } from "../features/projects/ProjectDialog";
import type { Projects } from "../features/projects/useProjects";
import type { Task } from "../domain/projects";
import ExpandMoreRounded from "@mui/icons-material/ExpandMoreRounded";
import ArrowRightRounded from "@mui/icons-material/ArrowRightRounded";
import ArrowBackRounded from "@mui/icons-material/ArrowBackRounded";
import CheckRounded from "@mui/icons-material/CheckRounded";
import { useState } from "react";
import {
  Box,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  Menu,
  MenuItem,
  useMediaQuery,
  Stack,
  Tooltip,
  Typography,
} from "@mui/material";
import AddRounded from "@mui/icons-material/AddRounded";
import BookmarkBorderRounded from "@mui/icons-material/BookmarkBorderRounded";
import HelpOutlineRounded from "@mui/icons-material/HelpOutlineRounded";
import InsertDriveFileOutlined from "@mui/icons-material/InsertDriveFileOutlined";
import HistoryRounded from "@mui/icons-material/HistoryRounded";
import LibraryBooksOutlined from "@mui/icons-material/LibraryBooksOutlined";
import SettingsOutlined from "@mui/icons-material/SettingsOutlined";
import ViewSidebarOutlined from "@mui/icons-material/ViewSidebarOutlined";
import { briefType } from "../domain/brief";
import type { BriefWorkspace } from "../features/briefs/useBrief";
import { BrandMark } from "../components/BrandMark";

export type Navigation =
  | "workspace"
  | "methods"
  | "lookup"
  | "library"
  | "files"
  | "saved"
  | "recent"
  | "help"
  | "settings";
const shortcuts = [
  { id: "lookup", text: "查找来源", icon: <TravelExploreOutlined /> },
  { id: "library", text: "资料库", icon: <LibraryBooksOutlined /> },
  { id: "files", text: "项目文件", icon: <InsertDriveFileOutlined /> },
  { id: "methods", text: "研究工作流", icon: <AccountTreeOutlined /> },
  { id: "saved", text: "已保存", icon: <BookmarkBorderRounded /> },
] as const;

export function Sidebar({
  brief,
  onNew,
  onNavigate,
  onCollapse,
  projects,
  onProject,
  onTask,
  files,
  lookup,
}: {
  files: boolean;
  lookup: boolean;
  projects: Projects;
  onProject: (action: "create" | "edit" | Projects["current"]) => void;
  onTask: (t: Task) => void;
  brief: BriefWorkspace;
  onNew: () => void;
  onNavigate: (id: Navigation) => void;
  onCollapse: () => void;
}) {
  const canSwitch = projects.items.length > 1;
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [switcher, setSwitcher] = useState<HTMLElement | null>(null);
  const narrow = useMediaQuery("(max-width:519px)");
  function closeMenu() {
    setSwitcher(null);
    setAnchor(null);
  }
  function selectProject(value: "create" | "edit" | Projects["current"]) {
    closeMenu();
    if (typeof value === "string" || value.id !== projects.current.id) onProject(value);
  }
  const recent = (brief.library ?? [])
    .filter((item) => !(brief.dirty && brief.active?.id === item.id))
    .slice(0, 5);
  // A saved result opened on its own already has an entry under recent work.
  const conversations = projects.tasks.filter(
    (t) => t.messages.length || t.draft || !recent.some((item) => item.id === t.artifactId),
  );
  return (
    <Box component="nav" aria-label="主导航" className="rail">
      <Stack direction="row" className="rail-heading" sx={{ alignItems: "center" }}>
        <BrandMark />
        <Typography component="span" sx={{ fontSize: 16, fontWeight: 600, ml: 0.75, flex: 1 }}>
          Campus Lumen
        </Typography>
        <Tooltip title="收起导航">
          <IconButton size="small" aria-label="收起导航" onClick={onCollapse}>
            <ViewSidebarOutlined fontSize="small" />
          </IconButton>
        </Tooltip>
      </Stack>
      <List disablePadding>
        <ListItemButton
          onClick={(e) => setAnchor(e.currentTarget)}
          aria-label={"项目菜单，当前为" + projects.current.name}
          aria-haspopup="menu"
          aria-expanded={!!anchor}
          className="project-name"
        >
          <Typography variant="body2" noWrap sx={{ fontWeight: 600 }}>
            {projects.current.name}
          </Typography>
          <ExpandMoreRounded />
        </ListItemButton>
        <Menu
          marginThreshold={12}
          anchorEl={anchor}
          open={!!anchor}
          onClose={closeMenu}
          anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
          slotProps={{
            paper: { className: "project-menu", sx: { width: anchor?.parentElement?.clientWidth } },
            list: { "aria-label": "项目" },
          }}
        >
          <MenuItem onMouseEnter={() => setSwitcher(null)} onClick={() => selectProject("create")}>
            新建项目
          </MenuItem>
          {canSwitch && (
            <MenuItem
              aria-haspopup="menu"
              aria-expanded={!!switcher}
              onPointerEnter={(e) => {
                if (e.pointerType === "mouse" && !narrow) setSwitcher(e.currentTarget);
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowRight") {
                  e.preventDefault();
                  setSwitcher(e.currentTarget);
                }
              }}
              onClick={(e) => setSwitcher(e.currentTarget)}
            >
              切换项目
              <ArrowRightRounded sx={{ ml: "auto", color: "text.secondary" }} />
            </MenuItem>
          )}
          <MenuItem onMouseEnter={() => setSwitcher(null)} onClick={() => selectProject("edit")}>
            项目设置
          </MenuItem>
        </Menu>
        <Menu
          open={!!switcher}
          anchorEl={narrow ? anchor : switcher}
          marginThreshold={12}
          onClose={() => setSwitcher(null)}
          transitionDuration={100}
          anchorOrigin={
            narrow
              ? { vertical: "bottom", horizontal: "left" }
              : { vertical: "top", horizontal: "right" }
          }
          sx={{ pointerEvents: "none" }}
          slotProps={{
            paper: {
              className: "project-menu project-choices",
              sx: {
                pointerEvents: "auto",
                width: narrow ? anchor?.parentElement?.clientWidth : 232,
              },
            },
            list: {
              "aria-label": "切换项目",
              onKeyDown: (e: React.KeyboardEvent) => {
                if (e.key === "ArrowLeft") setSwitcher(null);
              },
            },
          }}
        >
          {narrow && (
            <MenuItem onClick={() => setSwitcher(null)}>
              <ArrowBackRounded sx={{ fontSize: 16, mr: 1 }} />
              返回
            </MenuItem>
          )}
          {projects.items.map((item) => (
            <MenuItem
              key={item.id}
              aria-current={item.id === projects.current.id}
              onClick={() => selectProject(item)}
            >
              <Typography variant="body2" sx={{ flex: 1, overflowWrap: "anywhere" }}>
                {item.name}
              </Typography>
              {item.id === projects.current.id && <CheckRounded sx={{ fontSize: 16, ml: 1 }} />}
            </MenuItem>
          ))}
        </Menu>
        <ListItemButton className="rail-new" onClick={onNew}>
          <ListItemIcon>
            <AddRounded />
          </ListItemIcon>
          新建对话
        </ListItemButton>
        {shortcuts
          .filter((s) => (s.id !== "files" || files) && (s.id !== "lookup" || lookup))
          .map((s) => (
            <ListItemButton key={s.id} onClick={() => onNavigate(s.id)}>
              <ListItemIcon>{s.icon}</ListItemIcon>
              {s.text}
            </ListItemButton>
          ))}
      </List>
      <Box className="rail-history">
        <ListItemButton onClick={() => onNavigate("recent")}>
          <ListItemIcon>
            <HistoryRounded />
          </ListItemIcon>
          最近对话
        </ListItemButton>
        <TaskRows projects={projects} tasks={conversations} onOpen={onTask} />
      </Box>
      {(recent.length > 0 || brief.dirty) && (
        <Box sx={{ mt: 2.5 }}>
          <Typography
            variant="caption"
            component="h2"
            sx={{ pl: 1.5, mb: 0.5, color: "text.secondary" }}
          >
            最近成果
          </Typography>
          <List disablePadding>
            {brief.active && brief.dirty && (
              <ListItemButton
                onClick={() => {
                  onNavigate("workspace");
                  brief.show(brief.active!);
                }}
              >
                <Typography variant="body2" noWrap>
                  {briefType(brief.active)}（未保存）
                </Typography>
              </ListItemButton>
            )}
            {recent.map((item) => (
              <ListItemButton
                key={item.id}
                title={item.goal}
                onClick={() => {
                  onNavigate("workspace");
                  brief.show(item);
                }}
              >
                <Typography variant="body2" noWrap>
                  {item.goal || item.choices[0]?.name}
                </Typography>
              </ListItemButton>
            ))}
          </List>
        </Box>
      )}
      <Box sx={{ flex: 1, minHeight: 24 }} />
      <List disablePadding>
        <ListItemButton onClick={() => onNavigate("help")}>
          <ListItemIcon>
            <HelpOutlineRounded />
          </ListItemIcon>
          使用帮助
        </ListItemButton>
        <ListItemButton onClick={() => onNavigate("settings")}>
          <ListItemIcon>
            <SettingsOutlined />
          </ListItemIcon>
          设置
        </ListItemButton>
      </List>
    </Box>
  );
}
