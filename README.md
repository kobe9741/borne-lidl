# Borne Lidl Roubaix

Disponibilité des 4 points de charge du Lidl, 113 rue Horace Vernet.

## Installation (depuis un PC)

1. Sur github.com, créer un dépôt **public**, par exemple `borne-lidl`.
2. *Add file > Upload files* : glisser tout le contenu de ce dossier, y compris `.github`, puis *Commit*.
3. *Settings > Actions > General > Workflow permissions* : cocher *Read and write permissions*.
4. *Actions > Collecte > Run workflow*. Le journal doit afficher « Flux à jour au ... ».
5. *Settings > Pages* : *Deploy from a branch*, `main`, `/ (root)`.
6. Sur l'iPhone, ouvrir `https://VOTRE-NOM.github.io/borne-lidl/` dans Safari, puis *Partager > Sur l'écran d'accueil*.

## Méthode

- `collect.py` relève l'état toutes les 10 minutes environ. GitHub peut retarder ou sauter des passages.
- L'horodatage du flux est interprété comme l'heure du dernier changement d'état.
- L'indicateur vaut 1 si au moins une des deux bornes du type est libre. Hors service = non libre.
- `model.js` lisse sur plus ou moins 45 min, avec un poids de 1 pour le même jour de semaine, 0,2 pour les autres jours ouvrés, et une demi-vie de 60 jours.
- Intervalle de Wilson à 95 % sur l'effectif efficace en jours. Aucun chiffre sous 3 jours identiques observés.
- Les jours fériés et les vacances ne sont pas modélisés.

Source : Base nationale IRVE dynamique, transport.data.gouv.fr.
