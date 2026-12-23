import AccountTreeOutlined from "@mui/icons-material/AccountTreeOutlined";
import TravelExploreOutlined from "@mui/icons-material/TravelExploreOutlined";
import { TaskRows } from "../projects/ProjectDialog";
import type { Projects } from "../projects/useProjects";
import type { Task } from "../../domain/projects";
import ExpandMoreRounded from "@mui/icons-material/ExpandMoreRounded";
import ArrowRightRounded from "@mui/icons-material/ArrowRightRounded";
import ArrowBackRounded from "@mui/icons-material/ArrowBackRounded";
import CheckRounded from "@mui/icons-material/CheckRounded";
import { useState, type ReactNode, type RefObject } from "react";
import {
  Box,
  Button,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  Menu,
  MenuItem,
  useMediaQuery,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import AddRounded from "@mui/icons-material/AddRounded";
import ArrowUpwardRounded from "@mui/icons-material/ArrowUpwardRounded";
import AccountBalanceOutlined from "@mui/icons-material/AccountBalanceOutlined";
import BookmarkBorderRounded from "@mui/icons-material/BookmarkBorderRounded";
import DescriptionOutlined from "@mui/icons-material/DescriptionOutlined";
import HelpOutlineRounded from "@mui/icons-material/HelpOutlineRounded";
import InsertDriveFileOutlined from "@mui/icons-material/InsertDriveFileOutlined";
import HistoryRounded from "@mui/icons-material/HistoryRounded";
import LibraryBooksOutlined from "@mui/icons-material/LibraryBooksOutlined";
import LanguageOutlined from "@mui/icons-material/LanguageOutlined";
import NorthEastRounded from "@mui/icons-material/NorthEastRounded";
import SettingsOutlined from "@mui/icons-material/SettingsOutlined";
import TuneRounded from "@mui/icons-material/TuneRounded";
import ViewSidebarOutlined from "@mui/icons-material/ViewSidebarOutlined";
import { briefType } from "../../domain/brief";
import type { BriefWorkspace } from "../briefs/useBrief";

export function BrandMark({ size = 32 }: { size?: number }) {
  return (
    <img className="brand-mark" src="/campus-lumen-mark.svg" alt="" width={size} height={size} />
  );
}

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

export function Composer({
  history,
  sharing,
  home,
  value,
  inputRef,
  onChange,
  onSubmit,
  onRead,
  onCampus,
  onSearch,
  onClarify,
  busy,
  searching,
}: {
  history: boolean;
  sharing: boolean;
  home: boolean;
  value: string;
  inputRef: RefObject<HTMLInputElement | null>;
  onChange: (v: string) => void;
  onSubmit: () => void;
  onRead: () => void;
  onCampus: (() => void) | undefined;
  onSearch: () => void;
  onClarify: () => void;
  busy: boolean;
  searching: boolean;
}) {
  const submit = home ? "开始研究" : "发送补充问题";
  const disabled = !value.trim() || busy || searching;
  const actions = [
    { label: "校内资料", icon: <AccountBalanceOutlined />, open: onCampus },
    { label: "问资料", icon: <LibraryBooksOutlined />, open: onRead },
    { label: "搜索网页", icon: <LanguageOutlined />, open: onSearch, disabled: searching },
  ];
  return (
    <Box className="composer-wrap">
      <Box
        component="form"
        aria-label="提问"
        className="composer"
        onSubmit={(e) => {
          e.preventDefault();
          if (!disabled) onSubmit();
        }}
      >
        <TextField
          inputRef={inputRef}
          fullWidth
          multiline
          minRows={home ? 2 : 1}
          maxRows={6}
          variant="standard"
          placeholder={home ? "输入问题，或选一份资料开始" : "接着问，或补充你的要求"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              if (!disabled) onSubmit();
            }
          }}
          slotProps={{
            input: { disableUnderline: true },
            htmlInput: {
              "aria-label": "你的问题",
              maxLength: 8000,
              "aria-describedby": "research-disclosure",
            },
          }}
        />
        <Stack direction="row" className="composer-tools" sx={{ alignItems: "center" }}>
          <Box className="composer-actions">
            {actions.map(
              ({ label, icon, open, disabled }) =>
                open && (
                  <Button
                    key={label}
                    className="source-action"
                    color="inherit"
                    size="small"
                    startIcon={icon}
                    onClick={open}
                    disabled={disabled}
                  >
                    {label}
                  </Button>
                ),
            )}
            <Tooltip title="帮我明确需求">
              <Button
                className="source-action clarify-action"
                color="inherit"
                size="small"
                aria-label="帮我明确需求"
                startIcon={<TuneRounded />}
                onClick={onClarify}
              >
                <span className="clarify-label">明确需求</span>
              </Button>
            </Tooltip>
          </Box>
          <Tooltip title={submit}>
            <span className="submit-slot">
              <IconButton
                className="submit-question"
                aria-label={submit}
                type="submit"
                disabled={disabled}
                aria-describedby="research-disclosure"
              >
                <ArrowUpwardRounded fontSize="small" />
              </IconButton>
            </span>
          </Tooltip>
        </Stack>
      </Box>
      <Typography
        variant="caption"
        color="text.secondary"
        id="research-disclosure"
        className={!value.trim() && history && !sharing ? "on-entry" : undefined}
        component="p"
      >
        {home ? "问题" : "当前对话"}
        {sharing ? "和已授权的背景偏好" : ""}发给模型。
        {history ? "对话仅存此浏览器。" : "不自动保存对话。"}
      </Typography>
    </Box>
  );
}

const examples = [
  {
    tag: "校内问答",
    icon: <AccountBalanceOutlined />,
    title: "中科大图书馆的书能借多久？",
    prompt: "中科大图书馆学生一次能借几本书、借多久？什么时候能续借？",
  },
  {
    tag: "资料整理",
    icon: <LibraryBooksOutlined />,
    title: "怎么用 Zotero 和同学一起读论文？",
    prompt:
      "我们小组想用 Zotero 一起读论文。请整理小组类型、谁能编辑附件，以及存储额度记在谁名下。",
  },
  {
    tag: "机会探索",
    icon: <LanguageOutlined />,
    title: "寻找适合本科生的暑期科研机会",
    prompt: "帮我寻找适合本科生的暑期科研机会，先从官方实验室和学院来源开始。",
  },
];

export function ResearchHome({
  brief,
  onExample,
  children,
  feed,
}: {
  feed?: ReactNode;
  brief: BriefWorkspace;
  onExample: (text: string) => void;
  children: ReactNode;
}) {
  return (
    <Box className="home">
      <Stack className="home-heading" sx={{ alignItems: "center" }}>
        <BrandMark size={52} />
        <Typography variant="h1">你想了解什么？</Typography>
      </Stack>
      {children}
      {brief.active && (
        <Box sx={{ mt: 2 }}>
          <Button
            size="small"
            color="primary"
            startIcon={<DescriptionOutlined fontSize="small" />}
            sx={{ px: 1, ml: -1, textAlign: "left" }}
            onClick={() => brief.show(brief.active!)}
          >
            {brief.dirty ? "继续编辑" : "继续阅读"} · {brief.active.goal.slice(0, 36)}
          </Button>
        </Box>
      )}
      {feed ?? (
        <Box component="section" aria-label="示例问题" className="examples-section">
          <Box className="examples-grid">
            {examples.map((example) => (
              <ListItemButton
                key={example.title}
                className="example-card"
                onClick={() => onExample(example.prompt)}
              >
                <Box className="example-meta">
                  <span className="example-icon" aria-hidden="true">
                    {example.icon}
                  </span>
                  <span>{example.tag}</span>
                  <NorthEastRounded className="example-arrow" />
                </Box>
                <Typography variant="body2" className="example-title">
                  {example.title}
                </Typography>
              </ListItemButton>
            ))}
          </Box>
        </Box>
      )}
    </Box>
  );
}
