import React from "react";
import ReactDOM from "react-dom/client";
import { LiveApp } from "../../src/features/tabtalk/app/live-app";
import "@tabtalk/design/fonts.css";
import "../../src/styles.css";

const root = document.getElementById("root");
if (!root) throw new Error("Tabtalk root element is missing");
ReactDOM.createRoot(root).render(<React.StrictMode><LiveApp /></React.StrictMode>);
