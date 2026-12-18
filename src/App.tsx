import { BriefLibrary, BriefReader } from "./BriefReader";
import { useBrief, type BriefWorkspace } from "./useBrief";
import { OpportunityDialog } from "./OpportunityWorkspace";
import { useEffect, useRef, useState } from "react";
import {
  Alert,
  Avatar,
  Box,
  Button,
  Chip,
  CircularProgress,
  Checkbox,
  FormControlLabel,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Drawer,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Paper,
  Stack,
  Tab,
  Tabs,
  TextField,
  Tooltip,
  Typography,
  useMediaQuery,
} from "@mui/material";
import { useTheme } from "@mui/material/styles";
import AddRounded from "@mui/icons-material/AddRounded";
import ArchiveOutlined from "@mui/icons-material/ArchiveOutlined";
import AutoAwesomeRounded from "@mui/icons-material/AutoAwesomeRounded";
import BookmarkBorderRounded from "@mui/icons-material/BookmarkBorderRounded";
import ChevronRightRounded from "@mui/icons-material/ChevronRightRounded";
import CloseRounded from "@mui/icons-material/CloseRounded";
import FolderOutlined from "@mui/icons-material/FolderOutlined";
import HelpOutlineRounded from "@mui/icons-material/HelpOutlineRounded";
import HistoryRounded from "@mui/icons-material/HistoryRounded";
import LibraryBooksOutlined from "@mui/icons-material/LibraryBooksOutlined";
import MenuRounded from "@mui/icons-material/MenuRounded";
import MoreHorizRounded from "@mui/icons-material/MoreHorizRounded";
import SearchRounded from "@mui/icons-material/SearchRounded";
import SettingsOutlined from "@mui/icons-material/SettingsOutlined";
import SourceOutlined from "@mui/icons-material/SourceOutlined";
import TuneRounded from "@mui/icons-material/TuneRounded";
import WorkspacesOutlined from "@mui/icons-material/WorkspacesOutlined";
import type { DiscoveryCheckpoint } from "./workspace-checkpoint";
import { WorkspaceControls } from "./WorkspaceControls";
import { ComparisonPanel, ComparisonDialog, useComparison, type ComparisonWorkspace } from "./ComparisonWorkspace";
import { RequirementPanel, useRequirementWorkspace, type RequirementWorkspace } from "./RequirementWorkspace";
import { LocalSources, SourceAnalysisDialog, type SelectedSource } from "./SourceAnalysis";
import type { SearchDiscoveryResponse, DiscoverySearchResult } from "./server/search-discovery";
import type { SourceAnalysisBatchResponse } from "./server/source-analysis-batch";
import { canonicalSearchResultKey, mergeDiscoveryResults } from "./search/merge-results";

type ContextTab = "sources" | "requirements" | "comparison" | "artifacts";
type SearchState = "idle" | "loading" | "success" | "error";
type SearchMeta = Pick<SearchDiscoveryResponse, "provider" | "searchTimeMs" | "warnings" | "notices" | "strategy" | "queries" | "costUsd">;
const batchStatusLabels: Record<SourceAnalysisBatchResponse["results"][number]["status"], string> = {
  done:"已获取全文并完成提取",
  "not-returned":"服务未返回正文",
  "retrieval-failed":"全文获取失败",
  "persistence-failed":"快照保存失败",
  "extraction-failed":"快照已保存 · 模型提取失败",
  cancelled:"已中断",
};

type Message = {
  id: number;
  role: "user" | "assistant";
  content: string;
  task?: boolean;
  search?: boolean;
};

const promptCards = [
  {
    title: "寻找暑期科研机会",
    description: "结合年级、研究方向和时间安排",
    prompt: "帮我寻找适合本科生的暑期科研机会，先从官方实验室和学院来源开始。",
    icon: <LibraryBooksOutlined />,
  },
  {
    title: "比较实习与项目",
    description: "整理要求、时间、地点与申请成本",
    prompt: "帮我比较适合我的实习机会，并把硬性要求、软性偏好和未知信息分开。",
    icon: <WorkspacesOutlined />,
  },
  {
    title: "探索竞赛与跨领域机会",
    description: "从兴趣出发，不局限于单一类别",
    prompt: "我还不确定想参加什么，可以先通过几个问题帮我明确方向，再寻找相关竞赛和项目。",
    icon: <AutoAwesomeRounded />,
  },
];

const sourceGroups = [
  { title: "学校与学院通知", detail: "官方通知、培养方案、校内资源", icon: <LibraryBooksOutlined /> },
  { title: "实验室与课题组", detail: "研究方向、招募信息、导师主页", icon: <SourceOutlined /> },
  { title: "企业与招聘页面", detail: "实习岗位、校招与申请要求", icon: <WorkspacesOutlined /> },
  { title: "竞赛与组织方", detail: "赛事公告、规则与时间节点", icon: <BookmarkBorderRounded /> },
];

function BrandMark() {
  return (
    <Box className="brand-mark" aria-hidden="true">
      <AutoAwesomeRounded sx={{ fontSize: 19 }} />
    </Box>
  );
}

function Sidebar({
  activeNav,
  onNavigate,
  onNewConversation,
}: {
  activeNav: string;
  onNavigate: (value: string) => void;
  onNewConversation: () => void;
}) {
  const navItems = [
    { id: "workspace", label: "工作台", icon: <WorkspacesOutlined /> },
    { id: "recent", label: "最近对话", icon: <HistoryRounded /> },
    { id: "saved", label: "已保存", icon: <BookmarkBorderRounded /> },
    { id: "archive", label: "归档", icon: <ArchiveOutlined /> },
  ];

  return (
    <Box className="sidebar-content">
      <Stack direction="row" spacing={1.4} className="brand-row" sx={{ alignItems: "center" }}>
        <BrandMark />
        <Box sx={{ minWidth: 0 }}>
          <Typography className="brand-name">Campus Lumen</Typography>
          <Typography className="brand-caption">信息发现工作台</Typography>
        </Box>
      </Stack>

      <Button
        fullWidth
        variant="contained"
        startIcon={<AddRounded />}
        onClick={onNewConversation}
        className="new-chat-button"
        aria-label="新建对话"
      >
        新建对话
      </Button>

      <Typography className="nav-section-label">工作空间</Typography>
      <List disablePadding className="nav-list">
        {navItems.map((item) => (
          <ListItemButton
            key={item.id}
            selected={activeNav === item.id}
            onClick={() => onNavigate(item.id)}
            className="nav-item"
          >
            <ListItemIcon>{item.icon}</ListItemIcon>
            <ListItemText primary={item.label} />
          </ListItemButton>
        ))}
      </List>

      <Divider sx={{ my: 2.1 }} />
      <Stack direction="row" sx={{ px: 1.2, mb: 0.8, alignItems: "center", justifyContent: "space-between" }}>
        <Typography className="nav-section-label" sx={{ mb: 0 }}>项目</Typography>
        <Tooltip title="项目功能原型">
          <IconButton size="small" aria-label="添加项目" onClick={() => onNavigate("projects")}>
            <AddRounded fontSize="small" />
          </IconButton>
        </Tooltip>
      </Stack>
      <List disablePadding className="nav-list">
        <ListItemButton selected={activeNav === "projects"} onClick={() => onNavigate("projects")} className="nav-item">
          <ListItemIcon><FolderOutlined /></ListItemIcon>
          <ListItemText primary="科研与升学" secondary="示例项目" />
        </ListItemButton>
        <ListItemButton onClick={() => onNavigate("projects")} className="nav-item">
          <ListItemIcon><FolderOutlined /></ListItemIcon>
          <ListItemText primary="实习与职业" secondary="尚未开始" />
        </ListItemButton>
      </List>

      <Box sx={{ flex: 1, minHeight: 24 }} />
      <Box className="sidebar-footer">
        <Button
          fullWidth
          color="inherit"
          startIcon={<HelpOutlineRounded />}
          onClick={() => onNavigate("help")}
          className="sidebar-footer-button"
        >
          使用帮助
        </Button>
        <Button
          fullWidth
          color="inherit"
          startIcon={<SettingsOutlined />}
          onClick={() => onNavigate("settings")}
          className="sidebar-footer-button"
        >
          设置
        </Button>
        <Divider sx={{ my: 1.4 }} />
        <Stack direction="row" spacing={1.2} sx={{ px: 1, alignItems: "center" }}>
          <Avatar sx={{ width: 32, height: 32, bgcolor: "#E6ECF2", color: "#3D5D79", fontSize: 13 }}>U</Avatar>
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Typography className="account-name">本地工作区</Typography>
            <Typography className="account-caption">个人空间 · 原型</Typography>
          </Box>
          <IconButton size="small" aria-label="更多账户选项" onClick={() => onNavigate("settings")}>
            <MoreHorizRounded fontSize="small" />
          </IconButton>
        </Stack>
      </Box>
    </Box>
  );
}

function isSearchDiscoveryResponse(value: unknown): value is SearchDiscoveryResponse {
  if (!value || typeof value !== "object") return false;
  const response = value as Record<string, unknown>;
  if (typeof response.provider !== "string" || !Array.isArray(response.requestIds) ||
      !response.requestIds.every(item => typeof item === "string") ||
      !["model-expanded","direct","direct-fallback"].includes(String(response.strategy)) ||
      !(typeof response.searchTimeMs === "number") ||
      !(typeof response.costUsd === "number" || response.costUsd === null) ||
      !Array.isArray(response.queries) || !response.queries.every(item => Boolean(item && typeof item === "object" &&
        typeof (item as Record<string,unknown>).query === "string" && typeof (item as Record<string,unknown>).purpose === "string")) ||
      !Array.isArray(response.resolvedSearchTypes) || !response.resolvedSearchTypes.every(item => typeof item === "string") ||
      !Array.isArray(response.warnings) || !response.warnings.every((item) => typeof item === "string") ||
      !Array.isArray(response.notices) || !response.notices.every((item) => typeof item === "string") ||
      !Array.isArray(response.results)) return false;
  return response.results.every((item) => {
    if (!item || typeof item !== "object") return false;
    const result = item as Record<string, unknown>;
    return typeof result.rank === "number" &&
      typeof result.providerResultId === "string" &&
      typeof result.url === "string" &&
      (typeof result.title === "string" || result.title === null) &&
      (typeof result.publishedAt === "string" || result.publishedAt === null) &&
      (typeof result.author === "string" || result.author === null) &&
      (typeof result.providerScore === "number" || result.providerScore === null) &&
      Array.isArray(result.highlights) &&
      result.highlights.every((highlight) => typeof highlight === "string") &&
      Array.isArray(result.matchedQueries) && result.matchedQueries.every(query => typeof query === "string") &&
      Array.isArray(result.providerRanks) && result.providerRanks.every(rank => typeof rank === "number");
  });
}

function safeWebUrl(value: string): string | null {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}

function SourcePanel({
  onConnect,
  onSelect,
  tab,
  onTabChange,
  searchState,
  searchResults,
  searchError,
  searchMeta,
  requirements,
  comparison,
  onRestoreWorkspace,
  brief,
  selectedSearchIds,
  batchResults,
  batchLoading,
  batchError,
  onToggleSearchResult,
  onAnalyzeSelectedSources,
  onCancelBatch,
  onStopSearch,
  onSearchTask,
}: {
  onConnect: (title: string) => void;
  onSelect: (source: SelectedSource) => void;
  tab: ContextTab;
  onTabChange: (value: ContextTab) => void;
  searchState: SearchState;
  searchResults: DiscoverySearchResult[];
  searchError: string;
  searchMeta: SearchMeta | null;
  requirements: RequirementWorkspace;
  comparison: ComparisonWorkspace;
  brief:BriefWorkspace;
  onRestoreWorkspace: (goal:string,discovery?:DiscoveryCheckpoint,hasComparison?:boolean)=>void;
  selectedSearchIds: string[];
  batchResults: SourceAnalysisBatchResponse["results"];
  batchLoading: boolean;
  batchError: string;
  onToggleSearchResult: (id: string) => void;
  onAnalyzeSelectedSources: () => void;
  onCancelBatch: () => void;
  onStopSearch:()=>void;
  onSearchTask:()=>void;
}) {
  return (
    <Box className="source-panel">
      <Stack direction="row" sx={{ mb: 1.5, alignItems: "center", justifyContent: "space-between" }}>
        <Box>
          <Typography className="panel-eyebrow">WORKSPACE CONTEXT</Typography>
          <Typography variant="h4" sx={{ mt: 0.45 }}>当前工作区</Typography>
        </Box>
        <Tooltip title="工作区设置">
          <IconButton size="small" onClick={() => onConnect("工作区设置")} aria-label="工作区设置">
            <TuneRounded fontSize="small" />
          </IconButton>
        </Tooltip>
      </Stack>

      <WorkspaceControls requirements={requirements} comparison={comparison} onRestore={onRestoreWorkspace}
        discovery={{results:searchResults,selected:selectedSearchIds,meta:searchMeta,acquired:batchResults.flatMap(item=>
          item.source && (item.status==="done" || item.status==="extraction-failed") ?
            [{title:item.title,url:item.url,status:item.status,source:item.source}] : [])}}/>
      <Tabs
        value={tab}
        onChange={(_, value: ContextTab) => onTabChange(value)}
        variant="fullWidth"
        className="context-tabs"
        aria-label="工作区面板"
      >
        <Tab label="来源" value="sources" />
        <Tab label="需求" value="requirements" />
        <Tab label="比较" value="comparison" />
        <Tab label="产物" value="artifacts" />
      </Tabs>

      {tab === "sources" && (
        <Box>
          <Stack direction="row" sx={{ mb: 1.1, alignItems: "center", justifyContent: "space-between" }}>
            <Typography className="panel-section-title">公开来源</Typography>
            <Typography className="muted-count">
              {searchResults.length > 0 ? searchResults.length + " 条累计候选" : "检索与连接"}
            </Typography>
          </Stack>

          {searchState === "loading" && (
            <Paper variant="outlined" className="search-state-card">
              <CircularProgress size={18} />
              <Typography className="search-state-text">正在搜索公开来源……</Typography>
              <Button size="small" onClick={onStopSearch}>停止搜索</Button>
            </Paper>
          )}

          {searchState === "error" && (
            <Alert severity="warning" variant="outlined" className="search-error">
              {searchError}
            </Alert>
          )}

          {searchState === "success" && searchResults.length === 0 && (
            <Paper variant="outlined" className="search-state-card">
              <Typography className="search-state-text">没有找到候选来源。可以调整描述或放宽来源范围再试。</Typography>
            </Paper>
          )}

          {searchState !== "loading" && searchResults.length > 0 && (
            <Box>
              <Typography className="search-meta">
                {searchMeta?.provider ?? "Search"} · 总耗时 {searchMeta?.searchTimeMs ?? "—"} ms ·
                {searchMeta?.strategy === "model-expanded" ? "多角度查询" : searchMeta?.strategy === "direct-fallback" ? "原始查询回退" : "原始查询"}
              </Typography>
              <Typography variant="caption" color="text.secondary" sx={{display:"block",mb:.5}}>
                外部检索费用 {searchMeta?.costUsd === null || searchMeta?.costUsd === undefined ? "未知" : "约 $" + searchMeta.costUsd.toFixed(3)}（不含模型规划） · 搜索摘要尚未核验
              </Typography>
              {searchMeta?.queries.map((query,index)=><Typography key={index} variant="caption" color="text.secondary" sx={{display:"block",mb:.35}}>
                检索角度 {index+1}：{query.query} · {query.purpose}
              </Typography>)}
              {searchMeta?.notices.map((notice, index) => (
                <Alert key={"notice-" + index} severity="info" variant="outlined" className="search-error">{notice}</Alert>
              ))}
              {searchMeta?.warnings.map((warning, index) => (
                <Alert key={"warning-" + index} severity="warning" variant="outlined" className="search-error">{warning}</Alert>
              ))}
              <Stack spacing={1} sx={{position:"sticky",top:0,zIndex:1,bgcolor:"background.default",py:1}}>
                {batchResults.some(item=>item.source) && <Button variant="outlined" onClick={()=>onTabChange("comparison")}>查看已保存候选并比较</Button>}
                <Typography variant="caption" color="text.secondary">勾选公开来源，获取后会保存快照，并将选定正文发送给配置的模型。</Typography>
                {batchLoading
                  ? <Button variant="outlined" onClick={onCancelBatch}>取消全文获取</Button>
                  : <Button variant="contained" disabled={!selectedSearchIds.length} onClick={onAnalyzeSelectedSources}>
                      获取全文并分析（{selectedSearchIds.length}/5）
                    </Button>}
              </Stack>
              <Stack spacing={1}>
                {searchResults.map((result) => {
                  const href = safeWebUrl(result.url);
                  return (
                    <Paper key={canonicalSearchResultKey(result.url)} variant="outlined" className="search-result-card">
                      <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between", mb: 0.7 }}>
                        <Typography className="search-result-rank">来源 {result.rank}</Typography>
                        <Typography className="search-result-date">
                          {result.publishedAt ? "日期（未核验） " + result.publishedAt : "日期未知"}
                        </Typography>
                      </Stack>
                      {href ? (
                        <Typography
                          component="a"
                          href={href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="search-result-link"
                        >
                          {result.title ?? result.url}
                        </Typography>
                      ) : (
                        <Typography className="search-result-link">{result.title ?? "无法打开的来源链接"}</Typography>
                      )}
                      {result.highlights.length > 0 ? result.highlights.slice(0, 2).map((highlight, index) => (
                        <Typography key={index} className="search-result-snippet">{highlight}</Typography>
                      )) : (
                        <Typography className="search-result-snippet">该结果没有返回摘要。</Typography>
                      )}
                      {(() => {
                        const acquired = batchResults.find(item => canonicalSearchResultKey(item.url) === canonicalSearchResultKey(result.url) && item.source);
                        return <>
                          <Typography className="search-result-footnote">
                            {acquired ? "已保存全文快照" : "搜索摘要 · 尚未获取并核验原文"} · {result.matchedQueries.length} 条查询命中
                          </Typography>
                          {acquired?.source ? <Stack direction="row" sx={{alignItems:"center",justifyContent:"space-between",flexWrap:"wrap"}}>
                            <Typography variant="caption" color="success.main">全文已保存 · {acquired.source.contentCharacters} 字符</Typography>
                            <Button size="small" onClick={() => onSelect({kind:"local",source:{
                              versionId:acquired.source!.sourceVersionId,title:acquired.source!.title,url:acquired.source!.url,
                              kind:"public-discovery",acquiredAt:acquired.source!.acquiredAt,characters:acquired.source!.contentCharacters,
                            },...(acquired.extraction ? {analysis:{source:acquired.source!,extraction:acquired.extraction}} : {})})}>
                              查看已保存快照
                            </Button>
                          </Stack> : href?.startsWith("https://") ? <Stack direction="row" sx={{alignItems:"center",justifyContent:"space-between",flexWrap:"wrap"}}>
                            <FormControlLabel
                              control={<Checkbox size="small" checked={selectedSearchIds.includes(result.url)}
                                disabled={batchLoading || (!selectedSearchIds.includes(result.url) && selectedSearchIds.length >= 5)}
                                onChange={() => onToggleSearchResult(result.url)} />}
                              label="加入全文获取"
                            />
                            <Button size="small" onClick={() => onSelect({ kind: "search", source: result })}>查看来源详情</Button>
                          </Stack> : <Typography variant="caption" color="text.secondary" sx={{display:"block",mt:.5}}>
                            暂不支持全文获取：目前仅接受公开 HTTPS 链接；该结果仍可打开网页查看。
                          </Typography>}
                        </>;
                      })()}
                    </Paper>
                  );
                })}
              </Stack>
              <Stack spacing={1} sx={{mt:1.5}}>

                {batchError && <Alert severity="warning">{batchError}</Alert>}
                {batchResults.length > 0 && <Stack spacing={1}>
                  <Typography variant="subtitle2">已获取资料</Typography>
                  {batchResults.map((item,index) => <Paper key={item.url} variant="outlined" sx={{p:1.3}}>
                    <Typography variant="body2" sx={{fontWeight:600}}>{item.title}</Typography>
                    <Typography variant="caption" color="text.secondary">
                      {batchStatusLabels[item.status]}
                    </Typography>
                    {item.source && <Typography variant="caption" color="text.secondary" sx={{display:"block",overflowWrap:"anywhere"}}>
                      版本 {item.source.sourceVersionId.slice(0,16)}… · {item.source.contentCharacters} 字符
                      {item.source.reportedPublishedAt ? " · 来源标注日期（未核验） " + item.source.reportedPublishedAt : ""}
                    </Typography>}
                    {item.extraction?.proposals.slice(0,3).map(proposal=><Box key={proposal.id} sx={{mt:1}}>
                      <Typography variant="body2">{proposal.statement}</Typography>
                      {proposal.evidence.slice(0,1).map(e=><Typography key={e.start} variant="caption" color="text.secondary" sx={{display:"block",borderLeft:2,borderColor:"primary.light",pl:1,mt:.4}}>
                        “{e.quote}”
                      </Typography>)}
                      {!proposal.evidence.length && <Typography variant="caption" color="text.secondary">未定位到精确原文</Typography>}
                    </Box>)}
                    {item.extraction && <Typography variant="caption" color="text.secondary" sx={{display:"block",mt:.7}}>
                      {item.extraction.textCoverage === "full" ? "已处理快照全文" : "仅处理部分文本"} · 引用位置已校验，语义仍待核验
                    </Typography>}
                    {item.source && <Button size="small" sx={{mt:1}}
                      onClick={() => onSelect({kind:"local",source:{
                        versionId:item.source!.sourceVersionId,title:item.source!.title,url:item.source!.url,
                        kind:"public-discovery",acquiredAt:item.source!.acquiredAt,characters:item.source!.contentCharacters,
                      },...(item.extraction ? {analysis:{source:item.source!,extraction:item.extraction}} : {})})}>
                      {item.status === "extraction-failed" ? "查看快照 / 重试提取" : "查看快照与提取证据"}
                    </Button>}
                  </Paper>)}

                </Stack>}
              </Stack>
            </Box>
          )}

          {searchState === "idle" && (
            <Stack spacing={0.8}>
              {sourceGroups.map((source) => (
                <Paper
                  key={source.title}
                  variant="outlined"
                  className="source-row"
                  onClick={() => onConnect(source.title)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") onConnect(source.title);
                  }}
                >
                  <Box className="source-icon">{source.icon}</Box>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography className="source-title">{source.title}</Typography>
                    <Typography className="source-description">{source.detail}</Typography>
                  </Box>
                  <ChevronRightRounded sx={{ color: "text.disabled", fontSize: 19 }} />
                </Paper>
              ))}
            </Stack>
          )}

          <Button
            fullWidth
            variant="outlined"
            startIcon={<AddRounded />}
            onClick={() => onConnect("连接信息源")}
            className="connect-source-button"
          >
            连接信息源
          </Button>
          <LocalSources onSelect={onSelect} />
          <Box className="prototype-note">
            <Typography className="prototype-note-title">来源与证据</Typography>
            <Typography className="prototype-note-text">
              搜索摘要只用于发现候选页面，不等于已核验的证据。重要结论仍需获取原文并检查具体出处。
            </Typography>
          </Box>
        </Box>
      )}

      {tab === "requirements" && <>
        <RequirementPanel workspace={requirements} />
        {requirements.text.trim().length>=2 &&
          <Button fullWidth variant="contained" sx={{mt:1}} disabled={requirements.loading || searchState==="loading"}
            onClick={onSearchTask}>用已确认条件搜索</Button>}
        <Button fullWidth variant="outlined" onClick={() => onTabChange("comparison")}>进入候选比较</Button>
      </>}
      {tab === "comparison" && <ComparisonPanel workspace={comparison} requirements={requirements.confirmed} />}

      {tab === "artifacts" && <Stack spacing={1.5}>
        <BriefLibrary w={brief}/>
        <Divider/>
        <Stack spacing={0.75}>
          <Typography variant="subtitle2">机会对比表</Typography>
          <Typography variant="body2">对照已确认条件，查看各候选的依据和差异。</Typography>
          <Button variant="outlined" aria-label="创建机会对比表" onClick={()=>onConnect("创建：机会对比表")}>前往比较</Button>
          <Typography variant="subtitle2">申请清单</Typography>
          <Typography variant="body2">在研究简报的「核查与行动」中勾选待办，记录你的决定。</Typography>
        </Stack>
      </Stack>}

      <Divider sx={{ my: 2.2 }} />
      <Typography className="panel-section-title" sx={{ mb: 1.1 }}>工作原则</Typography>
      <Stack spacing={1.25}>
        <Stack direction="row" spacing={1.1} sx={{ alignItems: "flex-start" }}>
          <Box className="principle-dot" />
          <Box>
            <Typography className="principle-title">保留未知</Typography>
            <Typography className="principle-description">信息不足时，不把未知直接当成不符合。</Typography>
          </Box>
        </Stack>
        <Stack direction="row" spacing={1.1} sx={{ alignItems: "flex-start" }}>
          <Box className="principle-dot" />
          <Box>
            <Typography className="principle-title">证据可追溯</Typography>
            <Typography className="principle-description">重要结论可以回到来源和原文位置。</Typography>
          </Box>
        </Stack>
      </Stack>
    </Box>
  );
}
export default function App() {
  const muiTheme = useTheme();
  const isMobile = useMediaQuery(muiTheme.breakpoints.down("lg"));
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [mobileSourcesOpen, setMobileSourcesOpen] = useState(false);
  const [sourcesVisible, setSourcesVisible] = useState(true);
  const [contextTab, setContextTab] = useState<ContextTab>("sources");
  const [searchState, setSearchState] = useState<SearchState>("idle");
  const [searchResults, setSearchResults] = useState<DiscoverySearchResult[]>([]);
  const [searchError, setSearchError] = useState("");
  const [searchMeta, setSearchMeta] = useState<SearchMeta | null>(null);
  const [selectedSearchIds, setSelectedSearchIds] = useState<string[]>([]);
  const [batchResults, setBatchResults] = useState<SourceAnalysisBatchResponse["results"]>([]);
  const [batchLoading, setBatchLoading] = useState(false);
  const [batchError, setBatchError] = useState("");
  const activeBatch = useRef<AbortController | null>(null);
  const [activeNav, setActiveNav] = useState("workspace");
  const [composer, setComposer] = useState("");
  const requirements = useRequirementWorkspace();
  const comparison = useComparison();
  const brief=useBrief(comparison,requirements);
  const reveal=(tab:ContextTab)=>{
    setContextTab(tab);
    setSourcesVisible(true);
    if (isMobile) setMobileSourcesOpen(true);
  };
  const [messages, setMessages] = useState<Message[]>([]);
  const [sourceDialog, setSourceDialog] = useState("");
  const [selectedSource, setSelectedSource] = useState<SelectedSource | null>(null);
  const [searchConfirmOpen, setSearchConfirmOpen] = useState(false);
  const [pendingSearchQuery, setPendingSearchQuery] = useState("");
  const [editingSearch,setEditingSearch]=useState(false);
  const composerRef = useRef<HTMLInputElement | null>(null);
  const activeSearch = useRef<AbortController | null>(null);
  useEffect(() => () => { activeSearch.current?.abort(); activeBatch.current?.abort(); }, []);

  const navigate = (value: string) => {
    setActiveNav(value);
    setMobileNavOpen(false);
    if (value==="saved") { reveal("artifacts"); return; }
    if (value !== "workspace") {
      setSourceDialog(
        value === "recent" ? "最近对话" :
        value === "archive" ? "归档" :
        value === "projects" ? "项目空间" :
        value === "settings" ? "设置" : "使用帮助",
      );
    }
  };

  const newConversation = () => {
    activeSearch.current?.abort(); activeBatch.current?.abort(); setBatchLoading(false);
    requirements.reset();
    comparison.reset();
    setSelectedSource(null);
    setMessages([]);
    setComposer("");
    setActiveNav("workspace");
    setMobileNavOpen(false);
    setSearchState("idle");
    setSearchResults([]);
    setSearchError("");
    setSearchMeta(null);
    setSelectedSearchIds([]); setBatchResults([]); setBatchError("");
    setContextTab("sources");
  };

  const restoreWorkspaceView = (goal:string,discovery?:DiscoveryCheckpoint,hasComparison=false) => {
    activeSearch.current?.abort(); activeBatch.current?.abort(); setBatchLoading(false);
    setSelectedSource(null);
    setSourceDialog("");
    setSearchState(discovery?.results.length ? "success" : "idle");
    setSearchResults(discovery?.results??[]);
    setSearchError("");
    setSearchMeta(discovery?.meta??null);
    setSelectedSearchIds(discovery?.selected??[]);
    setBatchResults(discovery?.acquired??[]); setBatchError("");
    const title=goal || discovery?.meta?.queries[0]?.query;
    setMessages(title ? [{id:Date.now(),role:"user",content:title},{id:Date.now()+1,role:"assistant",task:true,
      content:discovery?"已恢复上次保存的候选和选择。检索结果未自动刷新，确认后可继续获取。":"已恢复本地工作区。可以核对条件或继续未完成的评估。"}] : []);
    setComposer("");
    setActiveNav("workspace");
    setContextTab(discovery && !hasComparison ? "sources" : "comparison");
    setSourcesVisible(true);
    if (isMobile) setMobileSourcesOpen(true);
  };

  const startInformationTask = (input?: string) => {
    const goal = (input ?? composer).trim();
    if (!goal || goal.length > 8000 || requirements.loading || comparison.loading) return;
    activeSearch.current?.abort(); activeBatch.current?.abort(); setBatchLoading(false);
    // Explicit task start; do not submit a live web search containing personal constraints.
    requirements.reset();
    comparison.reset();
    setSelectedSource(null);
    setSearchState("idle"); setSearchResults([]); setSearchMeta(null); setSearchError("");
    setSelectedSearchIds([]); setBatchResults([]); setBatchError("");
    setComposer("");
    setMessages([
      { id: Date.now(), role: "user", content: goal },
      { id: Date.now()+1, role: "assistant", task: true,
        content: "已启动信息任务。先确认你在意的条件，再搜索公开来源或使用已保存的资料。比较完成后可以生成简报。" },
    ]);
    setContextTab("requirements");
    setSourcesVisible(true);
    if (isMobile) setMobileSourcesOpen(true);
    void requirements.generate(goal);
    void comparison.refresh();
  };

  const openRequirements = () => {
    if (composer.trim()) requirements.editText(composer.trim());
    setContextTab("requirements");
    setSourcesVisible(true);
    if (isMobile) setMobileSourcesOpen(true);
  };

  const requestSearchConfirmation = (input?: string) => {
    const query = (input ?? composer).trim();
    if (query.length < 2 || searchState === "loading") return;
    setEditingSearch(false);
    setPendingSearchQuery(query);
    setSearchConfirmOpen(true);
  };

  const sendMessage = () => {
    const content = composer.trim();
    if (!content) return;
    if (messages.length === 0) {
      startInformationTask(content);
      return;
    }
    requestSearchConfirmation(content);
  };

  const searchPublicSources = async (taskQuery?: string) => {
    const query = (taskQuery ?? composer).trim();
    if (query.length < 2 || query.length > 4000 || searchState === "loading") return;
    activeSearch.current?.abort(); activeBatch.current?.abort(); setBatchLoading(false);
    const controller = new AbortController();
    activeSearch.current = controller;
    const now = Date.now();
    const assistantId = now + 1;
    setMessages((current) => [
      ...current,
      { id: now, role: "user", content: query },
      { id: assistantId, role: "assistant", content: "正在搜索公开来源……" },
    ]);
    if (composer.trim() === query) setComposer("");
    setSearchState("loading");
    setSearchError("");
    setContextTab("sources");
    setSourcesVisible(true);
    if (isMobile) setMobileSourcesOpen(true);

    try {
      const response = await fetch("/api/search/discover", {
        method: "POST", signal: controller.signal,
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          query,
          confirmedRequirements: requirements.confirmed.filter(r=>r.importance!=="unresolved"),
          limit: 8,
        }),
      });
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const message = response.status === 503
          ? "搜索服务尚未配置。请在本机 .env 设置 EXA_API_KEY，并重启 API 服务。"
          : response.status === 502
            ? "搜索服务暂时不可用，请稍后重试。"
            : "搜索请求未完成。";
        throw new Error(message);
      }
      if (!isSearchDiscoveryResponse(payload)) {
        throw new Error("搜索服务返回了无法识别的结果格式。");
      }
      if (controller.signal.aborted) return;
      const result = payload;
      const mergedResults = mergeDiscoveryResults(searchResults, result.results);
      const addedCount = mergedResults.length - searchResults.length;
      setSearchResults(mergedResults);
      setSearchMeta(previous => previous ? ({
        provider: result.provider,
        searchTimeMs: previous.searchTimeMs + result.searchTimeMs,
        warnings: [...new Set([...previous.warnings, ...result.warnings])],
        notices: [...new Set([...previous.notices, ...result.notices])],
        strategy: previous.strategy === "model-expanded" || result.strategy === "model-expanded"
          ? "model-expanded" : result.strategy,
        queries: [...new Map([...previous.queries, ...result.queries].map(item => [item.query, item])).values()],
        costUsd: previous.costUsd === null || result.costUsd === null ? null : previous.costUsd + result.costUsd,
      }) : ({
        provider: result.provider,
        searchTimeMs: result.searchTimeMs,
        warnings: result.warnings,
        notices: result.notices,
        strategy: result.strategy,
        queries: result.queries,
        costUsd: result.costUsd,
      }));
      setSearchState("success");
      setMessages((current) => current.map((message) => message.id === assistantId
        ? {
            ...message,
            search: true,
            content: result.results.length
              ? "本轮新增 " + addedCount + " 条候选来源，当前任务累计 " + mergedResults.length + " 条。你可以在「来源」勾选要读取的页面。摘要尚未核验原文。"
              : "本轮搜索没有返回新候选来源。此前结果仍保留，可以调整描述再试。",
          }
        : message));
    } catch (error) {
      if (controller.signal.aborted) return;
      const message = error instanceof TypeError
        ? "本地 API 尚未连接。请在另一个终端运行 bun run server:dev。"
        : error instanceof Error ? error.message : "搜索请求未完成。";
      setSearchState("error");
      setSearchError(message);
      setMessages((current) => current.map((item) => item.id === assistantId ? { ...item, content: message } : item));
    }
  };

  const stopSearch=()=>{
    activeSearch.current?.abort();
    setSearchState(searchResults.length?"success":"idle");
    setMessages(old=>old.map((m,i)=>i===old.length-1 && m.role==="assistant" ?
      {...m,content:"这次检索已停止，已显示的候选仍保留。"}:m));
  };

  const toggleSearchResult = (id: string) => {
    setSelectedSearchIds(current => current.includes(id)
      ? current.filter(value => value !== id)
      : current.length < 5 ? [...current, id] : current);
  };

  const analyzeSelectedSources = async () => {
    const selected = searchResults.filter(result => selectedSearchIds.includes(result.url));
    if (!selected.length || selected.length > 5 || batchLoading) return;
    activeBatch.current?.abort();
    const controller = new AbortController();
    activeBatch.current = controller;
    setBatchLoading(true); setBatchError("");
    try {
      const response = await fetch("/api/sources/analyze-batch", {
        method:"POST", signal:controller.signal,
        headers:{"content-type":"application/json"},
        body:JSON.stringify({sources:selected.map(source=>({
          url:source.url,title:(source.title || source.url).slice(0,200),kind:"public-discovery",
        })),confirmedRequirements:requirements.confirmed.filter(r=>r.importance!=="unresolved")}),
      });
      if (!response.ok) throw new Error(response.status === 503
        ? "全文获取、快照存储或模型服务尚未配置。"
        : "批量获取未完成，请检查来源或稍后重试。");
      const payload = await response.json() as SourceAnalysisBatchResponse;
      const statuses = new Set(["done","not-returned","retrieval-failed","persistence-failed","extraction-failed","cancelled"]);
      if (typeof payload.provider !== "string" || !Array.isArray(payload.results) ||
          payload.results.length !== selected.length ||
          payload.results.some(item => !selected.some(source => source.url === item.url) ||
            typeof item.title !== "string" || !statuses.has(item.status) ||
            (item.source !== undefined && typeof item.source.sourceVersionId !== "string") ||
            (item.extraction !== undefined && !Array.isArray(item.extraction.proposals)))) {
        throw new Error("批量分析结果格式异常。");
      }
      if (controller.signal.aborted) return;
      setBatchResults(previous => [...new Map([...previous, ...payload.results].map(item => [canonicalSearchResultKey(item.url), item])).values()]);
      setSelectedSearchIds([]);
      const acquired=payload.results.flatMap(item => item.source ? [item.source.sourceVersionId] : []);
      if (acquired.length) await comparison.refresh([...new Set([...acquired,...comparison.selected])]);
    } catch (error) {
      if (!controller.signal.aborted) setBatchError(error instanceof Error ? error.message : "批量获取未完成。");
    } finally {
      if (!controller.signal.aborted) setBatchLoading(false);
    }
  };

  const fillPrompt = (prompt: string) => {
    setComposer(prompt);
    composerRef.current?.focus();
  };

  const openSourcePanel = () => {
    if (isMobile) setMobileSourcesOpen(true);
    else setSourcesVisible((visible) => !visible);
  };

  const sidebar = (
    <Sidebar
      activeNav={activeNav}
      onNavigate={navigate}
      onNewConversation={newConversation}
    />
  );

  return (
    <Box className="app-shell">
      <Drawer
        variant={isMobile ? "temporary" : "permanent"}
        open={isMobile ? mobileNavOpen : true}
        onClose={() => setMobileNavOpen(false)}
        className="left-drawer"
        sx={{
          width: isMobile ? 272 : 256,
          flexShrink: 0,
          "& .MuiDrawer-paper": {
            width: isMobile ? 272 : 256,
            boxSizing: "border-box",
            borderRight: "1px solid",
            borderColor: "divider",
            bgcolor: "#FAFBFC",
          },
        }}
      >
        {sidebar}
      </Drawer>

      <Box component="main" className="main-shell">
        <Box component="header" className="topbar">
          <Stack direction="row" spacing={1.1} sx={{ minWidth: 0, alignItems: "center" }}>
            {isMobile && (
              <IconButton onClick={() => setMobileNavOpen(true)} aria-label="打开导航">
                <MenuRounded />
              </IconButton>
            )}
            <Box sx={{ minWidth: 0 }}>
              <Typography className="topbar-title">工作台</Typography>
              <Typography className="topbar-subtitle">把信息整理成可以判断的依据</Typography>
            </Box>
          </Stack>
          <Stack direction="row" spacing={0.8} sx={{ alignItems: "center" }}>
            <Chip size="small" label="Preview" className="preview-chip" />
            <Tooltip title="搜索">
              <IconButton aria-label="搜索" onClick={() => composerRef.current?.focus()}>
                <SearchRounded />
              </IconButton>
            </Tooltip>
            <Tooltip title="当前工作区信息">
              <IconButton aria-label="切换信息源面板" onClick={openSourcePanel}>
                <SourceOutlined />
              </IconButton>
            </Tooltip>
            <Avatar className="topbar-avatar">U</Avatar>
          </Stack>
        </Box>

        <Box className={sourcesVisible ? "workspace-content" : "workspace-content no-sources"}>
          <Box className="center-column">
            <Stack direction="row" spacing={1} className="breadcrumb" sx={{ alignItems: "center" }}>
              <Typography>工作空间</Typography>
              <ChevronRightRounded sx={{ fontSize: 15 }} />
              <Typography color="text.primary">{messages.length?"当前任务":"新对话"}</Typography>
            </Stack>

            {messages.length === 0 ? (
              <Box className="welcome-area">
                <Box className="welcome-kicker">
                  <BrandMark />
                  <Typography>从探索开始，不必先有完整答案</Typography>
                </Box>
                <Typography variant="h1" className="welcome-title">
                  让信息主动找到你。
                </Typography>
                <Typography className="welcome-subtitle">
                  说说你正在寻找什么。我们会逐步澄清目标、发现信息来源，再把证据和不确定性整理清楚。
                </Typography>

                <Paper variant="outlined" className="composer-card">
                  <TextField
                    inputRef={composerRef}
                    fullWidth
                    multiline
                    minRows={2}
                    maxRows={6}
                    variant="standard"
                    placeholder="例如：我想找适合本科生的暑期科研机会……"
                    value={composer}
                    onChange={(event) => setComposer(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && !event.shiftKey) {
                        event.preventDefault();
                        sendMessage();
                      }
                    }}
                    slotProps={{ input: { disableUnderline: true } }}
                  />
                  <Stack direction="row" sx={{ mt: 1.5, alignItems: "center", justifyContent: "space-between" }}>
                    <Stack direction="row" spacing={0.8} useFlexGap sx={{ flexWrap: "wrap" }}>
                      <Tooltip title="先通过简短问题明确目标与约束" describeChild>
                        <Chip
                          icon={<AutoAwesomeRounded />}
                          label="帮我明确需求"
                          aria-label="帮我明确需求"
                          onClick={openRequirements}
                          className="composer-action-chip"
                        />
                      </Tooltip>
                      <Tooltip title="允许后续连接经授权的信息来源">
                        <Chip
                          icon={<SourceOutlined />}
                          label="信息来源"
                          onClick={openSourcePanel}
                          className="composer-action-chip"
                        />
                      </Tooltip>
                      <Tooltip title="搜索前可检查将发送给外部搜索服务的任务描述和已确认条件。请勿包含个人敏感信息。">
                        <span>
                          <Button
                            size="small"
                            startIcon={<SearchRounded />}
                            disabled={composer.trim().length < 2 || composer.trim().length > 4000 || searchState === "loading"}
                            onClick={() => requestSearchConfirmation()}
                            className="composer-action-button"
                            aria-label="搜索公开来源"
                          >
                            搜索公开来源
                          </Button>
                        </span>
                      </Tooltip>
                    </Stack>

                  </Stack>
                </Paper>
                <Stack direction="row" useFlexGap sx={{mt:1,flexWrap:"wrap",alignItems:"center",gap:1}}>
                  <Button variant="contained" disabled={!composer.trim() || composer.trim().length > 8000 || requirements.loading || comparison.loading} onClick={() => startInformationTask()}>启动信息任务</Button>
                  <Typography variant="caption" color="text.secondary">将目标发送给模型并加载此前保存的候选资料；不会自动搜索外部网站。</Typography>
                </Stack>
                <Typography className="search-privacy-note">搜索前会展示即将发送给外部搜索服务的任务描述和已确认条件。当前默认不启用 AI 查询扩展；未确认条件不会参与检索。</Typography>

                <Stack direction="row" className="suggestion-heading" sx={{ alignItems: "center", justifyContent: "space-between" }}>
                  <Typography className="suggestion-title">可以从这些方向开始</Typography>
                  <Typography className="suggestion-caption">示例问题</Typography>
                </Stack>
                <Box className="prompt-grid">
                  {promptCards.map((card) => (
                    <Paper
                      key={card.title}
                      variant="outlined"
                      className="prompt-card"
                      onClick={() => fillPrompt(card.prompt)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") fillPrompt(card.prompt);
                      }}
                    >
                      <Box className="prompt-card-icon">{card.icon}</Box>
                      <Typography className="prompt-card-title">{card.title}</Typography>
                      <Typography className="prompt-card-description">{card.description}</Typography>
                      <ChevronRightRounded className="prompt-card-arrow" />
                    </Paper>
                  ))}
                </Box>

                <Box className="principle-strip">
                  <AutoAwesomeRounded sx={{ fontSize: 18, color: "primary.main" }} />
                  <Typography>
                    不确定的信息会被保留下来。你可以随时补充条件、改变方向或打断当前任务。
                  </Typography>
                </Box>
              </Box>
            ) : (
              <Box className="conversation-area">
                <Stack spacing={2.2}>
                  {messages.map((message) => (
                    <Stack key={message.id} direction="row" spacing={1.2} sx={{ justifyContent: message.role === "user" ? "flex-end" : "flex-start", alignItems: "flex-start" }}>
                      {message.role === "assistant" && <BrandMark />}
                      <Paper
                        variant="outlined"
                        className={message.role === "user" ? "message-bubble user-message" : "message-bubble assistant-message"}
                      >
                        <Typography>{message.content}</Typography>
                        {message.role === "assistant" && (message.task || message.search) && (
                          <Typography className="message-footnote">{message.task ? "信息任务 · 需求与资料准备" : "公开来源检索 · 搜索摘要尚待全文核验"}</Typography>
                        )}
                      </Paper>
                    </Stack>
                  ))}
                </Stack>
                {messages.some(m => m.task) && <Paper variant="outlined" sx={{p:2,mt:2}}>
                  <Typography variant="subtitle1">{brief.canOpportunity || brief.canSource ? "比较已完成，可以生成简报" :
                    batchLoading ? "正在获取全文，完成后可比较" : batchResults.some(item=>item.source) ? "选择资料或具体机会进行比较" :
                    searchResults.length ? "挑选与你相关的来源" : requirements.confirmed.length ? "核对后搜索公开资料" : "先确认需求，再开始查找"}</Typography>
                  <Typography variant="body2">需求理解：{requirements.loading ? "进行中" : requirements.confirmed.length ? requirements.confirmed.length + " 项已确认" : requirements.proposal ? "建议待确认" : requirements.error ? "未完成，可手动补充" : "待补充"}；公开资料：{comparison.refreshing ? "加载中" : comparison.error && !comparison.sources.length ? "加载或比较未完成" : comparison.sources.length + " 份"}。{searchResults.length>0 && "检索候选 "+searchResults.length+" 条。"}</Typography>
                  <Stack direction="row" useFlexGap sx={{gap:1,flexWrap:"wrap",mt:1}}>
                    {searchResults.length>0 && <Button size="small" variant="outlined" onClick={()=>reveal("sources")}>挑选来源并获取全文</Button>}
                    <Button size="small" onClick={() => {setContextTab("requirements");setSourcesVisible(true);if(isMobile)setMobileSourcesOpen(true);}}>确认需求</Button>
                    <Button size="small" disabled={searchState === "loading" || requirements.loading || requirements.text.trim().length < 2 || requirements.text.length > 4000} onClick={() => requestSearchConfirmation(requirements.text)}>搜索本任务公开来源</Button>
                    <Button size="small" onClick={() => {setContextTab("comparison");setSourcesVisible(true);if(isMobile)setMobileSourcesOpen(true);}}>选择候选并比较</Button>
                    <Typography variant="caption" color="text.secondary">搜索前会展示本次将发送的描述和已确认条件；未确认条件不会参与检索。</Typography>
                    {(requirements.loading || comparison.loading) && <Button size="small" onClick={() => {requirements.cancel();comparison.cancel();}}>停止分析</Button>}
                  </Stack>
                </Paper>}
                {(brief.canOpportunity || brief.canSource || brief.active) && <Stack direction="row" useFlexGap sx={{flexWrap:"wrap",gap:1,mt:1}}>
                  {brief.canOpportunity && <Button variant="contained" onClick={()=>brief.create("opportunity")}>生成机会简报</Button>}
                  {brief.canSource && <Button variant="outlined" onClick={()=>brief.create("source")}>生成资料简报</Button>}
                  {brief.active && <Button onClick={()=>brief.show(brief.active!)}>打开简报并追问</Button>}
                </Stack>}
                <Paper variant="outlined" className="composer-card conversation-composer">
                  <TextField
                    inputRef={composerRef}
                    fullWidth
                    multiline
                    minRows={2}
                    maxRows={5}
                    variant="standard"
                    placeholder="补充条件，或描述下一轮检索目标……"
                    value={composer}
                    onChange={(event) => setComposer(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && !event.shiftKey) {
                        event.preventDefault();
                        sendMessage();
                      }
                    }}
                    slotProps={{ input: { disableUnderline: true } }}
                  />
                  <Stack direction="row" sx={{ mt: 1, alignItems: "center", justifyContent: "space-between" }}>
                    <Button size="small" onClick={openRequirements}>帮我明确需求</Button>
                    <Tooltip title="搜索前可检查将发送给外部搜索服务的任务描述和已确认条件。请勿包含个人敏感信息。">
                      <span>
                        <Button size="small" startIcon={<SearchRounded />} disabled={composer.trim().length < 2 || composer.trim().length > 4000 || searchState === "loading"} onClick={() => requestSearchConfirmation()}>
                          搜索公开来源
                        </Button>
                      </span>
                    </Tooltip>

                  </Stack>
                </Paper>
              </Box>
            )}

            <Box className="main-footer">
              <Typography>Campus Lumen 是独立开发中的信息工作台原型，并非学校官方服务。</Typography>
              <Typography>原型阶段 · 示例交互与数据不代表实时检索结果</Typography>
            </Box>
          </Box>

          {!isMobile && sourcesVisible && (
            <Box component="aside" className="right-column">
              <SourcePanel
                onConnect={setSourceDialog}
                onSelect={setSelectedSource}
                tab={contextTab}
                onTabChange={setContextTab}
                searchState={searchState}
                searchResults={searchResults}
                searchError={searchError}
                searchMeta={searchMeta}
                requirements={requirements}
                comparison={comparison}
                brief={brief} onRestoreWorkspace={restoreWorkspaceView}
                selectedSearchIds={selectedSearchIds}
                batchResults={batchResults}
                batchLoading={batchLoading}
                batchError={batchError}
                onToggleSearchResult={toggleSearchResult}
                onAnalyzeSelectedSources={analyzeSelectedSources}
                onStopSearch={stopSearch} onSearchTask={()=>requestSearchConfirmation(requirements.text)}
                onCancelBatch={() => {activeBatch.current?.abort();setBatchLoading(false);setBatchError("已请求取消；服务端已完成保存的快照会保留。");}}
              />
            </Box>
          )}
        </Box>
      </Box>

      <Drawer
        anchor="right"
        open={mobileSourcesOpen}
        onClose={() => setMobileSourcesOpen(false)}
        sx={{ "& .MuiDrawer-paper": { width: "min(360px, 92vw)", p: 2.5 } }}
      >
        <Stack direction="row" sx={{ justifyContent: "flex-end" }}>
          <IconButton onClick={() => setMobileSourcesOpen(false)} aria-label="关闭信息源面板">
            <CloseRounded />
          </IconButton>
        </Stack>
        <SourcePanel
          onConnect={(title) => { setSourceDialog(title); }}
          onSelect={(source) => { setSelectedSource(source); }}
          tab={contextTab}
          onTabChange={setContextTab}
          searchState={searchState}
          searchResults={searchResults}
          searchError={searchError}
          searchMeta={searchMeta}
                requirements={requirements}
                comparison={comparison}
                brief={brief} onRestoreWorkspace={restoreWorkspaceView}
                selectedSearchIds={selectedSearchIds}
                batchResults={batchResults}
                batchLoading={batchLoading}
                batchError={batchError}
                onToggleSearchResult={toggleSearchResult}
                onAnalyzeSelectedSources={analyzeSelectedSources}
                onStopSearch={stopSearch} onSearchTask={()=>requestSearchConfirmation(requirements.text)}
                onCancelBatch={() => {activeBatch.current?.abort();setBatchLoading(false);setBatchError("已请求取消；服务端已完成保存的快照会保留。");}}
        />
      </Drawer>

      <OpportunityDialog onBrief={brief.canOpportunity?()=>brief.create("opportunity"):undefined}
        briefError={brief.error} sources={comparison.sources} requirements={requirements.confirmed} workspace={comparison.opportunities} selected={comparison.selected} onOpenSnapshot={(source,evidence)=>setSelectedSource({
        kind:"local",source:{versionId:source.versionId,title:source.title,url:source.url,kind:"public-discovery",acquiredAt:source.acquiredAt,characters:0},
        focusEvidence:evidence,
      })} />
      <ComparisonDialog onBrief={brief.canSource?()=>brief.create("source"):undefined}
        briefError={brief.error} workspace={comparison} requirements={requirements.confirmed} onOpenSnapshot={(source,evidence)=>setSelectedSource({
        kind:"local",source:{versionId:source.versionId,title:source.title,url:source.url,kind:"public-discovery",acquiredAt:source.acquiredAt,characters:0},
        focusEvidence:evidence,
      })} />
      <Dialog open={searchConfirmOpen} onClose={() => setSearchConfirmOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>确认发送检索请求</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={1.5}>
            <Typography variant="body2">确认后，以下任务描述与已确认条件将发送给配置的外部搜索服务（当前为 Exa），用于发现和排序公开来源。当前默认不启用 AI 查询扩展。</Typography>
            <Typography variant="subtitle2">本轮任务描述</Typography>
            {editingSearch ?
              <TextField autoFocus multiline label="本次检索描述" value={pendingSearchQuery}
                onChange={e=>setPendingSearchQuery(e.target.value)} slotProps={{htmlInput:{maxLength:4000}}}
                helperText="只修改本次检索的文字，原始需求保留。"/> :
              <Box>
                <Paper variant="outlined" sx={{p:1.5,whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{pendingSearchQuery}</Paper>
                <Button size="small" onClick={()=>setEditingSearch(true)}>编辑检索描述</Button>
              </Box>}
            {pendingSearchQuery.trim().length>4000 && <Alert severity="info">请编辑检索描述，将其精简到 4000 字以内。</Alert>}
            {requirements.confirmed.filter(r=>r.importance!=="unresolved").length>12 && <Alert severity="info">请先把参与检索的条件精简到 12 项以内。</Alert>}
            <Typography variant="subtitle2">参与检索的已确认条件</Typography>
            {requirements.confirmed.filter(item=>item.importance!=="unresolved").length ? requirements.confirmed.filter(item=>item.importance!=="unresolved").map(item=>
              <Typography key={item.id} variant="body2">{item.importance === "hard" ? "硬性条件" : "偏好"}：{item.description}</Typography>
            ) : <Typography variant="body2" color="text.secondary">尚无已确认条件，本轮仅按任务描述检索。</Typography>}
            <Typography variant="caption" color="text.secondary">标记为“待确认/未知”的建议不会发送。检索命中不代表来源满足条件；请勿提交个人敏感信息。</Typography>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={()=>setSearchConfirmOpen(false)}>返回编辑</Button>
          <Button variant="contained" disabled={pendingSearchQuery.trim().length<2 || pendingSearchQuery.trim().length>4000 || requirements.confirmed.filter(r=>r.importance!=="unresolved").length>12} onClick={()=>{
            const query=pendingSearchQuery;setSearchConfirmOpen(false);setPendingSearchQuery("");void searchPublicSources(query);
          }}>确认并搜索</Button>
        </DialogActions>
      </Dialog>
      {brief.open && brief.active && <BriefReader key={brief.active.id} w={brief} brief={brief.active}
        onSearch={query=>{comparison.setOpen(false);comparison.opportunities.setOpen(false);requestSearchConfirmation(query);}}
        onAdjust={()=>{comparison.setOpen(false);comparison.opportunities.setOpen(false);reveal("requirements");}}
        onOpen={(source,evidence)=>setSelectedSource({kind:"local",source:{
          versionId:source.versionId,title:source.title,url:source.url,kind:"public-discovery",acquiredAt:source.acquiredAt,characters:0,
        },...(evidence?{focusEvidence:evidence}:{})})}/>}
      <SourceAnalysisDialog selected={selectedSource} confirmedRequirements={requirements.confirmed} onClose={() => setSelectedSource(null)} />
      <Dialog open={Boolean(sourceDialog)} onClose={() => setSourceDialog("")} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          {sourceDialog}
          <IconButton size="small" onClick={() => setSourceDialog("")} aria-label="关闭">
            <CloseRounded fontSize="small" />
          </IconButton>
        </DialogTitle>
        <DialogContent dividers>
          {sourceDialog==="创建：机会对比表"? <Stack spacing={1.5}>
            <Typography>选择两份资料，再按你已确认的条件比较。有多个岗位时，可先识别并选择具体岗位。</Typography>
            <Button variant="contained" onClick={()=>{setSourceDialog("");reveal("comparison");if (!comparison.sources.length) void comparison.refresh();}}>选择候选并比较</Button>
          </Stack> : sourceDialog === "工作区设置" ? <Stack spacing={1.5}>
            <Chip label="当前检索配置 · 只读" size="small" color="success" sx={{alignSelf:"flex-start"}} />
            <Alert severity="info">
              AI 查询扩展默认关闭。这是此前真实搜索 Benchmark 的决策：模型扩展没有证明稳定提升检索质量，因此不默认增加请求、延迟和费用。
            </Alert>
            <Box>
              <Typography variant="subtitle2">已确认条件</Typography>
              <Typography variant="body2" color="text.secondary">硬性条件和偏好会作为相关性上下文发送给 Exa；标记为待确认/未知的建议不会发送。它们不会被当作来源已经满足的事实。</Typography>
            </Box>
            <Box>
              <Typography variant="subtitle2">多轮检索</Typography>
              <Typography variant="body2" color="text.secondary">后续检索会保留并合并此前候选，按规范化 URL 去重；全文快照保存在当前本机工作区。</Typography>
            </Box>
            <Box>
              <Typography variant="subtitle2">查询扩展开关</Typography>
              <Typography variant="body2" color="text.secondary">由 API 服务环境变量 CAMPUS_LUMEN_SEARCH_PLANNER 控制。当前建议保持 0；如需实验，可在本机 .env 显式改为 1 并重启 API，再用同一组任务复测质量与成本。</Typography>
            </Box>
          </Stack> : <Stack spacing={1.5}>
            <Chip label="原型占位" size="small" className="preview-chip" sx={{ alignSelf: "flex-start" }} />
            <Typography variant="body2">
              这一部分尚未接入持久化或真实服务。后续会复用成熟组件，并在连接信息源前明确授权范围、数据用途和撤销方式。
            </Typography>
            <Typography variant="body2" color="text.secondary">
              当前可以继续使用已接通的需求、搜索、全文获取和候选比较流程；不会在此处请求或保存你的账号凭据。
            </Typography>
          </Stack>}
        </DialogContent>
        <DialogActions sx={{ p: 2 }}>
          <Button variant="contained" onClick={() => setSourceDialog("")}>知道了</Button>
        </DialogActions>
      </Dialog>

    </Box>
  );
}
