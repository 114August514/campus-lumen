import type { ReactNode } from "react";
import { Box, Button, Checkbox, FormControlLabel, Stack, Typography } from "@mui/material";

export const STATUS_TONE = {
  met: { bgcolor: "#EAF5F0", color: "#1E5F4D" },
  violated: { bgcolor: "#FCECEF", color: "#9C2932" },
  conflicting: { bgcolor: "#FDF3E6", color: "#895A13" },
  unknown: { bgcolor: "#F1F4F8", color: "#4D596B" },
} as const;

export function SelectableDocumentList({
  children,
  maxHeight,
}: {
  children: ReactNode;
  maxHeight?: string | number;
}) {
  return (
    <Box
      className="selectable-list"
      sx={maxHeight ? { maxHeight, overflowY: "auto", overscrollBehavior: "contain" } : undefined}
    >
      {children}
    </Box>
  );
}

export function SelectableDocumentRow({
  checked,
  disabled,
  onToggle,
  title,
  meta,
  date,
  onPreview,
  previewLabel = "预览",
  previewDisabled,
  actions,
}: {
  checked: boolean;
  disabled?: boolean | undefined;
  onToggle: () => void;
  title: string;
  meta?: string | undefined;
  date?: string | undefined;
  onPreview?: (() => void) | undefined;
  previewLabel?: string | undefined;
  previewDisabled?: boolean | undefined;
  actions?: ReactNode | undefined;
}) {
  return (
    <Stack
      direction="row"
      className={checked ? "selectable-row document-row is-selected" : "selectable-row document-row"}
    >
      <FormControlLabel
        className="selectable-row-main"
        disableTypography
        disabled={Boolean(disabled)}
        control={<Checkbox checked={checked} onChange={onToggle} />}
        label={
          <Box className="selectable-row-text">
            <Typography component="span" variant="body2" className="clamp-two selectable-row-title" title={title}>
              {title}
            </Typography>
            {(meta || date) && (
              <span className="row-hint">
                {meta && <span className="meta-host">{meta}</span>}
                {date && <span className="meta-date">{date}</span>}
              </span>
            )}
          </Box>
        }
      />
      {(onPreview || actions) && (
        <Stack direction="row" className="selectable-row-actions">
          {onPreview && (
            <Button
              size="small"
              color="inherit"
              className="row-secondary-action"
              disabled={Boolean(previewDisabled)}
              aria-label={previewLabel + " " + title}
              onClick={onPreview}
            >
              {previewLabel}
            </Button>
          )}
          {actions}
        </Stack>
      )}
    </Stack>
  );
}
