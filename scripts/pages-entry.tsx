import React from "react";
import { createRoot } from "react-dom/client";
import Home from "../app/page";

const rootElement = document.getElementById("root");

if (!rootElement) {
  throw new Error("Missing game root");
}

createRoot(rootElement).render(
  <React.StrictMode>
    <Home />
  </React.StrictMode>,
);
