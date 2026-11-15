// Application : le système d'interface, la session, puis les écrans (accueil, assistant, éditeur) ; #galerie montre la galerie du système d'interface.
import { useEffect, useState } from "react";
import { Ecrans } from "./ecrans/Ecrans";
import { FournisseurSession } from "./etat";
import { FournisseurInterface, Galerie } from "./ui";

export function App() {
  const [galerie, setGalerie] = useState(location.hash === "#galerie");
  useEffect(() => {
    const suivre = () => setGalerie(location.hash === "#galerie");
    window.addEventListener("hashchange", suivre);
    return () => window.removeEventListener("hashchange", suivre);
  }, []);
  return (
    <FournisseurInterface>
      {galerie ? <Galerie /> : (
        <FournisseurSession>
          <Ecrans />
        </FournisseurSession>
      )}
    </FournisseurInterface>
  );
}
