import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { Projector } from "./Projector";
import "./styles.css";

const isProjector = window.location.hash.startsWith("#/projector");

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>{isProjector ? <Projector /> : <App />}</React.StrictMode>,
);
