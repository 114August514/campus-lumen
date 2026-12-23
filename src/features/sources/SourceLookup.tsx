import { researchCatalog } from "../../search/research-catalog";
import { publicLink } from "../../domain/public-link";
import { apiFetch, metered } from "../../session";
import { useEffect, useRef, useState } from "react";
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControlLabel,
  LinearProgress,
  MenuItem,
  Stack,
  Tab,
  Tabs,
  TextField,
  Typography,
  useMediaQuery,
} from "@mui/material";
import {
  browserSite,
  directPages,
  PERSONAL_MODEL_LIMIT,
  personalResults,
  personalSiteFor,
  personalSites,
  type PersonalResults,
} from "../../domain/channels";
import type { SelectedSource } from "./SourceAnalysis";
import { ReadingDraft } from "../../domain/research";
import { CandidateSource } from "../../domain/comparison";

function message(code: string) {
  switch (code) {
    case "EXPIRED":
      return "查询已过期，请重新搜索。";
    case "NEED_LOGIN":
      return "请先在本机 Agent Reach 登录该平台，再自行发起查询。";
    case "NEED_SETUP":
      return "本机工具尚未就绪，请检查 Agent Reach 专用浏览器。";
    case "RATE_LIMITED":
    case "PLATFORM_BLOCKED":
      return "平台限制了这次访问，已停止。";
    case "NOT_FOUND":
      return "未找到可读取的内容。";
    case "TIMEOUT":
      return "本次查询超时，已停止等待。";
    default:
      return "未读到内容，请检查登录和访问权限。";
  }
}

// Group a separate view. Saved model recommendations use the original catalog indexes.
const categoryOrder = [...new Set(researchCatalog.map((s) => s.category))];
const catalogOptions = categoryOrder.flatMap((category) =>
  researchCatalog.filter((s) => s.category === category),
);
const siteKey = "campus-lumen.personal-sites.v1";
function savedSites(): string[] {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(siteKey) ?? "[]");
    return Array.isArray(data)
      ? data.filter((v) => typeof v === "string" && publicLink(v) && new URL(v).origin === v)
      : [];
  } catch {
    return [];
  }
}
const headers = { "Content-Type": "application/json", "X-Lumen-Intent": "reviewed" };

function ranges(text: string) {
  const parts: string[] = [];
  for (let start = 0; start < text.length; ) {
    let end = Math.min(start + PERSONAL_MODEL_LIMIT, text.length);
    if (end < text.length && /[\uDC00-\uDFFF]/.test(text[end]!)) end--;
    parts.push(text.slice(start, end));
    start = end;
  }
  return parts;
}

function PersonalText({ text }: { text: string }) {
  const [expanded, setExpanded] = useState(false);
  const long = text.length > 360 || text.split("\n").length > 6;
  return (
    <>
      <Typography
        variant="body2"
        sx={{
          whiteSpace: "pre-wrap",
          mt: 1,
          overflowWrap: "anywhere",
          ...(!expanded && long
            ? {
                display: "-webkit-box",
                WebkitLineClamp: 6,
                WebkitBoxOrient: "vertical",
                overflow: "hidden",
              }
            : {}),
        }}
      >
        {text}
      </Typography>
      {long && (
        <Button size="small" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded ? "收起" : "展开全部"}
        </Button>
      )}
    </>
  );
}

export function SourceLookup({
  personal,
  browser,
  render,
  links,
  waiting,
  onClose,
  onOpen,
}: {
  browser: boolean;
  links: boolean;
  waiting: string | null;
  personal: boolean;
  render: boolean;
  onClose: () => void;
  onOpen: (source: SelectedSource) => void;
}) {
  const mobile = useMediaQuery("(max-width:599px)");
  const [address, setAddress] = useState(waiting ?? "");
  const [gated, setGated] = useState(waiting);
  const [login, setLogin] = useState<"check" | "required" | "opened">("check");
  const [privateMode, setPrivate] = useState(false);
  const [source, setSource] = useState<(typeof researchCatalog)[number] | null>(null);
  const [custom, setCustom] = useState<string | null>(personal ? null : browserSite);
  const [saved, setSaved] = useState(savedSites);
  const [windowState, setWindowState] = useState<"idle" | "dns" | "open" | "redirect">("idle");
  const manual = privateMode && custom !== null;
  const [site, setSite] = useState(personalSites[0]!);
  const [query, setQuery] = useState("");
  const session = useRef<{ site: string; session: string } | null>(null);
  function release() {
    const scope = session.current;
    session.current = null;
    if (scope)
      void apiFetch("/api/channels/personal/close", {
        method: "POST",
        headers,
        keepalive: true,
        credentials: "omit",
        body: JSON.stringify(scope),
      }).catch(() => {});
  }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [review, setReview] = useState<{
    id: string;
    original: string;
    parts: string[];
    part: number;
  }>();
  const [excerpt, setExcerpt] = useState("");
  const [question, setQuestion] = useState("");
  const [permitted, setPermitted] = useState(false);
  const [answers, setAnswers] = useState<Record<string, ReturnType<typeof ReadingDraft.parse>>>({});
  const [results, setResults] = useState<PersonalResults>();
  const active = useRef<AbortController | null>(null);
  useEffect(() => {
    const dispose = () => {
      active.current?.abort();
      release();
    };
    window.addEventListener("pagehide", dispose);
    return () => {
      window.removeEventListener("pagehide", dispose);
      dispose();
    };
  }, []);
  function clear() {
    release();
    setWindowState("idle");
    setGated(null);
    setLogin("check");
    setResults(undefined);
    setError("");
    setAnswers({});
    setReview(undefined);
    setQuestion("");
    setExcerpt("");
    setPermitted(false);
  }
  function reset() {
    clear();
    setCustom(personal ? null : browserSite);
    setAddress("");
    setQuery("");
    setSource(null);
  }
  function close() {
    active.current?.abort();
    onClose();
  }
  const url = source?.url ?? publicLink(address);
  const canRead = (value: string) =>
    !!publicLink(value) &&
    (links || directPages.some((p) => p.url === value && (!p.render || render)));
  const readable = !!url && canRead(url);
  const adapter = gated && personal && !new URL(gated).search ? personalSiteFor(gated) : undefined;
  const valid = privateMode
    ? query.trim().length >= 2 && !query.trim().startsWith("-")
    : !!url && !!readable;
  function saveSites(origins: string[]) {
    try {
      localStorage.setItem(siteKey, JSON.stringify(origins));
      setSaved(origins);
    } catch {
      setError("浏览器未能保存网站地址。");
    }
  }
  function choosePlatform(id: string) {
    reset();
    const entry = personalSites.find((s) => s.id === id);
    if (entry) {
      setSite(entry);
      setCustom(null);
    } else {
      setCustom(id);
      setAddress(id === browserSite ? "" : id);
    }
  }
  function personalWebsite(target: string) {
    choosePlatform(browserSite);
    setAddress(target);
    setPrivate(true);
  }
  async function browse(action: "open" | "return" | "read") {
    if (!manual || !browser || !url || busy) return;
    if (action === "open") {
      release();
      session.current = { site: browserSite, session: crypto.randomUUID() };
    }
    if (!session.current) return;
    const ctl = new AbortController();
    active.current = ctl;
    setBusy(true);
    setError("");
    try {
      const r = await apiFetch("/api/channels/personal/site", {
        method: "POST",
        credentials: "omit",
        cache: "no-store",
        headers,
        signal: ctl.signal,
        body: JSON.stringify({
          action,
          url,
          session: session.current.session,
          approved: true,
          secureDns: windowState === "dns",
        }),
      });
      const data = await r.json();
      if (ctl.signal.aborted) return;
      if (!r.ok) {
        if (data.error === "DNS_CONFIRM") {
          setWindowState("dns");
          return;
        }
        if (data.error === "DIFFERENT_PAGE") {
          setWindowState("redirect");
          return;
        }
        if (data.error === "LOGIN_PENDING") {
          setError("请先在网站完成登录或验证。");
          return;
        }
        if (data.error === "SELECT_TEXT") {
          setError("请先在网站选中要读取的文字。");
          return;
        }
        if (data.error === "EMPTY") {
          setError("页面还没有可读文字，请稍后重试。");
          return;
        }
        release();
        setWindowState("idle");
        setError(
          data.error === "BLOCKED"
            ? "仅支持公开地址的 HTTPS 网站。"
            : "窗口不可用，请检查网址后重新打开。",
        );
        return;
      }
      if (action === "read") {
        const output = personalResults.parse(data);
        if (
          output.site !== browserSite ||
          output.items.length !== 1 ||
          output.items[0]?.url !== url
        )
          throw Error();
        setResults(output);
      } else {
        setWindowState("open");
        const origin = new URL(url).origin;
        if (!saved.includes(origin)) saveSites([...saved, origin]);
        setCustom(origin);
      }
    } catch {
      if (!ctl.signal.aborted) setError("未能连接本机窗口，请稍后再试。");
    } finally {
      if (!ctl.signal.aborted) setBusy(false);
    }
  }
  async function resume() {
    if (!gated || !adapter || busy) return;
    const ctl = new AbortController();
    active.current = ctl;
    setBusy(true);
    setError("");
    try {
      const r = await apiFetch("/api/channels/personal", {
        method: "POST",
        signal: ctl.signal,
        credentials: "omit",
        cache: "no-store",
        headers,
        body: JSON.stringify({
          site: adapter.id,
          approved: true,
          url: gated,
          detail: true,
          login: login === "required",
        }),
      });
      const data = await r.json();
      if (ctl.signal.aborted) return;
      if (data.error === "NEED_LOGIN") {
        setLogin("required");
        return;
      }
      if (!r.ok) {
        setLogin("check");
        setError(
          data.error === "NEED_SETUP"
            ? "此渠道无法在这里打开登录窗口，请先在本机 Agent Reach 完成登录。"
            : message(data.error),
        );
        return;
      }
      if (data.opened) {
        setLogin("opened");
        return;
      }
      const output = personalResults.parse(data);
      if (output.site !== adapter.id || output.items[0]?.url !== gated) throw Error();
      setSite(adapter);
      setResults(output);
      setGated(null);
    } catch {
      if (!ctl.signal.aborted) {
        setLogin("check");
        setError("当前渠道未能读取此链接。");
      }
    } finally {
      if (!ctl.signal.aborted) setBusy(false);
    }
  }
  useEffect(() => {
    if (login !== "opened" || busy || !gated) return;
    const resumeOnReturn = () => {
      void resume();
    };
    window.addEventListener("focus", resumeOnReturn, { once: true });
    return () => window.removeEventListener("focus", resumeOnReturn);
  }, [login, busy, gated]);
  async function run(action?: "more" | "read", itemId?: string) {
    if (!valid || busy) return;
    if (!action) {
      clear();
      if (privateMode) session.current = { session: crypto.randomUUID(), site: site.id };
    }
    if (privateMode && !session.current) return;
    setBusy(true);
    setError("");
    const ctl = new AbortController();
    active.current = ctl;
    try {
      const res = await apiFetch("/api/channels/" + (privateMode ? "personal" : "public"), {
        method: "POST",
        signal: ctl.signal,
        cache: "no-store",
        credentials: "omit",
        headers,
        body: JSON.stringify(
          privateMode
            ? {
                approved: true,
                ...session.current,
                ...(action ? { action, itemId } : { query: query.trim() }),
              }
            : { approved: true, url },
        ),
      });
      const data = await res.json();
      if (ctl.signal.aborted) return;
      if (!privateMode && data.error === "AUTH_REQUIRED" && url) {
        setGated(url);
        return;
      }
      if (!res.ok) {
        setError(
          privateMode
            ? message(data.error)
            : data.error === "BLOCKED"
              ? "网页限制访问、发生跳转或格式暂不支持。请核对最终网址。"
              : "未能读取正文，请检查网址或稍后重试。",
        );
        return;
      }
      if (privateMode) {
        const output = personalResults.parse(data);
        if (output.site !== site.id) throw new Error();
        if (action === "more" && results) {
          setResults({ ...output, items: [...results.items, ...output.items] });
        } else if (action === "read" && results) {
          const item = output.items[0];
          if (
            !item ||
            item.itemId !== itemId ||
            !results.items.some((r) => r.itemId === itemId && r.url === item.url)
          )
            throw Error();
          setResults({
            ...results,
            items: results.items.map((r) =>
              r.itemId === itemId
                ? { ...r, ...item, title: r.title, date: item.date || r.date }
                : r,
            ),
          });
          if (!item.excerpt) setError("未读到更多内容，可访问原站。");
        } else setResults(output);
      } else {
        const saved = CandidateSource.parse(data);
        if (saved.url !== url) throw new Error();
        onOpen({
          kind: "local",
          preview: true,
          source: { ...saved, kind: "public-discovery", characters: data.characters },
        });
      }
    } catch {
      if (!ctl.signal.aborted) setError("本次读取未完成，请检查本机服务。");
    } finally {
      if (!ctl.signal.aborted) setBusy(false);
    }
  }
  async function analyze() {
    if (!review || busy || !permitted) return;
    const ctl = new AbortController();
    active.current = ctl;
    setReview(undefined);
    setBusy(true);
    setError("");
    try {
      const response = await apiFetch("/api/channels/personal/analyze", {
        method: "POST",
        signal: ctl.signal,
        cache: "no-store",
        credentials: "omit",
        headers,
        body: JSON.stringify({
          reviewId: review.id,
          original: review.original,
          excerpt,
          question,
          useModel: true,
          permissionConfirmed: true,
        }),
      });
      if (!response.ok) throw new Error();
      const { reviewId, ...draft } = await response.json();
      const value = ReadingDraft.parse(draft);
      if (ctl.signal.aborted) return;
      setAnswers((old) => ({ ...old, [reviewId ?? review.id]: value }));
      if (reviewId)
        setResults(
          (old) =>
            old && {
              ...old,
              items: old.items.map((i) => (i.reviewId === review.id ? { ...i, reviewId } : i)),
            },
        );
    } catch {
      if (!ctl.signal.aborted) setError("未获得可核对的回答。请重新查询后再授权。");
    } finally {
      if (!ctl.signal.aborted) setBusy(false);
    }
  }
  return (
    <>
      <Dialog
        open
        fullWidth
        fullScreen={mobile}
        maxWidth="sm"
        onClose={close}
        aria-labelledby="lookup-title"
      >
        <DialogTitle id="lookup-title">查找来源</DialogTitle>
        {(personal || browser) && (
          <Tabs
            variant="fullWidth"
            value={Number(privateMode)}
            aria-label="来源范围"
            onChange={(_, i) => {
              reset();
              setPrivate(i === 1);
            }}
          >
            <Tab disabled={busy} label="公开资料" />
            <Tab disabled={busy} label="个人渠道" />
          </Tabs>
        )}
        <DialogContent dividers>
          <Stack spacing={2} sx={{ pt: 1 }}>
            {!privateMode ? (
              <Autocomplete
                freeSolo
                openOnFocus
                forcePopupIcon
                inputValue={address}
                onInputChange={(_, value, reason) => {
                  if (reason === "input" || reason === "clear") {
                    clear();
                    setAddress(value);
                    setSource(null);
                  }
                }}
                options={catalogOptions}
                disabled={busy}
                value={source}
                groupBy={(entry) => entry.category}
                filterOptions={(options, { inputValue }) => {
                  const terms = inputValue.trim().toLowerCase().split(/\s+/);
                  return options.filter((entry) => {
                    const text = [
                      entry.name,
                      entry.category,
                      new URL(entry.url).hostname,
                      ...entry.topics,
                    ]
                      .join(" ")
                      .toLowerCase();
                    return terms.every((term) => text.includes(term));
                  });
                }}
                renderOption={({ key, ...props }, entry) => (
                  <li key={key} {...props}>
                    <Box sx={{ minWidth: 0, overflowWrap: "anywhere" }}>
                      <Typography variant="body2">{entry.name}</Typography>
                      <Typography color="text.secondary" variant="caption">
                        {new URL(entry.url).hostname} ·{" "}
                        {canRead(entry.url) ? "可尝试读取" : "仅访问原站"}
                      </Typography>
                    </Box>
                  </li>
                )}
                getOptionKey={(entry) => (typeof entry === "string" ? entry : entry.url)}
                getOptionLabel={(entry) => (typeof entry === "string" ? entry : entry.name)}
                onChange={(_, entry) => {
                  clear();
                  setSource(typeof entry === "string" ? null : entry);
                  setAddress(typeof entry === "string" ? entry : (entry?.name ?? ""));
                }}
                noOptionsText="没有匹配的公开入口"
                clearText="清除"
                openText="查看入口"
                closeText="收起"
                renderInput={(params) => (
                  <TextField
                    {...params}
                    label="公开网址或站点名称"
                    size="small"
                    helperText={
                      url && !readable
                        ? "此环境暂时无法读取该网址，可访问原站。"
                        : (source?.url ??
                          (address.includes("://") && !url
                            ? "请输入不含登录信息的公开 HTTPS 网址，或选择推荐站点。"
                            : undefined))
                    }
                  />
                )}
              />
            ) : (
              <>
                <TextField
                  select
                  size="small"
                  label="平台"
                  value={custom ?? site.id}
                  disabled={busy}
                  onChange={(e) => choosePlatform(e.target.value)}
                >
                  {browser && <MenuItem value={browserSite}>添加网站</MenuItem>}
                  {browser &&
                    saved.map((origin) => (
                      <MenuItem key={origin} value={origin}>
                        {new URL(origin).hostname}
                      </MenuItem>
                    ))}
                  {personal &&
                    personalSites.map((s) => (
                      <MenuItem key={s.id} value={s.id}>
                        {s.name}
                      </MenuItem>
                    ))}
                </TextField>
                {manual ? (
                  <TextField
                    size="small"
                    label="网站网址"
                    value={address}
                    disabled={busy}
                    autoComplete="off"
                    error={!!address && !url}
                    helperText={address && !url ? "请填写不含登录信息的 HTTPS 网址。" : undefined}
                    onChange={(e) => {
                      clear();
                      setAddress(e.target.value);
                      const next = publicLink(e.target.value);
                      if (!next || new URL(next).origin !== custom) setCustom(browserSite);
                    }}
                  />
                ) : (
                  <TextField
                    size="small"
                    label="站内检索词"
                    value={query}
                    disabled={busy}
                    autoComplete="off"
                    slotProps={{ htmlInput: { maxLength: 120 } }}
                    onChange={(e) => {
                      clear();
                      setQuery(e.target.value);
                    }}
                  />
                )}
                {manual && (
                  <Box>
                    <Typography variant="body2">
                      {windowState === "dns"
                        ? "需要通过 Cloudflare DNS 解析网站和页面资源的域名。不会发送网页路径或登录信息。"
                        : windowState === "redirect"
                          ? "当前页面与指定网址不同，未读取内容。登录后可返回目标页。"
                          : windowState === "open"
                            ? "如需登录，请在新窗口中完成。可先选中文字，否则读取指定页面的可见正文。"
                            : "仅保存网站域名。登录状态留在本机，读取内容不会自动入库或外发。"}
                    </Typography>
                    {custom && saved.includes(custom) && (
                      <Button
                        size="small"
                        disabled={busy}
                        onClick={() => {
                          saveSites(saved.filter((v) => v !== custom));
                          choosePlatform(browserSite);
                        }}
                      >
                        从列表移除
                      </Button>
                    )}
                  </Box>
                )}
              </>
            )}
            {!privateMode && !gated && url && (!readable || error) && (
              <Button href={url} target="_blank" rel="noreferrer noopener">
                访问原站
              </Button>
            )}
            {gated && (
              <Box>
                <Typography variant="body2">
                  {adapter
                    ? login === "check"
                      ? "此页需要账号，可授权本机工具读取这一页。"
                      : login === "required"
                        ? "请先登录该平台。"
                        : "登录后回到这里继续。"
                    : browser
                      ? "此页需要登录，可在本机窗口打开。"
                      : "此页需要登录，请到原站查看。"}
                </Typography>
                {adapter ? (
                  <Button disabled={busy} onClick={resume}>
                    {login === "check"
                      ? "授权本机读取"
                      : login === "required"
                        ? "登录并继续"
                        : "我已登录，继续"}
                  </Button>
                ) : browser ? (
                  <Button onClick={() => personalWebsite(gated)}>登录并继续</Button>
                ) : (
                  <Button component="a" href={gated} target="_blank" rel="noreferrer noopener">
                    访问原站
                  </Button>
                )}
                <Button onClick={close}>跳过此来源</Button>
              </Box>
            )}
            {privateMode && !manual && !gated && !results && (
              <Typography variant="body2" sx={{ color: "text.secondary" }}>
                {site.detail
                  ? `先查看列表，点选后读取${site.detail}。发送给模型前会另行确认。`
                  : "仅查询列表，详情请到原站查看。"}
                关闭后清空。
              </Typography>
            )}
            {busy && (
              <>
                <LinearProgress />
                <Typography role="status" variant="body2">
                  正在读取…
                </Typography>
              </>
            )}
            {error && <Alert severity="warning">{error}</Alert>}
            {results && (
              <Stack spacing={1.5} divider={<Divider />}>
                <Typography variant="caption" sx={{ color: "text.secondary" }} role="status">
                  {results.items.length
                    ? (manual && url ? new URL(url).hostname : site.name) +
                      " · " +
                      new Date(results.checkedAt).toLocaleString("zh-CN") +
                      " 查询 · 线索待核实"
                    : "未取得可展示的结果。"}
                </Typography>
                {results.items.map((item, i) => {
                  const answer = item.reviewId ? answers[item.reviewId] : undefined;
                  return (
                    <Box key={item.itemId ?? i} sx={{ overflowWrap: "anywhere" }}>
                      <Typography variant="subtitle2">{item.title}</Typography>
                      <Typography variant="caption" sx={{ color: "text.secondary" }}>
                        {manual
                          ? item.selected
                            ? "所选文字"
                            : "页面正文"
                          : item.date || "发布时间未知"}
                        {manual
                          ? ""
                          : item.excerpt
                            ? " · " + site.detail
                            : item.itemId
                              ? ""
                              : " · 仅列表"}
                      </Typography>
                      {item.summary && !item.excerpt && (
                        <Box component="details">
                          <Typography component="summary" variant="body2">
                            查看列表摘要
                          </Typography>
                          <Typography variant="body2" sx={{ whiteSpace: "pre-wrap" }}>
                            {item.summary}
                          </Typography>
                        </Box>
                      )}
                      {item.excerpt && <PersonalText text={item.excerpt} />}
                      {item.itemId && !item.excerpt && (
                        <Button
                          size="small"
                          disabled={busy}
                          onClick={() => run("read", item.itemId)}
                        >
                          读取{site.detail}
                        </Button>
                      )}
                      {item.url && !manual && (
                        <Button
                          size="small"
                          href={item.url}
                          target="_blank"
                          rel="noreferrer noopener"
                        >
                          访问原站
                        </Button>
                      )}
                      {item.reviewId && item.excerpt && (
                        <Button
                          size="small"
                          disabled={busy}
                          onClick={() => {
                            const parts = ranges(item.excerpt!);
                            setReview({
                              id: item.reviewId!,
                              original: item.excerpt!,
                              parts,
                              part: 0,
                            });
                            setExcerpt(parts[0]!);
                            setQuestion("");
                            setPermitted(false);
                          }}
                        >
                          分析这段摘录
                        </Button>
                      )}
                      {item.reviewId && answer && (
                        <Stack spacing={1}>
                          {answer.passages.map((p, j) => (
                            <Box key={j}>
                              <Typography variant="body2">{p.text}</Typography>
                              {p.citations.map((ref, k) => (
                                <Typography component="blockquote" className="excerpt" key={k}>
                                  {ref.quote}
                                </Typography>
                              ))}
                            </Box>
                          ))}
                          {answer.unanswered.map((q, j) => (
                            <Typography variant="body2" key={j}>
                              {q}
                            </Typography>
                          ))}
                        </Stack>
                      )}
                    </Box>
                  );
                })}
                {privateMode &&
                  !manual &&
                  (results.more === "page" || results.more === "expand" ? (
                    <Button disabled={busy} onClick={() => run("more")}>
                      {results.more === "page" ? "加载更多" : "扩大检索范围"}
                    </Button>
                  ) : (
                    <Typography variant="caption" color="text.secondary">
                      {results.more === "end"
                        ? "当前可读取的结果已显示。"
                        : "此平台暂不支持续查，可到原站继续查看。"}
                    </Typography>
                  ))}
              </Stack>
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          {metered && !privateMode && !gated && readable && (
            <Typography variant="caption" color="text.secondary" sx={{ mr: "auto" }}>
              消耗 1 次额度
            </Typography>
          )}
          <Button color="inherit" onClick={close}>
            {busy ? "停止并关闭" : "关闭"}
          </Button>
          {manual && (
            <Button
              variant="contained"
              disabled={busy || !url}
              onClick={() =>
                browse(
                  windowState === "open" ? "read" : windowState === "redirect" ? "return" : "open",
                )
              }
            >
              {windowState === "open"
                ? "读取此页"
                : windowState === "redirect"
                  ? "返回目标页"
                  : windowState === "dns"
                    ? "同意并打开"
                    : custom === browserSite
                      ? "添加并打开"
                      : "打开网站"}
            </Button>
          )}
          {!manual && !gated && (privateMode || !results) && (
            <Button variant="contained" disabled={busy || !valid} onClick={() => void run()}>
              {privateMode ? "授权本次查询" : "保存并查看原文"}
            </Button>
          )}
        </DialogActions>
      </Dialog>
      {review && (
        <Dialog
          open
          fullWidth
          maxWidth="xs"
          onClose={() => setReview(undefined)}
          aria-labelledby="excerpt-review"
        >
          <DialogTitle id="excerpt-review">分析这段摘录</DialogTitle>
          <DialogContent dividers>
            <Stack spacing={2} sx={{ pt: 1 }}>
              <TextField
                label="问题"
                value={question}
                onChange={(e) => {
                  setQuestion(e.target.value);
                  setPermitted(false);
                }}
                size="small"
                slotProps={{ htmlInput: { maxLength: 300 } }}
              />
              {review.parts.length > 1 && (
                <TextField
                  select
                  size="small"
                  label="选择分析范围"
                  value={review.part}
                  onChange={(e) => {
                    const part = Number(e.target.value);
                    setReview({ ...review, part });
                    setExcerpt(review.parts[part]!);
                    setPermitted(false);
                  }}
                >
                  {review.parts.map((part, i) => (
                    <MenuItem key={i} value={i}>
                      第 {i + 1} 段 · {part.length} 字符
                    </MenuItem>
                  ))}
                </TextField>
              )}
              <TextField
                label="发给外部模型的摘录"
                multiline
                minRows={2}
                maxRows={6}
                value={excerpt}
                onChange={(e) => {
                  setExcerpt(e.target.value);
                  setPermitted(false);
                }}
                error={
                  !review.original.includes(excerpt.trim()) ||
                  excerpt.trim().length > PERSONAL_MODEL_LIMIT
                }
                helperText={
                  excerpt.trim().length > PERSONAL_MODEL_LIMIT
                    ? `本次最多发送 ${PERSONAL_MODEL_LIMIT} 个字符，请缩短摘录。`
                    : !review.original.includes(excerpt.trim())
                      ? "请保留一段连续原文。"
                      : `仅发送问题和所选 ${excerpt.trim().length} 个字符。${review.original.length > excerpt.trim().length ? "其余内容不发送。" : ""}`
                }
              />
              <FormControlLabel
                control={
                  <Checkbox checked={permitted} onChange={(e) => setPermitted(e.target.checked)} />
                }
                label="我有权阅读和外发这段内容，且不含第三方隐私或登录信息"
              />
            </Stack>
          </DialogContent>
          <DialogActions>
            <Button color="inherit" onClick={() => setReview(undefined)}>
              取消
            </Button>
            <Button
              variant="contained"
              disabled={
                !permitted ||
                excerpt.trim().length > PERSONAL_MODEL_LIMIT ||
                !excerpt.trim() ||
                !review.original.includes(excerpt.trim()) ||
                question.trim().length < 2
              }
              onClick={analyze}
            >
              确认发送
            </Button>
          </DialogActions>
        </Dialog>
      )}
    </>
  );
}
