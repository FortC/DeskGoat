import React from "react";
import ReactDOM from "react-dom/client";
import "./index.css";
import { getWindowLabel } from "./lib/tauri";
import { DesktopApp } from "./components/desktop/DesktopApp";
import { DockApp } from "./components/dock/DockApp";
import { SpotlightApp } from "./components/search/SpotlightApp";

const label = getWindowLabel();

function RootRouter() {
  if (label === "dock") return <DockApp />;
  if (label === "search") return <SpotlightApp />;
  return <DesktopApp />;
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <RootRouter />
  </React.StrictMode>
);
