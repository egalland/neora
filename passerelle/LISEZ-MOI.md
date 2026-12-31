# Passerelle Néora 2 pour Brave

L’installation active la synchronisation automatique des trois sources vers [Néora](https://neora.demo.example/). La première lecture démarre dès l’installation. Une nouvelle synchronisation a lieu au démarrage du navigateur puis toutes les 30 minutes pendant qu’il reste ouvert. BodyOS peut transmettre des **données de santé**. Utilise uniquement ton profil personnel.

## Installation

1. Décompresse l’archive dans un dossier que tu peux conserver. Si tu as déjà installé la version 1, désactive-la pour éviter les doubles demandes.
2. Dans ton profil Brave habituel, ouvre [Néora](https://neora.demo.example/), [BodyOS](https://demo-body.demo.example/), [STI3D](https://sti3d.demo.example/) et [Folio](https://folio-inventaire.demo.example/). Vérifie que chaque site te reconnaît.
3. Va sur `brave://extensions`, active le **Mode développeur**, choisis **Charger l’extension non empaquetée** et sélectionne le dossier contenant `manifest.json`. Sous Chrome, utilise `chrome://extensions`. Il faut une version pour ordinateur basée sur Chromium 120 ou plus récent.
4. Vérifie que l’identifiant affiché est `mfplalllalianakpnkdcalfaiidniilc`. Recharge la page Néora pour activer les commandes intégrées.
5. Ouvre le menu des extensions, sélectionne **Passerelle Néora** et épingle-la pour retrouver rapidement ses commandes. Vérifie le résultat de chaque source dans le panneau.

## Au quotidien

- **Synchroniser maintenant** demande une lecture des trois sources. Plusieurs demandes simultanées partagent le même cycle.
- **Pause** suspend les lectures automatiques et le bouton de synchronisation. Cette préférence reste en vigueur après redémarrage. Une requête déjà transmise peut finir. **Reprendre** lance un nouveau cycle immédiatement.
- Le panneau affiche les derniers états, les dates et les nombres d’éléments. **Ouvrir** permet de se reconnecter manuellement à la source correspondante.
- L’import ponctuel depuis Néora reste possible en ouvrant l’onglet source. Chaque demande ponctuelle affiche une fenêtre de confirmation distincte. La fermer ou attendre 25 secondes annule cette demande.

Les onglets peuvent rester fermés tant que Brave permet les requêtes avec les sessions existantes. Si une session est expirée, si une redirection est requise ou si Brave bloque la session en arrière-plan, ouvre manuellement le site concerné et Néora, connecte-toi puis relance **Synchroniser maintenant**. L’extension essaie alors de passer par les onglets déjà ouverts. Elle ne modifie aucun réglage de confidentialité et n’ouvre aucun site automatiquement.

Le navigateur doit être ouvert dans le bon profil, hors navigation privée. La mise en veille, la fermeture du navigateur ou une coupure réseau peuvent retarder une mise à jour. Un export source de plus de 24 Mio est refusé. Un échec sur un site n’empêche pas les autres sources de se synchroniser.

## Ce qui circule

| Site | Lecture | Contenu envoyé à Néora |
| --- | --- | --- |
| BodyOS | `/api/bodyos?export=json` | L’export personnel JSON, susceptible d’inclure des informations de santé. |
| STI3D | `/api/vault` | Les métadonnées des modèles, bobines, impressions et entrées du journal. Les fichiers, photos, miniatures, réglages et données de l’imprimante sont exclus avant transmission. |
| Folio | `/inventory.js` | Le JSON de l’inventaire extrait de `window.FOLIO_DATA`. Le script source n’est jamais exécuté. |

Les lectures utilisent les sessions de navigation normales. L’extension ne lit ni les cookies ni les mots de passe et ne demande aucune clé de connexion. Elle transmet le contenu filtré uniquement à Néora par `POST /api/atlas/sync`. Les données importées sont gérées par Néora. L’extension conserve localement l’état de pause et les résultats de synchronisation, sans copie des exports.

Pour désactiver ou supprimer la passerelle, utilise `brave://extensions` puis recharge Néora. La suppression de l’extension n’efface pas les imports déjà reçus par Néora.

## Tests hors ligne

Depuis le dossier de l’extension, lance `node --test tests/auto.test.mjs tests/offline.test.mjs` avec Node.js 22 ou plus récent. Les tests simulent les API du navigateur et les réponses des sites sans installer de paquet. Ils ne valident pas les sessions réelles de ton profil.
