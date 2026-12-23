import { useEffect, useRef, type ClipboardEvent } from "react";
import { TextField } from "@mui/material";

interface Props {
  value: string;
  onChange: (code: string) => void;
  expired: boolean;
  pending: boolean;
  error: string;
}

export function EmailCode({ value, onChange, expired, pending, error }: Props) {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!pending && !expired) {
      input.current?.focus();
      if (error) input.current?.select();
    }
  }, [pending, expired, error]);
  const problem = error || (expired ? "验证码已过期。" : "");
  return (
    <TextField
      id="email-code"
      inputRef={input}
      name="code"
      type="text"
      variant="outlined"
      label="6 位验证码"
      fullWidth
      required
      disabled={expired}
      autoComplete="one-time-code"
      value={value}
      onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 6))}
      error={!!problem}
      helperText={problem || "5 分钟内有效"}
      slotProps={{
        input: { readOnly: pending },
        htmlInput: {
          inputMode: "numeric",
          enterKeyHint: "go",
          maxLength: 6,
          spellCheck: false,
          onPaste: (e: ClipboardEvent<HTMLInputElement>) => {
            const text = e.clipboardData.getData("text").trim().replace(/[\s-]/g, "");
            if (!pending && /^\d{6}$/.test(text)) {
              e.preventDefault();
              onChange(text);
            }
          },
        },
        formHelperText: { role: problem ? "alert" : "status", sx: { mt: 1, mx: 0, fontSize: 14 } },
      }}
      sx={{ "& input": { fontVariantNumeric: "tabular-nums", letterSpacing: "0.05em" } }}
    />
  );
}
