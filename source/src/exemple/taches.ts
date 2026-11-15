// Planning d'exemple embarqué : les tâches du jeu d'essai (Test.mpp lu par MPXJ). Fichier généré par essais/generer-exemple.mjs, ne pas le modifier à la main.
import type { TypeLien } from "../types";

/** N° unique, nom, niveau, parent, récapitulative, jalon, début, fin, avancement, finie, prédécesseurs. */
export type TacheExemple = [number, string, number, number | null, 0 | 1, 0 | 1, string, string, number, 0 | 1, [number, TypeLien][]];
export const TITRE_EXEMPLE = "Planning test — projet type";
export const DATE_ETAT_EXEMPLE = "2026-11-19T17:00";
export const TACHES_EXEMPLE: TacheExemple[] = [
  [1,"Avant-projet sommaire (APS)",1,null,1,0,"2026-01-05T08:00","2026-02-20T18:00",100,1,[]],
  [2,"Lancement du projet",2,1,0,1,"2026-01-05T08:00","2026-01-05T08:00",100,1,[]],
  [3,"Recueil des besoins et programme",2,1,0,0,"2026-01-05T09:00","2026-01-16T18:00",100,1,[[2,"FD"]]],
  [4,"Études APS",2,1,0,0,"2026-01-19T09:00","2026-02-13T18:00",100,1,[[3,"FD"]]],
  [5,"Estimation APS",2,1,0,0,"2026-02-16T09:00","2026-02-20T18:00",100,1,[[4,"FD"]]],
  [6,"Validation APS",2,1,0,1,"2026-02-20T18:00","2026-02-20T18:00",100,1,[[5,"FD"]]],
  [7,"Avant-projet détaillé (APD)",1,null,1,0,"2026-02-23T09:00","2026-04-24T18:00",100,1,[]],
  [8,"Études APD",2,7,0,0,"2026-02-23T09:00","2026-04-03T18:00",100,1,[[6,"FD"]]],
  [9,"Estimation APD",2,7,0,0,"2026-04-06T09:00","2026-04-10T18:00",100,1,[[8,"FD"]]],
  [10,"Dossier d'autorisations",2,7,0,0,"2026-04-06T09:00","2026-04-24T18:00",100,1,[[8,"FD"]]],
  [11,"Validation APD",2,7,0,1,"2026-04-24T18:00","2026-04-24T18:00",100,1,[[9,"FD"],[10,"FD"]]],
  [12,"Dossier de consultation (DCE)",1,null,1,0,"2026-04-27T09:00","2026-07-17T18:00",100,1,[]],
  [13,"Rédaction du DCE (CCTP, DPGF)",2,12,0,0,"2026-04-27T09:00","2026-05-22T18:00",100,1,[[11,"FD"]]],
  [14,"Consultation des entreprises",2,12,0,0,"2026-05-25T09:00","2026-06-26T18:00",100,1,[[13,"FD"]]],
  [15,"Analyse des offres",2,12,0,0,"2026-06-29T09:00","2026-07-17T18:00",100,1,[[14,"FD"]]],
  [16,"Passation des marchés",2,12,0,1,"2026-07-17T18:00","2026-07-17T18:00",100,1,[[15,"FD"]]],
  [17,"Études d'exécution",1,null,1,0,"2026-07-20T09:00","2026-10-14T18:00",100,1,[]],
  [18,"Plans d'exécution",2,17,0,0,"2026-07-20T09:00","2026-09-09T18:00",100,1,[[16,"FD"]]],
  [19,"Synthèse",2,17,0,0,"2026-09-10T09:00","2026-09-30T18:00",100,1,[[18,"FD"]]],
  [20,"Visa des plans EXE",2,17,0,0,"2026-10-01T09:00","2026-10-14T18:00",100,1,[[19,"FD"]]],
  [21,"Bon pour exécution",2,17,0,1,"2026-10-14T18:00","2026-10-14T18:00",100,1,[[20,"FD"]]],
  [22,"Approvisionnement",1,null,1,0,"2026-07-20T09:00","2026-11-06T18:00",100,1,[]],
  [23,"Commande des équipements longs délais",2,22,0,0,"2026-07-20T09:00","2026-07-24T18:00",100,1,[[16,"FD"]]],
  [24,"Fabrication des équipements",2,22,0,0,"2026-07-27T09:00","2026-10-30T18:00",100,1,[[23,"FD"]]],
  [25,"Livraison sur site",2,22,0,0,"2026-11-02T09:00","2026-11-06T18:00",100,1,[[24,"FD"]]],
  [26,"Équipements livrés",2,22,0,1,"2026-11-06T18:00","2026-11-06T18:00",100,1,[[25,"FD"]]],
  [27,"Réalisation",1,null,1,0,"2026-10-15T09:00","2027-03-31T18:00",21,0,[]],
  [28,"Installation de chantier",2,27,0,0,"2026-10-15T09:00","2026-10-28T18:00",100,1,[[21,"FD"]]],
  [29,"Génie civil",2,27,0,0,"2026-10-29T09:00","2027-01-06T18:00",31,0,[[28,"FD"]]],
  [30,"Montage des équipements",2,27,0,0,"2027-01-07T09:00","2027-03-03T18:00",0,0,[[29,"FD"],[26,"FD"]]],
  [31,"Raccordements",2,27,0,0,"2027-03-04T09:00","2027-03-31T18:00",0,0,[[30,"FD"]]],
  [32,"Essais et mise en service",1,null,1,0,"2027-04-01T09:00","2027-05-05T18:00",0,0,[]],
  [33,"Essais",2,32,0,0,"2027-04-01T09:00","2027-04-21T18:00",0,0,[[31,"FD"]]],
  [34,"Mise en service",2,32,0,0,"2027-04-22T09:00","2027-05-05T18:00",0,0,[[33,"FD"]]],
  [35,"Réception",1,null,1,0,"2027-05-06T09:00","2027-06-09T18:00",0,0,[]],
  [36,"Opérations préalables à la réception",2,35,0,0,"2027-05-06T09:00","2027-05-12T18:00",0,0,[[34,"FD"]]],
  [37,"Réception des ouvrages",2,35,0,1,"2027-05-12T18:00","2027-05-12T18:00",0,0,[[36,"FD"]]],
  [38,"Levée des réserves",2,35,0,0,"2027-05-13T09:00","2027-06-09T18:00",0,0,[[37,"FD"]]],
  [39,"Fin de projet",2,35,0,1,"2027-06-09T18:00","2027-06-09T18:00",0,0,[[38,"FD"]]],
];
