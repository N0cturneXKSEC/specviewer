import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { applyAccent, currentAccent } from "./lib/theme";

applyAccent(currentAccent());

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
