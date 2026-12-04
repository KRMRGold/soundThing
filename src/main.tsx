import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./styles.css";
import "@xyflow/react/dist/style.css";

if (import.meta.env.DEV && import.meta.env.VITE_TEST_HOOKS === "1") {
  void import("./audio/testHooks").then(({ installAudioTestHooks }) => installAudioTestHooks());
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
