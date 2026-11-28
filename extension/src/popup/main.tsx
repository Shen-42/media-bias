import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { startLabeler } from "../labeler";
import { App } from "./App";
import "./popup.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App labeler={startLabeler()} />
  </StrictMode>,
);
