import { SOURCE_BATCH_LIMIT, addToSelection } from "../../domain/source-batch";
import { apiFetch } from "../../session";
import { useEffect, useRef, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  IconButton,
  LinearProgress,
  Stack,
  TextField,
  Tooltip,
  Typography,
  useMediaQuery,
} from "@mui/material";
import DeleteOutlineRounded from "@mui/icons-material/DeleteOutlineRounded";
import UploadFileRounded from "@mui/icons-material/UploadFileRounded";
import {
  fileKey,
  fileModelKey,
  fileOrigin,
  localFiles,
  ProjectFile,
} from "../../domain/project-files";
import { Brief } from "../../domain/brief";
import type { SelectedSource } from "../sources/SourceAnalysis";
import {
  SelectableDocumentList,
  SelectableDocumentRow,
} from "../../components/SelectableDocumentRow";

export function ProjectFiles({
  project,
  initial,
  modelAvailable = false,
  onClose,
  onPreview,
  onReady,
}: {
  project: string;
  initial: string;
  modelAvailable?: boolean;
  onClose: () => void;
  onPreview: (s: SelectedSource) => void;
  onReady: (b: Brief) => void;
}) {
  const [files, setFiles] = useState(() => {
    try {
      return localFiles(project);
    } catch {
      return null;
    }
  });
  const [ids, setIds] = useState<string[]>([]);
  const [question, setQuestion] = useState(initial);
  const [allowModel, setAllowModel] = useState(() => {
    try {
      return localStorage.getItem(fileModelKey(project)) === "1";
    } catch {
      return false;
    }
  });
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const mobile = useMediaQuery("(max-width:599px)");
  const input = useRef<HTMLInputElement>(null);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);
  function replace(next: ProjectFile[]) {
    localStorage.setItem(fileKey(project), JSON.stringify(next));
    setFiles(next);
  }
  async function run(label: string, work: (signal: AbortSignal) => Promise<void>) {
    if (busy) return;
    const controller = new AbortController();
    abort.current = controller;
    setBusy(label);
    setError("");
    try {
      await work(controller.signal);
    } catch (e) {
      if (!controller.signal.aborted)
        setError(
          e instanceof DOMException && e.name === "QuotaExceededError"
            ? "本机空间不足，文件未保存。可先移除不需要的文件。"
            : "读取失败，请检查格式或改用可复制文字的文件。",
        );
    } finally {
      if (!controller.signal.aborted) setBusy("");
    }
  }
  function upload(file: File) {
    if (!files) return;
    if (file.size > 10 * 1024 * 1024) {
      setError("文件超过 10 MB。");
      return;
    }
    void run("正在导入文件", async (signal) => {
      const body = new FormData();
      body.set("file", file);
      const r = await apiFetch("/api/files/parse", { method: "POST", signal, body });
      if (!r.ok) throw new Error();
      const item = ProjectFile.parse(await r.json());
      signal.throwIfAborted();
      replace([item, ...files.filter((v) => v.versionId !== item.versionId)]);
      setIds((old) => addToSelection(old, [item.versionId]));
    });
  }
  function toggleModel(checked: boolean) {
    setAllowModel(checked);
    try {
      if (checked) localStorage.setItem(fileModelKey(project), "1");
      else localStorage.removeItem(fileModelKey(project));
    } catch {}
  }
  function read() {
    if (!files || !ids.length || !question.trim()) return;
    const selected = files.filter((f) => ids.includes(f.versionId));
    const useModel = modelAvailable && allowModel;
    void run(useModel ? "正在分析文件" : "正在查找原文", async (signal) => {
      const r = await apiFetch("/api/files/read", {
        method: "POST",
        signal,
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          files: selected,
          question,
          ...(useModel ? { useModel: true } : {}),
        }),
      });
      if (!r.ok) throw new Error();
      const result = Brief.parse(await r.json());
      if (
        !result.reading?.files ||
        result.choices.length !== selected.length ||
        !result.choices.every((c, i) => c.members[0]?.source.versionId === selected[i]?.versionId)
      )
        throw new Error();
      signal.throwIfAborted();
      onReady(result);
    });
  }
  return (
    <Dialog
      open
      maxWidth="sm"
      fullWidth
      fullScreen={mobile}
      onClose={onClose}
      aria-labelledby="files-title"
    >
      <DialogTitle id="files-title">项目文件</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          <Box>
            <Typography variant="caption" component="p" sx={{ color: "text.secondary" }}>
              文件内容仅保存在此浏览器，默认不外发。
            </Typography>
            <input
              ref={input}
              type="file"
              hidden
              accept=".txt,.md,.csv,.pdf,.docx,.xlsx,.pptx"
              aria-label="选择项目文件"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) upload(file);
                event.target.value = "";
              }}
            />
            <Stack
              direction="row"
              sx={{ gap: 1, alignItems: "center", flexWrap: "wrap", mt: 1.25 }}
            >
              <Button
                variant="outlined"
                size="small"
                disabled={!!busy || !files}
                startIcon={<UploadFileRounded />}
                onClick={() => input.current?.click()}
              >
                导入文件
              </Button>
              <Typography variant="caption" sx={{ color: "text.secondary" }}>
                PDF、DOCX、XLSX、PPTX、TXT、MD、CSV，单份限 10 MB
              </Typography>
            </Stack>
          </Box>
          {!files && <Alert severity="warning">无法读取此项目的文件，未覆盖原记录。</Alert>}
          {files && files.length > 0 && (
            <Box>
              <Stack
                direction="row"
                sx={{ alignItems: "baseline", justifyContent: "space-between", mb: 0.75 }}
              >
                <Typography variant="subtitle2" component="h2">
                  选择文件
                </Typography>
                {ids.length > 0 && (
                  <Typography variant="caption" color="text.secondary">
                    已选 {ids.length} / {SOURCE_BATCH_LIMIT}
                  </Typography>
                )}
              </Stack>
              <SelectableDocumentList maxHeight={mobile ? "none" : "min(38vh,340px)"}>
                {files.map((file) => {
                  const checked = ids.includes(file.versionId);
                  return (
                    <SelectableDocumentRow
                      key={file.versionId}
                      checked={checked}
                      disabled={!!busy || (!checked && ids.length >= SOURCE_BATCH_LIMIT)}
                      onToggle={() =>
                        setIds((old) =>
                          old.includes(file.versionId)
                            ? old.filter((v) => v !== file.versionId)
                            : [...old, file.versionId],
                        )
                      }
                      title={file.title}
                      meta={file.status === "partial" ? "仅部分内容可读" : undefined}
                      date={`${file.acquiredAt.slice(0, 10)} 导入`}
                      onPreview={() =>
                        onPreview({
                          kind: "local",
                          preview: true,
                          fileText: file.text,
                          source: {
                            ...file,
                            url: fileOrigin(file.versionId),
                            kind: "project-file",
                            characters: file.text.length,
                          },
                        })
                      }
                      previewDisabled={!!busy}
                      actions={
                        <Tooltip title="移除文件">
                          <span>
                            <IconButton
                              size="small"
                              aria-label={"移除文件 " + file.title}
                              disabled={!!busy}
                              sx={{ "&:hover": { color: "error.main" } }}
                              onClick={() => {
                                if (
                                  !window.confirm(
                                    "移除项目文件后，已保存的摘录仍保留，但不能再定位原文。确认移除吗？",
                                  )
                                )
                                  return;
                                try {
                                  replace(files.filter((f) => f !== file));
                                  setIds((old) => old.filter((id) => id !== file.versionId));
                                } catch {
                                  setError("未移除文件，请检查存储。");
                                }
                              }}
                            >
                              <DeleteOutlineRounded fontSize="small" />
                            </IconButton>
                          </span>
                        </Tooltip>
                      }
                    />
                  );
                })}
              </SelectableDocumentList>
            </Box>
          )}
          {busy && (
            <>
              <LinearProgress />
              <Typography variant="body2" role="status">
                {busy}…
              </Typography>
            </>
          )}
          {error && <Alert severity="warning">{error}</Alert>}
          <TextField
            label="向所选文件提问或查找"
            size="small"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            slotProps={{ htmlInput: { maxLength: 300 } }}
            placeholder="输入问题或关键词"
          />
          {modelAvailable && (
            <FormControlLabel
              sx={{ m: 0, alignItems: "flex-start" }}
              control={
                <Checkbox
                  size="small"
                  sx={{ p: 0.5, mt: "-2px" }}
                  checked={allowModel}
                  disabled={!!busy}
                  onChange={(e) => toggleModel(e.target.checked)}
                />
              }
              label={
                <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>
                  将问题与所选文件（每份前 16,000 字）发给模型，记住本项目偏好
                </Typography>
              }
            />
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} color="inherit">
          {busy ? "停止并返回" : "返回"}
        </Button>
        <Button
          variant="contained"
          disabled={!ids.length || !question.trim() || question.length > 300 || !!busy}
          onClick={read}
        >
          {modelAvailable && allowModel ? "用模型解读并核对原文" : "本机查找并核对原文"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
