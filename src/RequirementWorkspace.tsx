import { useState } from "react";
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  ListItemButton,
  MenuItem,
  Stack,
  TextField,
  Tooltip,
  Typography,
  useMediaQuery,
} from "@mui/material";
import AddRounded from "@mui/icons-material/AddRounded";
import ChevronRightRounded from "@mui/icons-material/ChevronRightRounded";
import EditOutlined from "@mui/icons-material/EditOutlined";
import {
  fullContext,
  type PropertyEdit,
  type PropertyKind,
  type RequirementWorkspace,
} from "./useRequirementWorkspace";
export { useRequirementWorkspace, type RequirementWorkspace } from "./useRequirementWorkspace";

const labels = { hard: "必要条件", soft: "个人偏好", information: "想了解", unresolved: "待核实" };
const groups = Object.keys(labels) as PropertyKind[];

export function RequirementDetails({
  workspace: w,
  onSaved,
  onGuide,
}: {
  workspace: RequirementWorkspace;
  onGuide?: (context: string) => void;
  onSaved?: () => void;
}) {
  const mobile = useMediaQuery("(max-width:599px)");
  const draft = w.details;
  if (!draft) return null;
  const context = fullContext(draft, w.requested);
  const tooLong = context.length > 8000;
  const save = (analyze: boolean) => {
    w.applyDetails(draft);
    if (analyze) void w.generate(undefined, context);
    onSaved?.();
  };
  return (
    <Dialog
      open
      fullWidth
      maxWidth="sm"
      fullScreen={mobile}
      onClose={() => w.setDetails(null)}
      aria-labelledby="goal-dialog-title"
    >
      <DialogTitle id="goal-dialog-title">完整需求</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2.5} sx={{ pt: 0.75 }}>
          <TextField
            autoFocus
            label="原始问题"
            multiline
            minRows={2}
            maxRows={6}
            size="small"
            fullWidth
            value={draft.text}
            onChange={(e) => w.setDetails({ ...draft, text: e.target.value })}
            slotProps={{ htmlInput: { maxLength: 8000 } }}
          />
          <TextField
            label="个人背景（可选）"
            multiline
            maxRows={4}
            size="small"
            fullWidth
            value={draft.background}
            onChange={(e) => w.setDetails({ ...draft, background: e.target.value })}
            slotProps={{ htmlInput: { maxLength: 2000 } }}
          />
          {draft.clarifications.map((c, i) => (
            <Stack key={i} spacing={0.75}>
              <Typography variant="body2" component="label" htmlFor={"detail-" + i}>
                {c.question}
              </Typography>
              <TextField
                size="small"
                id={"detail-" + i}
                multiline
                placeholder="可选回答"
                value={c.answer}
                onChange={(e) =>
                  w.setDetails({
                    ...draft,
                    clarifications: draft.clarifications.map((a, j) =>
                      i === j ? { ...a, answer: e.target.value } : a,
                    ),
                  })
                }
                slotProps={{ htmlInput: { maxLength: 8000 } }}
              />
            </Stack>
          ))}
          {w.requested.length > 0 && (
            <Box>
              <Typography variant="subtitle2">想了解</Typography>
              {w.requested.map((v) => (
                <Typography key={v} variant="body2">
                  {v}
                </Typography>
              ))}
            </Box>
          )}
          {w.confirmed.length > 0 && (
            <Box>
              <Typography variant="subtitle2">已记录的条件</Typography>
              {w.confirmed.map((v) => (
                <Typography key={v.id} variant="body2">
                  {labels[v.importance]}　{v.description}
                </Typography>
              ))}
            </Box>
          )}
          {tooLong && (
            <Alert severity="warning">问题和补充内容合计不能超过 8,000 字，请精简后再保存。</Alert>
          )}
          <Typography variant="caption" sx={{ color: "text.secondary" }}>
            生成建议时，以上问题、背景和回答将发给模型。
          </Typography>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button color="inherit" onClick={() => w.setDetails(null)}>
          取消
        </Button>
        {onGuide && (
          <Button disabled={tooLong || w.loading} onClick={() => onGuide(context)}>
            引导追问
          </Button>
        )}
        <Button variant="outlined" color="inherit" disabled={tooLong} onClick={() => save(false)}>
          保存修改
        </Button>
        <Button
          disabled={tooLong || !context.trim() || w.loading}
          variant="contained"
          onClick={() => save(true)}
        >
          生成需求建议
        </Button>
      </DialogActions>
    </Dialog>
  );
}

function InlineEditor({ w, item }: { w: RequirementWorkspace; item: PropertyEdit }) {
  const [duplicate, setDuplicate] = useState(false);
  const hint = w.proposal?.suggestions.find((s) => s.requirement.id === item.suggestion);
  const handleChange = (changes: Partial<PropertyEdit>) => {
    setDuplicate(false);
    w.setEditing({ ...item, ...changes });
  };
  const cancel = () => w.setEditing(null);
  return (
    <Stack
      className="inline-editor"
      spacing={1.25}
      component="form"
      onSubmit={(e) => {
        e.preventDefault();
        if (!w.storeProperty(item)) setDuplicate(true);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape" && !e.nativeEvent.isComposing) {
          e.preventDefault();
          e.stopPropagation();
          cancel();
        }
      }}
    >
      <TextField
        label="内容"
        autoFocus
        size="small"
        multiline
        maxRows={6}
        value={item.value}
        onChange={(e) => handleChange({ value: e.target.value })}
        slotProps={{ htmlInput: { maxLength: 500 } }}
      />
      <TextField
        select
        size="small"
        label="归类"
        value={item.kind}
        onChange={(e) => handleChange({ kind: e.target.value as PropertyKind })}
      >
        {groups.map((g) => (
          <MenuItem key={g} value={g}>
            {labels[g]}
          </MenuItem>
        ))}
      </TextField>
      {hint?.userQuote && (
        <Typography variant="caption" sx={{ color: "text.secondary" }}>
          你的原话　{hint.userQuote}
        </Typography>
      )}
      {item.kind === "information" && (
        <Typography variant="caption" sx={{ color: "text.secondary" }}>
          仅作为想查清的内容，不用于筛选。
        </Typography>
      )}
      {duplicate && <Alert severity="warning">这项内容已记录。</Alert>}
      <Stack direction="row" useFlexGap sx={{ gap: 0.5, alignItems: "center", flexWrap: "wrap" }}>
        {(item.id || item.suggestion || item.infoIndex !== undefined) && (
          <Button
            size="small"
            color={item.suggestion ? "inherit" : "error"}
            onClick={() => w.discardProperty(item)}
          >
            {item.suggestion ? "忽略" : "移除"}
          </Button>
        )}
        <Box sx={{ flex: 1 }} />
        <Button size="small" color="inherit" onClick={cancel}>
          取消
        </Button>
        <Button type="submit" size="small" variant="contained" disabled={!item.value.trim()}>
          {item.suggestion ? "确认" : "保存"}
        </Button>
      </Stack>
    </Stack>
  );
}

export function RequirementPanel({ workspace: w }: { workspace: RequirementWorkspace }) {
  const draft = w.editing;
  const pending = w.proposal?.suggestions ?? [];
  const goal = w.proposal?.goal || w.text.split("\n")[0];
  return (
    <Stack className="properties" spacing={1.75}>
      <Box>
        <Stack className="property-header" direction="row">
          <Typography component="h2" variant="subtitle2">
            研究目标
          </Typography>
          <Button color="inherit" size="small" onClick={() => w.showDetails()}>
            {goal ? "查看与编辑" : "编辑需求"}
          </Button>
        </Stack>
        {goal ? (
          <Typography className="goal-copy" title={goal}>
            {goal}
          </Typography>
        ) : (
          <Typography variant="body2" sx={{ color: "text.secondary" }}>
            还没有问题，可以先记下条件。
          </Typography>
        )}
        {w.loading && (
          <Button onClick={w.cancel} size="small">
            取消需求理解
          </Button>
        )}
        {w.error && (
          <Alert sx={{ mt: 1 }} severity="warning">
            {w.error}
          </Alert>
        )}
      </Box>
      {w.profile && (
        <Box>
          <Stack className="property-header" direction="row">
            <Typography component="h3" className="property-label">
              个人背景
            </Typography>
          </Stack>
          <ListItemButton className="property-value" onClick={() => w.showDetails()}>
            <span className="clamp-two">{w.profile}</span>
            <EditOutlined className="on-edit" />
          </ListItemButton>
        </Box>
      )}
      {groups.map((kind) => {
        const values: PropertyEdit[] =
          kind === "information"
            ? w.requested.map((value, i) => ({ value, kind, infoIndex: i }))
            : w.confirmed
                .filter((c) => c.importance === kind)
                .map((c) => ({ id: c.id, kind, value: c.description }));
        if (!values.length) return null;
        return (
          <Box component="section" aria-label={labels[kind]} key={kind}>
            <Stack className="property-header" direction="row">
              <Typography component="h3" className="property-label">
                {labels[kind]}
              </Typography>
              <Tooltip title={"添加" + labels[kind]}>
                <IconButton
                  size="small"
                  aria-label={"添加" + labels[kind]}
                  disabled={!!draft}
                  onClick={() => w.setEditing({ kind, value: "" })}
                >
                  <AddRounded fontSize="small" />
                </IconButton>
              </Tooltip>
            </Stack>
            {values.map((v) => {
              const key = v.id ?? "info-" + v.infoIndex;
              if (draft && (v.id ? draft.id === v.id : draft.infoIndex === v.infoIndex))
                return <InlineEditor key={key} w={w} item={draft} />;
              return (
                <ListItemButton
                  key={key}
                  className="property-value"
                  disabled={!!draft}
                  title={v.value}
                  aria-label={"编辑 " + v.value}
                  onClick={() => w.setEditing(v)}
                >
                  <span className="clamp-two">{v.value}</span>
                  <EditOutlined className="on-edit" />
                </ListItemButton>
              );
            })}
          </Box>
        );
      })}
      {!!(pending.length || w.pending.length) && (
        <Stack spacing={1} sx={{ pt: 1.25, borderTop: 1, borderColor: "divider" }}>
          <Stack
            direction="row"
            sx={{ alignItems: "baseline", justifyContent: "space-between", gap: 1 }}
          >
            <Typography component="h3" className="property-label" sx={{ m: 0 }}>
              待确认
            </Typography>
            <Typography variant="caption" color="text.secondary">
              一键归类或点选编辑
            </Typography>
          </Stack>
          {w.pending.length > 0 && (
            <Box>
              {pending.length > 0 && (
                <Typography
                  variant="caption"
                  color="text.secondary"
                  sx={{ display: "block", mb: 0.25 }}
                >
                  待补充问题
                </Typography>
              )}
              {w.pending.map((q) => (
                <ListItemButton className="property-value" key={q} onClick={() => w.showDetails()}>
                  <span className="clamp-two">{q}</span>
                  <ChevronRightRounded />
                </ListItemButton>
              ))}
            </Box>
          )}
          {pending.length > 0 && (
            <Stack
              spacing={0.75}
              sx={w.pending.length ? { pt: 0.75, borderTop: 1, borderColor: "divider" } : undefined}
            >
              {w.pending.length > 0 && (
                <Typography variant="caption" color="text.secondary">
                  待归类条件
                </Typography>
              )}
              {pending.map((s, idx) =>
                draft?.suggestion === s.requirement.id ? (
                  <InlineEditor w={w} item={draft} key={s.requirement.id} />
                ) : (
                  <Stack
                    key={s.requirement.id}
                    spacing={0.5}
                    sx={{ pt: idx ? 0.75 : 0, borderTop: idx ? 1 : 0, borderColor: "divider" }}
                  >
                    <ListItemButton
                      className="property-value"
                      disabled={!!draft}
                      onClick={() =>
                        w.setEditing({
                          suggestion: s.requirement.id,
                          value: s.requirement.description,
                          kind: s.suggestedImportance,
                        })
                      }
                    >
                      <span className="clamp-two">{s.requirement.description}</span>
                      <EditOutlined className="on-edit" />
                    </ListItemButton>
                    <Stack direction="row" useFlexGap sx={{ gap: 0.75, flexWrap: "wrap" }}>
                      <Button
                        size="small"
                        variant="outlined"
                        color={s.suggestedImportance === "hard" ? "primary" : "inherit"}
                        disabled={!!draft}
                        onClick={() =>
                          w.storeProperty({
                            suggestion: s.requirement.id,
                            value: s.requirement.description,
                            kind: "hard",
                          })
                        }
                      >
                        设为必要
                      </Button>
                      <Button
                        size="small"
                        variant="outlined"
                        color={s.suggestedImportance === "soft" ? "primary" : "inherit"}
                        disabled={!!draft}
                        onClick={() =>
                          w.storeProperty({
                            suggestion: s.requirement.id,
                            value: s.requirement.description,
                            kind: "soft",
                          })
                        }
                      >
                        设为偏好
                      </Button>
                      <Button
                        size="small"
                        color="inherit"
                        disabled={!!draft}
                        onClick={() =>
                          w.discardProperty({
                            suggestion: s.requirement.id,
                            value: s.requirement.description,
                            kind: s.suggestedImportance,
                          })
                        }
                      >
                        忽略
                      </Button>
                    </Stack>
                  </Stack>
                ),
              )}
            </Stack>
          )}
        </Stack>
      )}
      {draft && !draft.id && draft.infoIndex === undefined && !draft.suggestion ? (
        <InlineEditor w={w} item={draft} />
      ) : (
        !draft && (
          <Button
            color="inherit"
            className="context-add"
            size="small"
            startIcon={<AddRounded />}
            onClick={() => w.setEditing({ kind: "hard", value: "" })}
          >
            添加条件
          </Button>
        )
      )}
    </Stack>
  );
}
