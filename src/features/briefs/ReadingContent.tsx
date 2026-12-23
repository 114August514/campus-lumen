import { Citations, DecisionTable } from "../comparison/DecisionTable";
import { AuthorControls, DecisionContent } from "./BriefAuthor";
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Divider,
  FormControlLabel,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import {
  briefTitle,
  startsAdvice,
  isChecklistStep,
  choiceStatus,
  importanceLabels,
  nextSteps,
  readingProcessingLabel,
  referenceId,
  statusColors,
  statusLabels,
  type Brief,
  type BriefSource,
} from "../../domain/brief";
import type { BriefWorkspace } from "./useBrief";
import type { CandidateSource } from "../../domain/comparison";
import type { Evidence } from "../../domain/evidence";

type Open = (source: CandidateSource, evidence?: Evidence) => void;
function LatestAnswer({ brief, locate }: { brief: Brief; locate: (id: string) => void }) {
  const latest = brief.turns.at(-1);
  if (!latest) return null;
  const [lead, ...rest] = latest.answer.passages;
  const { unanswered } = latest.answer;
  const passage = (p: (typeof rest)[number]) => (
    <Typography component="div">
      {p.text} <Citations refs={p.references.map((id) => "E" + id)} onQuote={locate} />
    </Typography>
  );
  return (
    <>
      <Stack component="section" aria-label="最新追问" spacing={1}>
        <Typography variant="h4" component="h2">
          最新追问
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {latest.question}
        </Typography>
        {lead && passage(lead)}
        {!lead && unanswered.map((q, i) => <Typography key={i}>{q}</Typography>)}
        {lead && (rest.length > 0 || unanswered.length > 0) && (
          <Box component="details" key={brief.turns.length}>
            <Typography
              component="summary"
              variant="body2"
              color="primary.dark"
              sx={{ cursor: "pointer" }}
            >
              查看完整答复
            </Typography>
            {rest.map((p, i) => (
              <Box key={i} sx={{ mt: 1 }}>
                {passage(p)}
              </Box>
            ))}
            {unanswered.map((q, i) => (
              <Typography variant="body2" color="text.secondary" key={i} sx={{ mt: 1 }}>
                待核实　{q}
              </Typography>
            ))}
          </Box>
        )}
      </Stack>
      <Typography component="h2" variant="h4" sx={{ pt: 2, borderTop: 1, borderColor: "divider" }}>
        原始分析
      </Typography>
    </>
  );
}

export function ReadingContent({
  brief,
  sources,
  update,
  onOpen,
  wide,
  toggle,
  locate,
  search,
}: {
  wide: boolean;
  toggle: () => void;
  locate: (id: string) => void;
  search: (query: string) => void;
  brief: Brief;
  sources: BriefSource[];
  update: BriefWorkspace["update"];
  onOpen: Open;
}) {
  if (wide && brief.reading?.comparison)
    return <DecisionTable brief={brief} wide toggle={toggle} onQuote={locate} />;
  if (brief.reading) {
    const { answer, format, campus, files, processing } = brief.reading;
    const localExcerpts =
      (campus || files) && format === "digest" && processing !== "model-assisted";
    return (
      <Stack component="article" spacing={2.5}>
        <Box>
          <Typography component="h1" variant="h3" sx={{ lineHeight: 1.5, whiteSpace: "pre-wrap" }}>
            {briefTitle(brief)}
          </Typography>
          {briefTitle(brief) !== brief.goal && (
            <Box component="details" sx={{ mt: 0.5 }}>
              <Typography
                component="summary"
                variant="body2"
                color="primary.dark"
                sx={{ cursor: "pointer" }}
              >
                查看完整问题与背景
              </Typography>
              <Typography variant="body2" sx={{ whiteSpace: "pre-wrap", my: 1 }}>
                {brief.goal}
              </Typography>
            </Box>
          )}
          <Typography variant="body2" sx={{ mt: 0.75, color: "text.secondary" }}>
            {readingProcessingLabel(brief, sources.length)}
          </Typography>
        </Box>
        <Divider />
        <LatestAnswer brief={brief} locate={locate} />
        {brief.investigation && (
          <Box component="details">
            <Typography component="summary" variant="body2" sx={{ color: "text.secondary" }}>
              查看检索与补查过程
            </Typography>
            {brief.investigation.startUrl && (
              <Typography variant="body2">指定起点　{brief.investigation.startUrl}</Typography>
            )}
            {brief.investigation.queries.map((q, i) => (
              <Typography key={i} variant="body2" sx={{ mt: 1 }}>
                第 {i + 1} 轮 ·{" "}
                {i === 2 && brief.investigation?.literature ? "Crossref 题录" : "Exa"}　{q}
              </Typography>
            ))}
            {brief.investigation.gaps.map((g, i) => (
              <Typography key={i} variant="body2">
                补查原因　{g}
              </Typography>
            ))}
          </Box>
        )}
        {brief.openQuestions.map((q) => (
          <Alert key={q} severity="warning">
            {q}
          </Alert>
        ))}
        {sources.some((s) => s.member.incomplete) && (
          <Alert severity="info">
            来源{" "}
            {sources
              .filter((s) => s.member.incomplete)
              .map((s) => s.number)
              .join("、")}{" "}
            {files ? "仅部分内容可读。" : "仅读取前 16,000 个字符。"}
          </Alert>
        )}
        {!answer.passages.length && <Typography>所选资料还不足以回答这个问题。</Typography>}
        {localExcerpts &&
          sources.map(({ member, number, name, quotes }, i) => {
            const origin = campus?.documents[i];
            const excerpt = (q: (typeof quotes)[number]) => (
              <Typography
                key={q.id}
                component="blockquote"
                className="excerpt"
                style={{ whiteSpace: "normal" }}
              >
                {q.evidence.quote} <Citations refs={["E" + q.id]} onQuote={locate} />
              </Typography>
            );
            return (
              <Stack
                key={number}
                spacing={1.25}
                sx={{ pt: 2, borderTop: 1, borderColor: "divider" }}
              >
                <Typography variant="h4" component="h2">
                  {name}
                </Typography>
                <Typography variant="caption" sx={{ color: "text.secondary" }}>
                  {origin
                    ? origin.publisher +
                      "　" +
                      (origin.publishedAt ? origin.publishedAt + " 发布" : "发布日期未知")
                    : "项目文件"}
                  　{member.source.acquiredAt.slice(0, 10)} 获取
                </Typography>
                {quotes[0] && excerpt(quotes[0])}
                {quotes.length > 1 && (
                  <Box component="details">
                    <Typography
                      component="summary"
                      variant="body2"
                      color="primary.dark"
                      sx={{ cursor: "pointer" }}
                    >
                      查看其余 {quotes.length - 1} 段摘录
                    </Typography>
                    {quotes.slice(1).map(excerpt)}
                  </Box>
                )}
                <Stack direction="row" spacing={1}>
                  <Button size="small" onClick={() => onOpen(member.source)}>
                    查看原文
                  </Button>
                  {!files && (
                    <Button
                      size="small"
                      component="a"
                      href={member.source.url}
                      target="_blank"
                      rel="noreferrer"
                    >
                      访问原站
                    </Button>
                  )}
                </Stack>
              </Stack>
            );
          })}
        {!localExcerpts &&
          answer.passages.map((p, i) => (
            <Stack direction="row" key={i} spacing={1} sx={{ alignItems: "flex-start" }}>
              {isChecklistStep(format, p.kind) && (
                <Checkbox
                  checked={brief.completed.includes(i)}
                  sx={{ p: 0.25 }}
                  slotProps={{ input: { "aria-label": "完成步骤 " + (i + 1) } }}
                  onChange={() =>
                    update({
                      completed: brief.completed.includes(i)
                        ? brief.completed.filter((x) => x !== i)
                        : [...brief.completed, i],
                    })
                  }
                />
              )}
              {format === "digest" && !brief.investigation && (
                <Typography color="primary.main" sx={{ minWidth: 20, fontWeight: 600 }}>
                  {i + 1}.
                </Typography>
              )}
              <Typography
                component="div"
                sx={{ whiteSpace: "pre-wrap", lineHeight: 1.85, fontSize: "1rem", minWidth: 0 }}
              >
                {startsAdvice(answer.passages, i) && (
                  <Typography component="span" color="primary" sx={{ fontWeight: 600 }}>
                    下一步{"\u3000"}
                  </Typography>
                )}
                {p.kind === "conclusion" ? <strong>{p.text}</strong> : p.text}{" "}
                <Citations refs={p.references.map((id) => "E" + id)} onQuote={locate} />
              </Typography>
            </Stack>
          ))}
        {brief.reading.comparison && (
          <DecisionTable brief={brief} wide={false} toggle={toggle} onQuote={locate} />
        )}
        {answer.unanswered.length > 0 && (
          <Stack spacing={1.25} sx={{ pt: 2, borderTop: 1, borderColor: "divider" }}>
            <Typography variant="h4" component="h2">
              还需核实
            </Typography>
            {answer.unanswered.map((q, i) => (
              <Box key={i} sx={{ pt: i ? 1 : 0, borderTop: i ? 1 : 0, borderColor: "divider" }}>
                <Typography variant="body2">{q}</Typography>
                {!campus && !files && (
                  <Button size="small" sx={{ mt: 0.5, ml: -0.75 }} onClick={() => search(q)}>
                    继续查找
                  </Button>
                )}
              </Box>
            ))}
          </Stack>
        )}
        <Box sx={{ pt: 2, borderTop: 1, borderColor: "divider" }}>
          <TextField
            variant="outlined"
            size="small"
            fullWidth
            label="我的笔记"
            multiline
            minRows={2}
            value={brief.note}
            onChange={(e) => update({ note: e.target.value })}
            slotProps={{ htmlInput: { maxLength: 4000 } }}
            helperText={brief.note ? "仅保存在本机，下载时包含笔记。" : undefined}
          />
        </Box>
      </Stack>
    );
  }
  if (wide) return <DecisionTable brief={brief} wide toggle={toggle} onQuote={locate} />;
  const steps = nextSteps(brief);
  const partial = sources.some((s) => s.member.incomplete);
  const differences = brief.requirements.filter(
    (_, i) => new Set(brief.choices.map((c) => choiceStatus(c, i))).size > 1,
  );
  const subtitle =
    brief.choices.length === 1
      ? ""
      : differences.length
        ? differences.map((r) => "「" + r.description + "」").join("、") + "的匹配结果不同。"
        : "各项判断一致。";
  return (
    <Stack component="article" spacing={2.25}>
      <Box>
        {!brief.synthesis && (
          <Typography component="h1" variant="h3" sx={{ lineHeight: 1.45 }}>
            {brief.goal.trim().split("\n")[0] ||
              (brief.mode === "source" ? "资料比较" : "我的机会选择")}
          </Typography>
        )}
        {(brief.synthesis || brief.goal.includes("\n")) && (
          <Box component="details" sx={{ mt: 0.5 }}>
            <Typography
              component="summary"
              variant="body2"
              color="primary.dark"
              sx={{ cursor: "pointer" }}
            >
              查看比较背景
            </Typography>
            <Typography variant="body2" sx={{ whiteSpace: "pre-wrap", my: 1 }}>
              {brief.goal}
            </Typography>
          </Box>
        )}
        <Typography variant="body2" sx={{ color: "text.secondary", mt: 0.75 }}>
          {brief.createdAt.slice(0, 10)}　{brief.choices.length} 个候选{"\u3000"}
          {brief.mode === "source" ? "资料比较" : "机会比较"}
        </Typography>
      </Box>
      <LatestAnswer brief={brief} locate={locate} />
      {partial && <Alert severity="info">部分资料未读完或评估未完成。</Alert>}
      {!brief.synthesis && <AuthorControls brief={brief} update={update} />}
      <DecisionContent
        brief={brief}
        onQuote={locate}
        wide={wide}
        toggle={toggle}
        update={update}
        search={search}
      />
      <Divider />
      <Box component="details" open={!brief.synthesis}>
        <Typography component="summary" variant="h4">
          逐项评估依据
        </Typography>
        <Stack spacing={1.75} sx={{ mt: 1.5 }}>
          {!brief.synthesis && subtitle && <Typography variant="body1">{subtitle}</Typography>}
          {brief.requirements.map((r, i) => (
            <Box key={r.id} sx={{ pt: i ? 2 : 0, borderTop: i ? 1 : 0, borderColor: "divider" }}>
              <Typography variant="caption" color="text.secondary">
                {importanceLabels[r.importance]}
              </Typography>
              <Typography component="h2" variant="subtitle1">
                {r.description}
              </Typography>
              {brief.choices.map((choice, j) => {
                const status = choiceStatus(choice, i);
                return (
                  <Stack key={j} spacing={0.5} sx={{ mt: 1.5 }}>
                    <Stack
                      direction="row"
                      spacing={1}
                      sx={{ alignItems: "baseline", flexWrap: "wrap" }}
                    >
                      <Typography
                        variant="body2"
                        sx={{ color: statusColors[status], fontWeight: 600 }}
                      >
                        {statusLabels[status]}
                      </Typography>
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>
                        {choice.name}
                      </Typography>
                    </Stack>
                    {choice.members.map((m) => {
                      const source = sources.find((s) => s.member === m)!;
                      const f = m.findings[i];
                      return (
                        <Box
                          key={source.number}
                          sx={{ pl: 1.5, borderLeft: "2px solid", borderColor: "divider" }}
                        >
                          <Typography variant="body2">
                            {choice.members.length > 1 &&
                              "来源 " +
                                source.number +
                                " · " +
                                statusLabels[f?.status ?? "unknown"] +
                                "　"}
                            {f?.reason ?? "这份来源的评估尚未完成。"}
                          </Typography>
                          {f?.evidence.map((e) => (
                            <Button
                              size="small"
                              key={e.start + "-" + e.end}
                              onClick={() => onOpen(m.source, e)}
                            >
                              原文 {referenceId(source, e) ?? ""}
                            </Button>
                          ))}
                        </Box>
                      );
                    })}
                  </Stack>
                );
              })}
            </Box>
          ))}
        </Stack>
      </Box>
      <Divider />
      {!brief.synthesis && (
        <Box>
          <Typography component="h2" variant="subtitle1">
            核查清单
          </Typography>
          {steps.map((text, i) => (
            <Box key={i}>
              <FormControlLabel
                control={
                  <Checkbox
                    checked={brief.completed.includes(i)}
                    size="small"
                    onChange={() =>
                      update({
                        completed: brief.completed.includes(i)
                          ? brief.completed.filter((x) => x !== i)
                          : [...brief.completed, i],
                      })
                    }
                  />
                }
                label={<Typography variant="body2">{text}</Typography>}
              />
            </Box>
          ))}
        </Box>
      )}
      <TextField
        label="我的决定与下一步"
        multiline
        minRows={2}
        value={brief.note}
        onChange={(e) => update({ note: e.target.value })}
        slotProps={{ htmlInput: { maxLength: 4000 } }}
        helperText="笔记仅存本机，下载时一并导出。"
      />
    </Stack>
  );
}
