import { StudyDialog, type StudySelection } from "./StudyDialog";
import { briefSources, briefType } from "./brief";
import { CHECKPOINT_KEY, restoreCheckpoint } from "./workspace-checkpoint";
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
import ArrowUpwardRounded from "@mui/icons-material/ArrowUpwardRounded";
import BookmarkBorderRounded from "@mui/icons-material/BookmarkBorderRounded";
import ChevronRightRounded from "@mui/icons-material/ChevronRightRounded";
import CloseRounded from "@mui/icons-material/CloseRounded";
import ScienceOutlined from "@mui/icons-material/ScienceOutlined";
import HelpOutlineRounded from "@mui/icons-material/HelpOutlineRounded";
import HistoryRounded from "@mui/icons-material/HistoryRounded";
import LibraryBooksOutlined from "@mui/icons-material/LibraryBooksOutlined";
import MenuRounded from "@mui/icons-material/MenuRounded";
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

const examples = [
  {
    title: "查图书馆借阅规则",
    description: "查清借书上限、借期和续借时间",
    prompt: "中科大图书馆学生一次能借几本书、借多久？什么时候能续借？",
    icon: <LibraryBooksOutlined />,
  },
  {
    title: "整理 Zotero 小组协作指南",
    description: "合读多份资料，理清共享权限和空间用量",
    prompt: "我们小组想用 Zotero 一起读论文。请整理小组类型、谁能编辑附件，以及存储额度记在谁名下。",
    icon: <WorkspacesOutlined />,
  },
  {
    title: "寻找暑期科研机会",
    description: "从院系公告出发，比较项目和申请条件",
    prompt: "帮我寻找适合本科生的暑期科研机会，先从官方实验室和学院来源开始。",
    icon: <ScienceOutlined />,
  },
];

function BrandMark() {
  return <img className="brand-mark" src="/campus-lumen-mark.svg" alt="" width={36} height={36}/>;
}

function Sidebar({
  activeNav,
  onNavigate,
  onNewConversation,
  brief,
}: {
  brief:BriefWorkspace;
  activeNav: string;
  onNavigate: (value: string) => void;
  onNewConversation: () => void;
}) {
  const navItems = [
    { id: "workspace", label: "工作台", icon: <WorkspacesOutlined /> },
    { id: "recent", label: "最近对话", icon: <HistoryRounded /> },
    { id: "saved", label: "已保存", icon: <BookmarkBorderRounded /> },
    { id: "library", label: "资料库", icon: <LibraryBooksOutlined /> },
  ];

  return (
    <Box className="sidebar-content">
      <Stack direction="row" spacing={1.4} className="brand-row" sx={{ alignItems: "center" }}>
        <BrandMark />
        <Box sx={{ minWidth: 0 }}>
          <Typography className="brand-name">Campus Lumen</Typography>
          <Typography className="brand-caption">大学生信息工作台</Typography>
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

      {(brief.library?.length || brief.dirty) ? <Box sx={{mt:3}}>
        <Typography className="nav-section-label">最近成果</Typography>
        <List disablePadding>
          {brief.active && brief.dirty && <ListItemButton sx={{borderRadius:1}} onClick={()=>{onNavigate("workspace");brief.show(brief.active!);}}>
            <ListItemText primary={briefType(brief.active)+" · 未保存"} secondary={brief.active.goal}
              slotProps={{primary:{variant:"body2"},secondary:{noWrap:true}}}/>
          </ListItemButton>}
          {brief.library?.slice(0,4).map(item=><ListItemButton key={item.id} sx={{borderRadius:1}}
            onClick={()=>{onNavigate("workspace");brief.show(item);}}>
            <ListItemText primary={item.goal||item.choices[0]?.name} secondary={briefType(item)+" · "+item.createdAt.slice(0,10)}
              slotProps={{primary:{noWrap:true,variant:"body2"},secondary:{variant:"caption"}}}/>
          </ListItemButton>)}
        </List>
      </Box> : null}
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
            <Typography className="account-caption">仅在此浏览器保存</Typography>
          </Box>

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
  onRead,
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
  onRead: (ids?:string[])=>void;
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
          <Typography variant="h4" sx={{ mt: 0.45 }}>当前工作区</Typography>
        </Box>
        <Tooltip title="工作区设置">
          <IconButton size="small" onClick={() => onConnect("工作区设置")} aria-label="工作区设置">
            <TuneRounded fontSize="small" />
          </IconButton>
        </Tooltip>
      </Stack>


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
              {searchResults.length > 0 ? searchResults.length + " 条累计候选" : "本机资料库"}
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
                {batchResults.some(item=>item.source) && <>
                  <Button variant="contained" onClick={()=>onRead()}>研读已获取资料</Button>
                  <Button onClick={()=>onTabChange("comparison")}>查看已保存候选并比较</Button>
                </>}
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

          {searchState === "idle" && <>
            <Typography variant="body2" color="text.secondary" sx={{mb:1.5}}>选择已获取的资料提问。也可以在中间输入问题，搜索新的公开页面。</Typography>
            <Button fullWidth variant="outlined" startIcon={<LibraryBooksOutlined/>} onClick={()=>onRead()}>选择资料研读</Button>
          </>}
          <LocalSources onSelect={onSelect} onRead={id=>onRead([id])}/>
          <Button size="small" startIcon={<AddRounded />} onClick={() => onConnect("连接信息源")}
            sx={{mt:1}}>连接信息源</Button>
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
        <BriefLibrary w={brief} onRead={()=>onRead()}/>
        <Divider/>
        <Stack spacing={0.75}>
          <Typography variant="subtitle2">机会对比表</Typography>
          <Typography variant="body2">对照已确认条件，查看各候选的依据和差异。</Typography>
          <Button variant="outlined" aria-label="创建机会对比表" onClick={()=>onConnect("创建：机会对比表")}>前往比较</Button>
          <Typography variant="subtitle2">申请清单</Typography>
          <Typography variant="body2">在研究简报的「核查与行动」中勾选待办，记录你的决定。</Typography>
        </Stack>
      </Stack>}

      <Divider sx={{my:2}}/>
      <WorkspaceControls requirements={requirements} comparison={comparison} onRestore={onRestoreWorkspace}
        discovery={{results:searchResults,selected:selectedSearchIds,meta:searchMeta,acquired:batchResults.flatMap(item=>
          item.source && (item.status==="done" || item.status==="extraction-failed") ?
            [{title:item.title,url:item.url,status:item.status,source:item.source}] : [])}}/>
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
  const [study,setStudy]=useState<StudySelection|null>(null);
  const [recent,setRecent]=useState<ReturnType<typeof restoreCheckpoint>|null>(null);
  const [includeCriteria,setIncludeCriteria]=useState(true);
  const activeCriteria=includeCriteria?requirements.confirmed.filter(r=>r.importance!=="unresolved"):[];
  const defaultQuestion=composer.trim() || requirements.text.trim() || messages.find(m=>m.role==="user")?.content || "";
  function readSources(ids=comparison.selected,question=defaultQuestion,format=requirements.proposal?.plan?.format) {
    setStudy({question,versionIds:ids,format:format && format!=="comparison"?format:"answer"});
    void comparison.refresh();
  }
  const [sourceDialog, setSourceDialog] = useState("");
  const [selectedSource, setSelectedSource] = useState<SelectedSource | null>(null);
  const [searchConfirmOpen, setSearchConfirmOpen] = useState(false);
  const [pendingSearchQuery, setPendingSearchQuery] = useState("");
  const [editingSearch,setEditingSearch]=useState(false);
  const composerRef = useRef<HTMLInputElement | null>(null);
  const activeSearch = useRef<AbortController | null>(null);
  useEffect(() => () => { activeSearch.current?.abort(); activeBatch.current?.abort(); }, []);

  const navigate = (value: string) => {
    setActiveNav(value==="saved"?"saved":"workspace");
    setMobileNavOpen(false);
    if (value==="saved") { reveal("artifacts"); return; }
    if (value==="library") {readSources();return;}
    if (value==="recent") {
      try {
        const raw=localStorage.getItem(CHECKPOINT_KEY);
        setRecent(raw?restoreCheckpoint(JSON.parse(raw)):null);
      } catch {setRecent(null);}
    }
    if (value !== "workspace") {
      setSourceDialog(
        value === "recent" ? "最近对话" :
        value === "settings" ? "工作区设置" : "使用帮助",
      );
    }
  };

  const newConversation = () => {
    if (brief.dirty && !window.confirm("还有未保存的成果。要放弃草稿并新建对话吗？")) return;
    brief.reset();setStudy(null);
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
        content: "已启动信息任务。可以直接问已有资料，也可以先搜索。要比较不同选择时，再确认你在意的条件。" },
    ]);
    setContextTab("requirements");
    setSourcesVisible(true);
    void requirements.generate(goal);
    void comparison.refresh();
  };

  const openRequirements = () => {
    if (composer.trim()) requirements.editText([requirements.text.trim(),composer.trim()].filter((v,i,list)=>v && list.indexOf(v)===i).join("\n\n"));
    setContextTab("requirements");
    setSourcesVisible(true);
    if (isMobile) setMobileSourcesOpen(true);
  };

  const requestSearchConfirmation = (input?: string,withCriteria=true) => {
    const query = (input ?? composer).trim();
    if (query.length < 2 || searchState === "loading") return;
    setIncludeCriteria(withCriteria);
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
    if (comparison.selected.length) readSources(comparison.selected,content);
    else requestSearchConfirmation(content);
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
          confirmedRequirements: activeCriteria,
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

  const home=messages.length===0;
  const plan=requirements.proposal?.plan;
  const questionBox=<Paper variant="outlined" className={home?"composer-card":"composer-card conversation-composer"}>
    <TextField inputRef={composerRef} fullWidth multiline minRows={2} maxRows={6} variant="standard"
      placeholder={home?"例如：我想找图书借阅规则，核对续借时间……":"补充条件，或描述下一轮检索目标……"}
      value={composer} onChange={e=>setComposer(e.target.value)}
      onKeyDown={e=>{
        if(e.key==="Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {e.preventDefault();sendMessage();}
      }}
      slotProps={{input:{disableUnderline:true},htmlInput:{"aria-label":"你的问题",maxLength:8000}}}/>
    <Stack direction="row" className="question-actions" useFlexGap sx={{gap:0.5,mt:1,alignItems:"center",flexWrap:"wrap"}}>
      <Button size="small" onClick={()=>readSources()}>问已有资料</Button>
      <Button size="small" disabled={composer.trim().length<2||composer.trim().length>4000||searchState==="loading"}
        onClick={()=>requestSearchConfirmation()}>搜索公开来源</Button>
      <Button size="small" onClick={openRequirements}>帮我明确需求</Button>
      {home && <Button variant="contained" size="small" endIcon={<ArrowUpwardRounded/>} sx={{ml:"auto"}}
        aria-label="开始研究，启动信息任务" disabled={!composer.trim() || requirements.loading || comparison.loading}
        onClick={()=>startInformationTask()}>开始研究</Button>}
    </Stack>
  </Paper>;

  const sidebar = (
    <Sidebar
      brief={brief}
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
              <Typography className="topbar-title">{isMobile?"Campus Lumen":home?"新对话":"当前任务"}</Typography>
            </Box>
          </Stack>
          <Stack direction="row" spacing={0.8} sx={{ alignItems: "center" }}>
            <Tooltip title="当前工作区信息">
              <IconButton aria-label="切换信息源面板" onClick={openSourcePanel}>
                <SourceOutlined />
              </IconButton>
            </Tooltip>

          </Stack>
        </Box>

        <Box className={sourcesVisible ? "workspace-content" : "workspace-content no-sources"}>
          <Box className="center-column">
            {home ? (
              <Box className="welcome-area">
                <Stack className="home-heading" direction="row" sx={{alignItems:"center",gap:1}}>
                  <BrandMark/>
                  <Typography variant="h1" className="welcome-title">让信息主动找到你。</Typography>
                </Stack>
                {questionBox}
                <Typography className="search-privacy-note">按回车开始研究，将问题交给模型梳理。联网检索前会请你确认。</Typography>
                {brief.active && <Button sx={{mt:2}} onClick={()=>brief.show(brief.active!)}>
                  {brief.dirty?"继续编辑":"打开"}{briefType(brief.active)} · {brief.active.goal.slice(0,30)}
                </Button>}
                <List disablePadding className="example-list" aria-label="示例问题">
                  {examples.map(example=><ListItemButton key={example.title} onClick={()=>fillPrompt(example.prompt)}>
                    <ListItemIcon>{example.icon}</ListItemIcon>
                    <ListItemText primary={example.title} secondary={example.description}/>
                    <ChevronRightRounded fontSize="small" color="action"/>
                  </ListItemButton>)}
                </List>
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

                      </Paper>
                    </Stack>
                  ))}
                </Stack>
                {(messages.some(m=>m.task) || searchResults.length>0) && <Stack spacing={1.5}>
                  {plan && <Box>
                    <Typography variant="subtitle1" component="h2">{requirements.proposal?.goal}</Typography>
                    <Typography>{plan.approach}</Typography>
                  </Box>}
                  {requirements.proposal?.questions.length && !searchResults.length ?
                    <Button sx={{textAlign:"left",alignSelf:"flex-start",p:0}} onClick={()=>reveal("requirements")}>
                      {requirements.proposal.questions[0]}　补充回答
                    </Button> : null}
                  <Typography variant="body2" color="text.secondary" role="status">
                    {requirements.loading?"需求理解：进行中":requirements.confirmed.length?requirements.confirmed.length+" 项条件已确认":
                      requirements.error?"可直接检索或手动补充条件":""}
                    {(requirements.loading||requirements.confirmed.length>0||requirements.error)?" · ":""}
                    公开资料：{comparison.refreshing?"加载中":comparison.error && !comparison.sources.length?"未能读取":comparison.sources.length+" 份"}
                    {batchLoading?" · 正在获取全文":batchResults.some(item=>item.source)?" · 本次已获取 "+batchResults.filter(item=>item.source).length+" 份":""}
                  </Typography>
                  <Stack direction="row" useFlexGap sx={{gap:1,flexWrap:"wrap"}}>
                    {searchResults.length>0 && <Button size="small" variant="outlined" onClick={()=>reveal("sources")}>挑选来源并获取全文</Button>}
                    {comparison.selected.length>0 && <Button variant="contained" size="small" onClick={()=>readSources()}>研读所选资料</Button>}
                    {requirements.text.trim().length>=2 && <Button variant={searchResults.length?"text":"contained"} size="small"
                      disabled={searchState==="loading" || requirements.loading}
                      onClick={()=>requestSearchConfirmation(plan?.publicQuery??requirements.text)}>搜索本任务公开来源</Button>}
                    {requirements.proposal && <Button size="small" onClick={()=>reveal("requirements")}>确认需求</Button>}
                    {(comparison.selected.length>0||requirements.confirmed.length>0||plan?.format==="comparison") &&
                      <Button size="small" onClick={()=>reveal("comparison")}>选择候选并比较</Button>}
                    {(requirements.loading || comparison.loading) && <Button size="small" onClick={()=>{requirements.cancel();comparison.cancel();}}>停止分析</Button>}
                  </Stack>
                </Stack>}
                {(brief.canOpportunity || brief.canSource || brief.active) && <Stack direction="row" useFlexGap sx={{flexWrap:"wrap",gap:1,mt:1}}>
                  {brief.canOpportunity && <Button variant="contained" onClick={()=>brief.create("opportunity")}>生成机会简报</Button>}
                  {brief.canSource && <Button variant="outlined" onClick={()=>brief.create("source")}>生成资料简报</Button>}
                  {brief.active && <Button onClick={()=>brief.show(brief.active!)}>打开{briefType(brief.active)}并追问</Button>}
                </Stack>}
                {questionBox}
              </Box>
            )}

            <Box className="main-footer">
              <Typography>Campus Lumen 是独立开发中的信息工作台原型，并非学校官方服务。</Typography>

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
                brief={brief} onRead={readSources} onRestoreWorkspace={restoreWorkspaceView}
                selectedSearchIds={selectedSearchIds}
                batchResults={batchResults}
                batchLoading={batchLoading}
                batchError={batchError}
                onToggleSearchResult={toggleSearchResult}
                onAnalyzeSelectedSources={analyzeSelectedSources}
                onStopSearch={stopSearch} onSearchTask={()=>requestSearchConfirmation(requirements.proposal?.plan?.publicQuery??requirements.text)}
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
                brief={brief} onRead={readSources} onRestoreWorkspace={restoreWorkspaceView}
                selectedSearchIds={selectedSearchIds}
                batchResults={batchResults}
                batchLoading={batchLoading}
                batchError={batchError}
                onToggleSearchResult={toggleSearchResult}
                onAnalyzeSelectedSources={analyzeSelectedSources}
                onStopSearch={stopSearch} onSearchTask={()=>requestSearchConfirmation(requirements.proposal?.plan?.publicQuery??requirements.text)}
                onCancelBatch={() => {activeBatch.current?.abort();setBatchLoading(false);setBatchError("已请求取消；服务端已完成保存的快照会保留。");}}
        />
      </Drawer>

      {study && <StudyDialog initial={study} sources={comparison.sources} refreshing={comparison.refreshing}
        failed={!!comparison.error && !comparison.sources.length} onRefresh={()=>void comparison.refresh()}
        onClose={()=>setStudy(null)} onSearch={query=>{setStudy(null);requestSearchConfirmation(query,false);}}
        onPreview={source=>setSelectedSource({kind:"local",source:{...source,kind:"public-discovery",characters:0}})}
        onReady={result=>{
          if (!brief.show(result,true)) return;
          setStudy(null);
          setMobileSourcesOpen(false);
          if (composer.trim()===result.goal) setComposer("");
        }}/>}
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
            {activeCriteria.length>12 && <Alert severity="info">请先把参与检索的条件精简到 12 项以内。</Alert>}
            {requirements.confirmed.some(r=>r.importance!=="unresolved") && <FormControlLabel
              control={<Checkbox checked={includeCriteria} onChange={e=>setIncludeCriteria(e.target.checked)}/>}
              label="附上当前任务已确认的条件"/>}
            <Typography variant="subtitle2">参与检索的已确认条件</Typography>
            {activeCriteria.length ? activeCriteria.map(item=>
              <Typography key={item.id} variant="body2">{item.importance === "hard" ? "硬性条件" : "偏好"}：{item.description}</Typography>
            ) : <Typography variant="body2" color="text.secondary">本轮仅按上述文字检索。</Typography>}
            <Typography variant="caption" color="text.secondary">标记为“待确认/未知”的建议不会发送。检索命中不代表来源满足条件；请勿提交个人敏感信息。</Typography>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={()=>setSearchConfirmOpen(false)}>返回编辑</Button>
          <Button variant="contained" disabled={pendingSearchQuery.trim().length<2 || pendingSearchQuery.trim().length>4000 || activeCriteria.length>12} onClick={()=>{
            const query=pendingSearchQuery;setSearchConfirmOpen(false);setPendingSearchQuery("");void searchPublicSources(query);
          }}>确认并搜索</Button>
        </DialogActions>
      </Dialog>
      {brief.open && brief.active && <BriefReader key={brief.active.id} w={brief} brief={brief.active}
        onSearch={query=>{comparison.setOpen(false);comparison.opportunities.setOpen(false);requestSearchConfirmation(query,false);}}
        onAdjust={()=>{
          comparison.setOpen(false);comparison.opportunities.setOpen(false);
          if (brief.active?.reading) readSources(briefSources(brief.active).map(s=>s.member.source.versionId),brief.active.goal,brief.active.reading.format);
          else reveal("requirements");
        }}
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
          {sourceDialog==="最近对话"? <Stack spacing={1.5}>
            {messages.length>0 && <Button variant="outlined" onClick={()=>setSourceDialog("")} sx={{textAlign:"left",justifyContent:"flex-start"}}>
              返回当前对话 · {messages[0]?.content.slice(0,70)}
            </Button>}
            {recent ? <>
              <Typography variant="subtitle2">本机保存于 {new Date(recent.savedAt).toLocaleString("zh-CN")}</Typography>
              <Typography>{recent.requirement.text || recent.discovery?.meta?.queries[0]?.query || "已保存的任务"}</Typography>
              <Button variant="contained" onClick={()=>{
                requirements.restore(recent.requirement);comparison.restore(recent.comparison);
                restoreWorkspaceView(recent.requirement.text,recent.discovery,!!recent.comparison.results.length||!!recent.comparison.opportunity);
              }}>继续上次保存的任务</Button>
            </> : <Typography>当前浏览器还没有可恢复的任务。在工作区选择「保存工作区」，下次就能从这里继续。</Typography>}
            <Button onClick={()=>{setSourceDialog("");reveal("artifacts");}}>查看已保存的成果</Button>
          </Stack> : sourceDialog==="创建：机会对比表"? <Stack spacing={1.5}>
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
            {sourceDialog==="连接信息源" ? <>
              <Typography>可以读取本机已保存的公开快照，或检索新的公开页面。暂不支持登录私人账号。</Typography>
              <Typography variant="body2" color="text.secondary">不会在此处请求或保存你的账号凭据。检索前可以编辑将要发送的内容。</Typography>
              <Button variant="outlined" onClick={()=>{setSourceDialog("");readSources();}}>选择已有资料</Button>
              <Button onClick={()=>{setSourceDialog("");setMobileSourcesOpen(false);composerRef.current?.focus();}}>回到输入框查找来源</Button>
            </> : <>
              <Typography>有具体问题时，输入问题后点「问已有资料」。选择资料和成果形式，点生成按钮就能得到带原文编号的答复。</Typography>
              <Typography>还没有材料时，点「搜索公开来源」并确认检索词。勾选想读的页面，获取全文后就能研读。</Typography>
              <Typography>需要筛选和比较时，点「开始研究」梳理需求，在工作区确认条件，再选「比较」。保存的成果可从「已保存」打开。</Typography>
            </>}
          </Stack>}
        </DialogContent>
        <DialogActions sx={{ p: 2 }}>
          <Button variant="contained" onClick={() => setSourceDialog("")}>知道了</Button>
        </DialogActions>
      </Dialog>

    </Box>
  );
}
