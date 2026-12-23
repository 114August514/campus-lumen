import { type ReactNode } from "react";
import { Box, Button, ListItemButton, Stack, Typography } from "@mui/material";
import AccountBalanceOutlined from "@mui/icons-material/AccountBalanceOutlined";
import DescriptionOutlined from "@mui/icons-material/DescriptionOutlined";
import LibraryBooksOutlined from "@mui/icons-material/LibraryBooksOutlined";
import LanguageOutlined from "@mui/icons-material/LanguageOutlined";
import NorthEastRounded from "@mui/icons-material/NorthEastRounded";
import { briefTitle } from "../../domain/brief";
import type { BriefWorkspace } from "../briefs/useBrief";
import { BrandMark } from "../../components/BrandMark";

const examples = [
  {
    tag: "校内问答",
    icon: <AccountBalanceOutlined />,
    title: "中科大图书馆的书能借多久？",
    prompt: "中科大图书馆学生一次能借几本书、借多久？什么时候能续借？",
  },
  {
    tag: "资料整理",
    icon: <LibraryBooksOutlined />,
    title: "怎么用 Zotero 和同学一起读论文？",
    prompt:
      "我们小组想用 Zotero 一起读论文。请整理小组类型、谁能编辑附件，以及存储额度记在谁名下。",
  },
  {
    tag: "机会探索",
    icon: <LanguageOutlined />,
    title: "寻找适合本科生的暑期科研机会",
    prompt: "帮我寻找适合本科生的暑期科研机会，先从官方实验室和学院来源开始。",
  },
];

export function ResearchHome({
  brief,
  onExample,
  children,
  feed,
}: {
  feed?: ReactNode;
  brief: BriefWorkspace;
  onExample: (text: string) => void;
  children: ReactNode;
}) {
  return (
    <Box className="home">
      <Stack className="home-heading" sx={{ alignItems: "center" }}>
        <BrandMark size={52} />
        <Typography variant="h1">你想了解什么？</Typography>
      </Stack>
      {children}
      {brief.active && (
        <Box sx={{ mt: 2 }}>
          <Button
            size="small"
            color="primary"
            startIcon={<DescriptionOutlined fontSize="small" />}
            sx={{ px: 1, ml: -1, textAlign: "left" }}
            onClick={() => brief.show(brief.active!)}
          >
            {brief.dirty ? "继续编辑" : "继续阅读"} · {briefTitle(brief.active).slice(0, 36)}
          </Button>
        </Box>
      )}
      {feed ?? (
        <Box component="section" aria-label="示例问题" className="examples-section">
          <Box className="examples-grid">
            {examples.map((example) => (
              <ListItemButton
                key={example.title}
                className="example-card"
                onClick={() => onExample(example.prompt)}
              >
                <Box className="example-meta">
                  <span className="example-icon" aria-hidden="true">
                    {example.icon}
                  </span>
                  <span>{example.tag}</span>
                  <NorthEastRounded className="example-arrow" />
                </Box>
                <Typography variant="body2" className="example-title">
                  {example.title}
                </Typography>
              </ListItemButton>
            ))}
          </Box>
        </Box>
      )}
    </Box>
  );
}
