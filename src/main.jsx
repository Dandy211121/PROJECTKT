import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import "./styles/kaora-theme.css";
import "./styles/detection.css";
import "./styles/kaora-reference.css";
import "./styles/calibration.css";
import "./styles/project-layout.css";

createRoot(document.getElementById("root")).render(<App />);
