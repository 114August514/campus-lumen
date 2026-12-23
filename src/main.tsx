import { inTrial } from "./session";
import React from "react";
import ReactDOM from "react-dom/client";
import { CssBaseline, ThemeProvider } from "@mui/material";
import App from "./app/App";
import { theme } from "./styles/theme";
import "./styles/styles.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <App />
    </ThemeProvider>
  </React.StrictMode>,
);

if (inTrial) {
  window.addEventListener("storage", (e) => {
    if (e.key === "lumen-logout") location.replace("/");
  });
  window.addEventListener("pageshow", (e) => {
    if (e.persisted) location.reload();
  });
}
