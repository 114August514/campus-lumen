import { Box, Button, Checkbox, Divider, Stack, Typography } from "@mui/material";
import { type BriefSource } from "../../domain/brief";
import type { CandidateSource } from "../../domain/comparison";
import type { Evidence } from "../../domain/evidence";

type Open = (source: CandidateSource, evidence?: Evidence) => void;
export function BriefSources({
  sources,
  selected,
  toggle,
  onOpen,
  local,
}: {
  local: boolean;
  sources: BriefSource[];
  selected: number[];
  toggle: (id: number) => void;
  onOpen: Open;
}) {
  return (
    <>
      <Stack sx={{ p: 2.5, py: 2 }}>
        <Typography component="h2" variant="subtitle1">
          资料来源（{sources.length}）
        </Typography>
        {!local && (
          <Typography variant="caption" sx={{ color: "text.secondary" }}>
            勾选用于追问的资料
          </Typography>
        )}
      </Stack>
      <Divider />
      <Stack divider={<Divider />}>
        {sources.map(({ number, member, name, context, quotes }) => {
          const active = !local && selected.includes(number);
          const canToggle = !local && !!context;
          return (
            <Box
              key={number}
              sx={{ px: 2.25, py: 1.75, bgcolor: active ? "primary.light" : "transparent" }}
            >
              <Stack direction="row" spacing={1} sx={{ alignItems: "flex-start" }}>
                {!local && (
                  <Checkbox
                    size="small"
                    sx={{ p: 0.25, mt: "2px" }}
                    checked={active}
                    disabled={!context}
                    onChange={() => toggle(number)}
                    slotProps={{ input: { "aria-label": "追问包含来源 " + number } }}
                  />
                )}
                <Stack spacing={0.6} sx={{ minWidth: 0, flex: 1 }}>
                  <Box
                    onClick={canToggle ? () => toggle(number) : undefined}
                    sx={canToggle ? { cursor: "pointer" } : undefined}
                  >
                    <Typography variant="body2" sx={{ fontWeight: 600, lineHeight: 1.45 }}>
                      {number}. {name}
                    </Typography>
                    <Typography
                      variant="caption"
                      sx={{ color: "text.secondary", display: "block", mt: 0.35 }}
                    >
                      {new URL(member.source.url).hostname || "本机项目文件"} ·{" "}
                      {member.source.acquiredAt.slice(0, 10)} 获取 · {quotes.length} 条引文
                    </Typography>
                  </Box>
                  {name !== member.source.title && (
                    <Box component="details">
                      <Typography
                        variant="caption"
                        component="summary"
                        sx={{ color: "text.secondary" }}
                      >
                        来源标题
                      </Typography>
                      <Typography variant="body2">{member.source.title}</Typography>
                    </Box>
                  )}
                  <Stack direction="row" useFlexGap sx={{ flexWrap: "wrap", gap: 1.5 }}>
                    <Button
                      size="small"
                      sx={{ minWidth: 0, px: 0, minHeight: 26, fontSize: "0.8125rem" }}
                      onClick={() => onOpen(member.source)}
                    >
                      查看原文
                    </Button>
                    {new URL(member.source.url).protocol === "https:" && (
                      <Button
                        component="a"
                        size="small"
                        sx={{ minWidth: 0, px: 0, minHeight: 26, fontSize: "0.8125rem" }}
                        href={member.source.url}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        访问原站
                      </Button>
                    )}
                  </Stack>
                  {quotes.length > 0 && (
                    <Box component="details">
                      <Typography
                        component="summary"
                        variant="caption"
                        sx={{ cursor: "pointer", color: "text.secondary" }}
                      >
                        查看引文
                      </Typography>
                      {quotes.map((q) => (
                        <Box key={q.id} sx={{ mt: 1 }}>
                          <Typography
                            variant="body2"
                            sx={{
                              whiteSpace: "pre-wrap",
                              fontFamily: "var(--source-type)",
                              lineHeight: 1.85,
                            }}
                          >
                            {q.evidence.quote}
                          </Typography>
                          <Button
                            size="small"
                            sx={{ minWidth: 0, px: 0, minHeight: 26 }}
                            onClick={() => onOpen(member.source, q.evidence)}
                          >
                            定位原文 {q.id}
                          </Button>
                        </Box>
                      ))}
                    </Box>
                  )}
                </Stack>
              </Stack>
            </Box>
          );
        })}
      </Stack>
    </>
  );
}
