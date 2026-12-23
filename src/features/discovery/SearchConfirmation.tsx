import { inTrial, metered } from "../../session";
import {
  Alert,
  Box,
  Button,
  Checkbox,
  FormControlLabel,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { WEB_FIRST_LIMIT } from "../../search/types";
import { type Discovery } from "./useDiscovery";

export function SearchConfirmation({
  open,
  close,
  approve,
  pendingLimit,
  editingSearch,
  edit,
  pendingSearchQuery,
  setPendingSearchQuery,
  includeCriteria,
  setIncludeCriteria,
  hasCriteria,
  activeCriteria,
}: Discovery["confirmation"]) {
  return (
    <Dialog open={open} onClose={close} maxWidth="sm" fullWidth>
      <DialogTitle>确认发送检索请求</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={1.5}>
          <Typography variant="body2">
            将发送至 Exa{metered ? " · 消耗 1 次联网额度" : ""}
          </Typography>
          {pendingLimit > WEB_FIRST_LIMIT && (
            <Typography variant="body2">
              重新检索最多 {pendingLimit} 个网页，重复网址会合并。
              {!inTrial && "本次请求可能产生额外费用。"}
            </Typography>
          )}
          {editingSearch ? (
            <TextField
              autoFocus
              multiline
              label="本次检索描述"
              value={pendingSearchQuery}
              onChange={(e) => setPendingSearchQuery(e.target.value)}
              slotProps={{ htmlInput: { maxLength: 4000 } }}
              helperText="不修改原始需求。"
            />
          ) : (
            <Box>
              <Typography
                sx={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", fontWeight: 500 }}
              >
                {pendingSearchQuery}
              </Typography>
              <Button size="small" onClick={edit}>
                编辑检索描述
              </Button>
            </Box>
          )}
          {pendingSearchQuery.trim().length > 4000 && (
            <Alert severity="info">请编辑检索描述，将其精简到 4000 字以内。</Alert>
          )}
          {activeCriteria.length > 12 && (
            <Alert severity="info">请先把参与检索的条件精简到 12 项以内。</Alert>
          )}
          {hasCriteria && (
            <FormControlLabel
              control={
                <Checkbox
                  checked={includeCriteria}
                  onChange={(e) => setIncludeCriteria(e.target.checked)}
                />
              }
              label="附上当前任务已确认的条件"
            />
          )}
          {activeCriteria.map((item) => (
            <Typography key={item.id} variant="body2">
              {item.importance === "hard" ? "硬性条件" : "偏好"}：{item.description}
            </Typography>
          ))}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={close}>返回编辑</Button>
        <Button
          variant="contained"
          disabled={
            pendingSearchQuery.trim().length < 2 ||
            pendingSearchQuery.trim().length > 4000 ||
            activeCriteria.length > 12
          }
          onClick={approve}
        >
          确认并搜索
        </Button>
      </DialogActions>
    </Dialog>
  );
}
