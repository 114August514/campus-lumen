import { createRoot } from "react-dom/client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  Box,
  Button,
  CssBaseline,
  IconButton,
  InputAdornment,
  Stack,
  TextField,
  ThemeProvider,
  Typography,
} from "@mui/material";
import VisibilityOutlined from "@mui/icons-material/VisibilityOutlined";
import VisibilityOffOutlined from "@mui/icons-material/VisibilityOffOutlined";
import { theme } from "../../styles/theme";
import { EmailCode } from "./EmailCode";

const enabled = document.documentElement.dataset.mail === "yes";
type Mode = "email" | "account" | "verify";
type Task = "request" | "resend" | "login";
function Login() {
  const [mode, setMode] = useState<Mode>(enabled ? "email" : "account");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState({ address: "", at: 0 });
  const [now, setNow] = useState(Date.now);
  const [busy, setBusy] = useState<Task | null>(null);
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState("");
  const [invalidName, setInvalidName] = useState(false);
  const account = mode === "account",
    verify = mode === "verify";
  const pending = busy !== null;
  const firstField = useRef<HTMLInputElement>(null);
  const passwordField = useRef<HTMLInputElement>(null);
  const previousMode = useRef(mode);
  const title = verify ? "验证邮箱" : account ? "试用账号登录" : "登录 Campus Lumen";
  useEffect(() => {
    document.title = title.includes("Campus Lumen") ? title : title + " · Campus Lumen";
    if (!verify && previousMode.current !== mode) firstField.current?.focus();
    previousMode.current = mode;
  }, [mode, title, verify]);
  const age = Math.max(0, Math.floor((now - sent.at) / 1000));
  const seconds = Math.max(0, 60 - age),
    expired = age >= 300;
  useEffect(() => {
    if (!verify || expired) return;
    const update = () => setNow(Date.now());
    update();
    const id = setInterval(update, 1000);
    document.addEventListener("visibilitychange", update);
    window.addEventListener("focus", update);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", update);
      window.removeEventListener("focus", update);
    };
  }, [verify, expired, sent.at]);
  function change(to: Mode) {
    setError("");
    setInvalidName(false);
    setVisible(false);
    setCode("");
    setMode(to);
  }
  async function post(task: Task, data: Record<string, unknown>) {
    if (pending) return;
    const address = email.trim().toLowerCase();
    const sending = task !== "login";
    if (sending && address === sent.address && Date.now() < sent.at + 60000) {
      setNow(Date.now());
      change("verify");
      return;
    }
    setBusy(task);
    setError("");
    try {
      const response = await fetch(
        sending ? "/api/email/request" : account ? "/api/login" : "/api/email/verify",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
          signal: AbortSignal.timeout(12000),
        },
      );
      if (response.ok) {
        if (!sending) {
          try {
            localStorage.setItem("lumen-logout", String(Date.now()));
          } catch {}
          location.replace("/");
          return;
        }
        const at = Date.now();
        setSent({ address, at });
        setNow(at);
        setEmail(email.trim());
        change("verify");
      } else {
        setError(
          response.status === 401
            ? account
              ? "账号或密码有误，请核对邀请信息。"
              : "验证码有误或已失效，请重新输入。"
            : response.status === 429
              ? "尝试次数过多，请稍后再试。"
              : response.status === 410
                ? "本次试用已结束。"
                : sending
                  ? "未能发送，请稍后重试。"
                  : "暂时无法登录，请稍后重试。",
        );
      }
    } catch {
      setError("连接失败，请检查网络后重试。");
    }
    setBusy(null);
  }
  function login(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    if (verify && expired) {
      void post("resend", { email });
      return;
    }
    if (verify && code.length !== 6) {
      setError("请输入 6 位数字验证码。");
      return;
    }
    if (!verify) {
      const field = firstField.current;
      if (!field?.value.trim() || field.validity.typeMismatch) {
        setInvalidName(account);
        setError(account ? "请输入试用账号。" : "请输入有效的邮箱地址。");
        field?.focus();
        return;
      }
      if (account && !passwordField.current?.value) {
        setError("请输入试用密码。");
        passwordField.current?.focus();
        return;
      }
    }
    const form = Object.fromEntries(new FormData(e.currentTarget));
    void post(
      mode === "email" ? "request" : "login",
      account ? form : verify ? { email, code } : { email: email.trim() },
    );
  }
  const refresh = verify && expired;
  const primary = refresh ? "重新发送" : mode === "email" ? "获取验证码" : "登录";
  const submitting = busy === "request" || busy === "login" || (refresh && busy === "resend");
  const loading = refresh
    ? "正在重发…"
    : busy === "request"
      ? "正在发送…"
      : verify
        ? "正在验证…"
        : "正在登录…";
  const message = error || (expired && verify ? "验证码已过期，请重新发送。" : "");
  const nameError = account && invalidName && !!message;
  const help = { formHelperText: { role: "alert", sx: { mx: 0, mt: 1, fontSize: 14 } } };
  return (
    <Box
      component="main"
      sx={{
        minHeight: "100svh",
        px: 2.5,
        pb: 4,
        pt: "max(32px, calc(50svh - 196px))",
        bgcolor: "background.paper",
        display: "flex",
        justifyContent: "center",
        alignItems: "flex-start",
        "@media(max-height:520px)": { pt: 2.5, pb: 2 },
        "& .Mui-focusVisible": {
          outline: "2px solid",
          outlineColor: "primary.main",
          outlineOffset: 3,
        },
      }}
    >
      <Stack
        sx={{
          width: "100%",
          maxWidth: 336,
          alignItems: "center",
          textAlign: "center",
          "& .MuiFormLabel-asterisk": { display: "none" },
          "& .MuiOutlinedInput-root": { borderRadius: 1.25, minHeight: 48 },
          "& .MuiOutlinedInput-input": { py: 1.5, fontSize: 16, lineHeight: "24px", height: 24 },
          "& .MuiInputLabel-root:not(.MuiInputLabel-shrink)": {
            transform: "translate(14px, 12px) scale(1)",
          },
          "& .MuiFormHelperText-root": { textAlign: "left" },
          "& .MuiButton-root": { minHeight: 44 },
          "@media(max-height:520px)": {
            "& img": { width: 40, height: 40 },
            "& h1": { mt: 1 },
            "& form": { mt: 2 },
          },
        }}
      >
        <img
          src="/campus-lumen-mark.svg"
          width={56}
          height={56}
          alt={mode === "email" ? "" : "Campus Lumen"}
        />
        <Typography
          component="h1"
          variant="h2"
          id="title"
          sx={{ mt: 2.5, fontSize: 23, lineHeight: "32px", fontWeight: 600 }}
        >
          {title}
        </Typography>
        {verify ? (
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              maxWidth: "100%",
              gap: 0.5,
              mt: 0.25,
            }}
          >
            <Typography
              variant="body2"
              sx={{
                color: "text.secondary",
                minWidth: 0,
                overflowWrap: "anywhere",
                textWrap: "balance",
              }}
            >
              {email.split("@")[0]}
              <wbr />
              <Box
                component="span"
                sx={{ display: "inline-block", maxWidth: "100%", verticalAlign: "top" }}
              >
                @{email.split("@")[1]}
              </Box>
            </Typography>
            <Button
              disabled={pending}
              type="button"
              aria-label="更换邮箱"
              sx={{ p: 0.5, minWidth: 44, flexShrink: 0 }}
              onClick={() => change("email")}
            >
              更换
            </Button>
          </Box>
        ) : (
          <Typography variant="body2" sx={{ color: "text.secondary", mt: 1, lineHeight: "24px" }}>
            {account ? "请使用邀请中的密码，勿填学校密码" : "首次登录将自动注册"}
          </Typography>
        )}
        <Stack
          component="form"
          method="post"
          action="/api/login"
          key={mode}
          noValidate
          aria-labelledby="title"
          onSubmit={login}
          onInput={() => {
            setInvalidName(false);
            setError("");
          }}
          sx={{ width: "100%", gap: 2, mt: verify ? 1.75 : 3.5, textAlign: "left" }}
        >
          {account ? (
            <>
              <TextField
                inputRef={firstField}
                name="username"
                label="试用账号"
                required
                autoComplete="username"
                error={nameError}
                helperText={nameError ? message : null}
                slotProps={{
                  ...help,
                  input: { readOnly: pending },
                  htmlInput: { autoCapitalize: "none", spellCheck: false, maxLength: 64 },
                }}
              />
              <TextField
                name="password"
                label="试用密码"
                inputRef={passwordField}
                required
                type={visible ? "text" : "password"}
                autoComplete="current-password"
                error={!!message && !nameError}
                helperText={!nameError ? message : null}
                slotProps={{
                  ...help,
                  htmlInput: { maxLength: 256 },
                  input: {
                    readOnly: pending,
                    endAdornment: (
                      <InputAdornment position="end">
                        <IconButton
                          type="button"
                          edge="end"
                          sx={{ width: 44, height: 44, mr: -1.25 }}
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => setVisible(!visible)}
                          aria-label={visible ? "隐藏密码" : "显示密码"}
                        >
                          {visible ? (
                            <VisibilityOffOutlined fontSize="small" />
                          ) : (
                            <VisibilityOutlined fontSize="small" />
                          )}
                        </IconButton>
                      </InputAdornment>
                    ),
                  },
                }}
              />
            </>
          ) : verify ? (
            <EmailCode
              value={code}
              onChange={(c) => {
                setCode(c);
                setError("");
              }}
              expired={expired}
              pending={pending}
              error={error}
            />
          ) : (
            <TextField
              inputRef={firstField}
              name="email"
              label="邮箱地址"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              error={!!error}
              helperText={error}
              slotProps={{
                ...help,
                input: { readOnly: pending },
                htmlInput: { autoCapitalize: "none", spellCheck: false, maxLength: 254 },
              }}
            />
          )}
          <Button
            variant="contained"
            fullWidth
            type="submit"
            disabled={pending}
            aria-busy={submitting}
            sx={{
              height: 46,
              fontWeight: 500,
              fontSize: 16,
              borderRadius: 1.25,
              "&[aria-busy=true].Mui-disabled": {
                bgcolor: "primary.main",
                color: "primary.contrastText",
              },
            }}
          >
            {submitting ? loading : primary}
          </Button>
        </Stack>
        {refresh ? null : verify ? (
          <Button
            type="button"
            onClick={() => post("resend", { email })}
            disabled={pending || seconds > 0}
            sx={{
              mt: 1,
              fontSize: 14,
              fontVariantNumeric: "tabular-nums",
              "&.Mui-disabled": { color: "text.secondary" },
            }}
          >
            {busy === "resend" ? "正在重发…" : seconds ? seconds + " 秒后重发" : "重新发送"}
          </Button>
        ) : (
          enabled && (
            <Button
              type="button"
              disabled={pending}
              onClick={() => change(account ? "email" : "account")}
              sx={{
                mt: 1,
                color: "text.secondary",
                "&.Mui-disabled": { color: "text.secondary" },
                "&:hover": { color: "primary.main" },
              }}
            >
              {account ? "使用邮箱登录" : "使用试用账号登录"}
            </Button>
          )
        )}
      </Stack>
    </Box>
  );
}
createRoot(document.getElementById("root")!).render(
  <ThemeProvider theme={theme}>
    <CssBaseline />
    <Login />
  </ThemeProvider>,
);
