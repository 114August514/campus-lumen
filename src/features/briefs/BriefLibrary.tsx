import { useState } from "react";
import {
  Alert,
  Box,
  Button,
  Divider,
  IconButton,
  ListItemButton,
  Menu,
  MenuItem,
  Stack,
  Typography,
} from "@mui/material";
import MoreHorizRounded from "@mui/icons-material/MoreHorizRounded";
import DescriptionOutlined from "@mui/icons-material/DescriptionOutlined";
import { briefType, type Brief } from "../../domain/brief";
import { downloadBrief } from "../../domain/brief-file";
import type { BriefWorkspace } from "./useBrief";

export function BriefLibrary({
  w,
  onRead,
  onCompare,
}: {
  w: BriefWorkspace;
  onRead: () => void;
  onCompare: () => void;
}) {
  const [menu, setMenu] = useState<{ anchor: HTMLElement; item: Brief }>();
  const close = () => setMenu(undefined);
  const saved = w.library?.filter((b) => !(w.dirty && b.id === w.active?.id));
  return (
    <Stack spacing={2}>
      {w.error && <Alert severity="warning">{w.error}</Alert>}
      {w.active && w.dirty && (
        <Box>
          <Typography className="property-label" component="h3">
            未保存
          </Typography>
          <ListItemButton className="context-link" onClick={() => w.show(w.active!)}>
            <span className="clamp-two">{w.active.goal || briefType(w.active)}</span>
          </ListItemButton>
        </Box>
      )}
      <Box>
        <Typography className="property-label" component="h2">
          本机成果{saved?.length ? "　" + saved.length : ""}
        </Typography>
        {!saved && <Alert severity="warning">暂时无法读取成果。请检查浏览器存储。</Alert>}
        {!saved?.length && saved && (
          <Typography variant="body2" sx={{ color: "text.secondary", py: 1 }}>
            还没有保存的成果。
          </Typography>
        )}
        {saved?.map((b) => {
          const title = b.goal || b.choices[0]!.name;
          return (
            <Stack key={b.id} className="document-row" direction="row">
              <ListItemButton
                onClick={() => w.show(b)}
                className="document-title document-title-row"
                aria-label={title}
                title={title}
              >
                <DescriptionOutlined className="file-mark" fontSize="small" />
                <Box
                  sx={{
                    minWidth: 0,
                    flex: 1,
                    display: "flex",
                    flexDirection: "column",
                    gap: "3px",
                  }}
                >
                  <span className="clamp-two">{title}</span>
                  <span className="row-hint">
                    {briefType(b)}　{b.createdAt.slice(0, 10)}
                  </span>
                </Box>
              </ListItemButton>
              <IconButton
                size="small"
                onClick={(e) => setMenu({ anchor: e.currentTarget, item: b })}
                aria-haspopup="menu"
                aria-label={"成果操作 " + title}
              >
                <MoreHorizRounded />
              </IconButton>
            </Stack>
          );
        })}
      </Box>
      {menu && (
        <Menu open anchorEl={menu.anchor} onClose={close}>
          <MenuItem
            onClick={() => {
              close();
              downloadBrief(menu.item);
            }}
          >
            下载 Markdown
          </MenuItem>
          <MenuItem
            sx={{ color: "error.main" }}
            onClick={() => {
              close();
              w.remove(menu.item);
            }}
          >
            删除成果
          </MenuItem>
        </Menu>
      )}
      <Divider />
      {w.canOpportunity && (
        <Button variant="contained" onClick={() => w.create("opportunity")}>
          从机会评估生成简报
        </Button>
      )}
      {w.canSource && (
        <Button variant="outlined" onClick={() => w.create("source")}>
          从资料对比生成简报
        </Button>
      )}
      <Button variant="outlined" color="inherit" size="small" onClick={onRead}>
        问资料或生成清单
      </Button>
      {!w.canOpportunity && !w.canSource && (
        <Button variant="outlined" color="inherit" size="small" onClick={onCompare}>
          比较资料或机会
        </Button>
      )}
    </Stack>
  );
}
