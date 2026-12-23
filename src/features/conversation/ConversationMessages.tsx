import { type Turn as Message } from "../../domain/projects";
import { BrandMark } from "../../components/BrandMark";

import { Alert, Box, Button, CircularProgress, Paper, Stack, Typography } from "@mui/material";
import type { RequirementWorkspace } from "./useRequirementWorkspace";

export function ConversationMessages({
  messages,
  pending,
}: {
  messages: Message[];
  pending: string | undefined;
}) {
  return (
    <Stack spacing={2.2}>
      {messages
        .filter((m) => m.content || m !== messages.at(-1))
        .map((message) => (
          <Stack
            key={message.id}
            direction="row"
            spacing={1.2}
            sx={{
              justifyContent: message.role === "user" ? "flex-end" : "flex-start",
              alignItems: "flex-start",
            }}
          >
            {message.role === "assistant" && <BrandMark />}
            <Paper
              variant="outlined"
              className={
                message.role === "user"
                  ? "message-bubble user-message"
                  : "message-bubble assistant-message"
              }
            >
              {message.role === "user" &&
              (message.content.length > 90 || message.content.includes("\n")) ? (
                <Box component="details">
                  <Typography component="summary" variant="body2">
                    查看原始问题
                  </Typography>
                  <Typography sx={{ mt: 1 }}>{message.content}</Typography>
                </Box>
              ) : (
                <Typography>{message.content}</Typography>
              )}
              {message.clarification &&
                messages.at(-1) !== message &&
                message.clarification !== pending && (
                  <Typography>{message.clarification}</Typography>
                )}
            </Paper>
          </Stack>
        ))}
    </Stack>
  );
}
export function ResearchSummary({
  requirements,
  latest,
}: {
  requirements: RequirementWorkspace;
  latest: Message | undefined;
}) {
  const plan = requirements.proposal?.plan;
  return (
    <Stack spacing={1.5} className="focus-preview">
      {requirements.loading && (
        <Stack direction="row" sx={{ alignItems: "center", gap: 1 }}>
          <CircularProgress size={16} aria-label="整理需求" />
          <Button size="small" onClick={requirements.cancel}>
            停止分析
          </Button>
        </Stack>
      )}
      {requirements.proposal &&
        (plan && latest?.role === "assistant" && latest?.content === requirements.proposal.reply ? (
          <Box component="details" className="approach">
            <summary>研究思路</summary>
            <Typography variant="subtitle1" component="h1">
              {requirements.proposal.goal}
            </Typography>
            <Typography variant="body2" sx={{ color: "text.secondary" }}>
              {plan.approach}
            </Typography>
          </Box>
        ) : (
          <Box>
            <Typography variant="subtitle1" component="h1">
              {requirements.proposal.goal}
            </Typography>
            {plan && (
              <Typography variant="body2" sx={{ mt: 0.5, color: "text.secondary" }}>
                {plan.approach}
              </Typography>
            )}
          </Box>
        ))}
      {requirements.error && <Alert severity="info">{requirements.error}</Alert>}
    </Stack>
  );
}
