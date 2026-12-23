import { researchCatalog } from "../../search/research-catalog";
import { publicLink } from "../../domain/public-link";
import { apiFetch, metered } from "../../session";
import { useEffect, useRef, useState } from "react";
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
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
  personalResults,
  personalSiteFor,
  personalSites,
  type PersonalResults,
} from "../../domain/channels";
import type { SelectedSource } from "./SourceAnalysis";
import { ReadingDraft } from "../../domain/research";
import { CandidateSource } from "../../domain/comparison";
import { PersonalResultsList } from "./PersonalResultsList";
import { ExcerptReview, type Excerpt } from "./ExcerptReview";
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
  const [review, setReview] = useState<Excerpt>();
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
  async function analyze(question: string, excerpt: string) {
    if (!review || busy) return;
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
              <PersonalResultsList
                {...{ results, answers, site, manual, url, privateMode, busy, run }}
                onReview={(id, original) => setReview({ id, original })}
              />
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
        <ExcerptReview item={review} close={() => setReview(undefined)} onConfirm={analyze} />
      )}
    </>
  );
}
