import React from "react";
import ReactDOM from "react-dom/client";

import "./index.css";
import App from "./App";

function ensureRootElement(): HTMLElement {
  const el = document.getElementById("root");
  if (!el) {
    // Vite 默认模板是 #root；如果 HTML 被改动，这里给出明确报错
    throw new Error(
      'Root element "#root" not found. Ensure your index.html contains: <div id="root"></div>'
    );
  }
  return el;
}

ReactDOM.createRoot(ensureRootElement()).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
