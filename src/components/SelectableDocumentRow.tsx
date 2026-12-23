import type { ReactNode } from "react";
import { Box, Checkbox, Stack, Typography } from "@mui/material";

export function SelectableDocumentList({
  children,
  maxHeight,
}: {
  children: ReactNode;
  maxHeight?: string | number | undefined;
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
  previewDisabled?: boolean | undefined;
  actions?: ReactNode | undefined;
}) {
  return (
    <Stack
      direction="row"
      className={
        checked ? "selectable-row document-row is-selected" : "selectable-row document-row"
      }
    >
      <Box
        component={onPreview ? "div" : "label"}
        className="selectable-row-main"
        sx={{ display: "flex" }}
      >
        <Checkbox
          checked={checked}
          onChange={onToggle}
          disabled={disabled}
          slotProps={{ input: { "aria-label": title } }}
        />
        <Box className="selectable-row-text">
          <Typography
            component="span"
            variant="body2"
            className="clamp-two selectable-row-title"
            title={title}
          >
            {onPreview ? (
              <button
                type="button"
                className="document-preview"
                disabled={previewDisabled}
                onClick={onPreview}
              >
                {title}
              </button>
            ) : (
              title
            )}
          </Typography>
          {(meta || date) && (
            <span className="row-hint">
              {meta && <span className="meta-host">{meta}</span>}
              {date && <span className="meta-date">{date}</span>}
            </span>
          )}
        </Box>
      </Box>
      {actions && (
        <Stack direction="row" className="selectable-row-actions">
          {actions}
        </Stack>
      )}
    </Stack>
  );
}
