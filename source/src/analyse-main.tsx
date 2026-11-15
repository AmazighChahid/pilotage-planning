// Point d'entrée d'Analyse planning : jetons d'habillage (les mêmes que Master plan), puis l'application.
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./theme.css";
import { App } from "./analyse/App";

const racine = document.getElementById("root");
if (!racine) throw new Error("analyse.html : élément #root introuvable");
createRoot(racine).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
