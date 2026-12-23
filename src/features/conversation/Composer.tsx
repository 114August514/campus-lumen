import { type RefObject } from "react";
import { Box, Button, IconButton, Stack, TextField, Tooltip, Typography } from "@mui/material";
import ArrowUpwardRounded from "@mui/icons-material/ArrowUpwardRounded";
import AccountBalanceOutlined from "@mui/icons-material/AccountBalanceOutlined";
import LibraryBooksOutlined from "@mui/icons-material/LibraryBooksOutlined";
import LanguageOutlined from "@mui/icons-material/LanguageOutlined";
import TuneRounded from "@mui/icons-material/TuneRounded";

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
