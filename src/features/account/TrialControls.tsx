import { useEffect, useState } from "react";
import LogoutRounded from "@mui/icons-material/LogoutRounded";
import QuestionAnswerOutlined from "@mui/icons-material/QuestionAnswerOutlined";
import ExpandMoreRounded from "@mui/icons-material/ExpandMoreRounded";
import { Box, Button, ListItemIcon, Menu, MenuItem, Typography, Snackbar } from "@mui/material";
import { Online } from "./Online";
import { apiFetch, metered } from "../../session";

export function TrialControls({ query }: { query: string }) {
  const [remaining, setRemaining] = useState<number | null>();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [failure, setFailure] = useState(false);
  const [ask, setAsk] = useState(false);
  useEffect(() => {
    let ctl: AbortController;
    const update = () => {
      ctl?.abort();
      ctl = new AbortController();
      void apiFetch("/api/health", { signal: ctl.signal })
        .then((r) => r.json())
        .then((v) => setRemaining(v.remaining))
        .catch(() => {});
    };
    update();
    window.addEventListener("lumen-usage", update);
    return () => {
      ctl.abort();
      window.removeEventListener("lumen-usage", update);
    };
  }, []);
  async function logout() {
    setAnchor(null);
    try {
      const res = await apiFetch("/api/logout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      if (!res.ok) throw Error();
      try {
        localStorage.setItem("lumen-logout", String(Date.now()));
      } catch {}
      location.replace("/");
    } catch {
      setFailure(true);
    }
  }
  const quotaLabel = metered ? "剩余 " + (remaining ?? "—") + " 次" : "不限次数";
  return (
    <>
      <Button size="small" onClick={() => setAsk(true)} startIcon={<QuestionAnswerOutlined />}>
        联网问答
      </Button>
      <Button
        size="small"
        aria-label={"试用账号，" + quotaLabel}
        aria-haspopup="menu"
        aria-expanded={!!anchor}
        endIcon={<ExpandMoreRounded />}
        onClick={(e) => setAnchor(e.currentTarget)}
      >
        {quotaLabel}
      </Button>
      <Menu
        anchorEl={anchor}
        open={!!anchor}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
      >
        <Box sx={{ px: 1.5, py: 1 }}>
          <Typography variant="subtitle2">试用额度</Typography>
          <Typography variant="body2" sx={{ mt: 0.5, color: "text.secondary" }}>
            {metered ? (
              <>
                每天 10 次，累计 70 次。
                <br />
                深度研究按轮计，校内检索免费。
              </>
            ) : (
              "此账号不设每日和累计次数上限。"
            )}
          </Typography>
        </Box>
        <MenuItem onClick={() => void logout()}>
          <ListItemIcon>
            <LogoutRounded fontSize="small" />
          </ListItemIcon>
          退出登录
        </MenuItem>
      </Menu>
      <Snackbar
        open={failure}
        onClose={() => setFailure(false)}
        message="退出失败，请检查网络后重试。"
      />
      {ask && <Online answer initial={query} close={() => setAsk(false)} />}
    </>
  );
}
