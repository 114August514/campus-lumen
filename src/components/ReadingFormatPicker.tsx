import { ToggleButton, ToggleButtonGroup } from "@mui/material";
import { readingTitles, type ReadingFormat } from "../domain/reading-format";

export function ReadingFormatPicker({
  value,
  onChange,
  disabled = false,
}: {
  value: ReadingFormat;
  onChange: (format: ReadingFormat) => void;
  disabled?: boolean;
}) {
  return (
    <ToggleButtonGroup
      color="primary"
      fullWidth
      exclusive
      size="small"
      aria-label="成果形式"
      value={value}
      disabled={disabled}
      onChange={(_, next: ReadingFormat | null) => {
        if (next) onChange(next);
      }}
    >
      {Object.entries(readingTitles).map(([key, label]) => (
        <ToggleButton
          sx={{ minHeight: 38, py: 0.5, px: 0.25, borderColor: "divider" }}
          key={key}
          value={key}
        >
          {label}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}
