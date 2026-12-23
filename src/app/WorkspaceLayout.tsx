import { TrialControls } from "../features/account/TrialControls";
import { inTrial } from "../session";
import { BrandMark } from "../components/BrandMark";
import { Sidebar } from "./Sidebar";
import ViewSidebarOutlined from "@mui/icons-material/ViewSidebarOutlined";
import { useEffect, useRef, useState } from "react";
import { Box, Button, Drawer, IconButton, Typography, useMediaQuery } from "@mui/material";
import { useTheme } from "@mui/material/styles";
import MenuRounded from "@mui/icons-material/MenuRounded";
import type { ComponentProps, ReactNode } from "react";

// Keep desktop visibility independent of the temporary mobile drawers.
export function useWorkspaceLayout() {
  const muiTheme = useTheme();
  const isMobile = useMediaQuery(muiTheme.breakpoints.down("lg"));
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  useEffect(() => {
    if (isMobile) setMobileNavOpen(false);
  }, [isMobile]);
  const trigger = useRef<HTMLButtonElement>(null);
  const [sourcesVisible, setSourcesVisible] = useState(false);
  const [navVisible, setNavVisible] = useState(true);
  const closePanel = () => {
    setSourcesVisible(false);
    requestAnimationFrame(() => trigger.current?.focus());
  };
  const showNav = !isMobile && navVisible;
  const showPanel = !isMobile && sourcesVisible;

  return {
    isMobile,
    showNav,
    showPanel,
    navVisible,
    setNavVisible,
    mobileNavOpen,
    setMobileNavOpen,
    trigger,
    sourcesVisible,
    setSourcesVisible,
    closePanel,
  };
}
export function WorkspaceLayout({
  layout,
  sidebar,
  workspace,
  children,
  showDrawer,
  openWorkspace,
  composer,
}: {
  layout: ReturnType<typeof useWorkspaceLayout>;
  sidebar: Omit<ComponentProps<typeof Sidebar>, "onCollapse">;
  workspace: ReactNode;
  children: ReactNode;
  showDrawer: boolean;
  openWorkspace: () => void;
  composer: string;
}) {
  const {
    isMobile,
    showNav,
    showPanel,
    navVisible,
    setNavVisible,
    mobileNavOpen,
    setMobileNavOpen,
    trigger,
    sourcesVisible,
    closePanel,
  } = layout;
  return (
    <>
      {" "}
      <Drawer
        variant={isMobile ? "temporary" : "persistent"}
        open={isMobile ? mobileNavOpen : navVisible}
        onClose={() => setMobileNavOpen(false)}
        className="left-drawer"
        sx={{
          width: showNav ? 256 : 0,
          flexShrink: 0,
          "& .MuiDrawer-paper": { width: isMobile ? 288 : 256 },
        }}
      >
        <Sidebar
          {...sidebar}
          onCollapse={() => (isMobile ? setMobileNavOpen(false) : setNavVisible(false))}
        />
      </Drawer>
      <Box component="main" className={showPanel ? "main-shell with-context" : "main-shell"}>
        <Box component="header" className="topbar">
          {!showNav && (
            <>
              <IconButton
                aria-label="打开导航"
                onClick={() => (isMobile ? setMobileNavOpen(true) : setNavVisible(true))}
              >
                <MenuRounded fontSize="small" />
              </IconButton>
              <BrandMark size={20} />
              <Typography
                component="span"
                sx={{
                  fontWeight: 600,
                  fontSize: 15,
                  display: inTrial ? { xs: "none", sm: "inline" } : "inline",
                }}
              >
                Campus Lumen
              </Typography>
            </>
          )}
          <Box sx={{ flex: 1 }} />
          {inTrial && <TrialControls query={composer} />}
          {!showPanel && (
            <Button
              color="inherit"
              ref={trigger}
              aria-label="打开工作区"
              aria-expanded={sourcesVisible}
              size="small"
              onClick={openWorkspace}
              startIcon={<ViewSidebarOutlined />}
            >
              工作区
            </Button>
          )}
        </Box>
        <Box className={showPanel ? "workspace-content" : "workspace-content no-sources"}>
          <Box className="center-column">{children} </Box>

          {showPanel && (
            <Box component="aside" aria-label="工作区" className="right-column">
              {workspace}
            </Box>
          )}
        </Box>
      </Box>
      {isMobile && (
        <Drawer
          anchor="right"
          open={showDrawer}
          onClose={closePanel}
          slotProps={{
            paper: {
              "aria-label": "工作区",
              sx: {
                width: { xs: "100%", sm: "min(392px,100%)" },
                maxWidth: "100%",
                overflowX: "hidden",
              },
            },
          }}
        >
          {workspace}
        </Drawer>
      )}
    </>
  );
}
