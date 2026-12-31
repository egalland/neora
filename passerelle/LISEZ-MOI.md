# Passerelle Atlas

Cette extension facultative permet de transmettre à Atlas les données d’un onglet déjà connecté. Elle fonctionne sur Chrome ou Brave pour ordinateur avec Chromium 111 ou ultérieur.

## Installation locale

1. Décompresse l’archive dans un dossier que tu peux conserver.
2. Ouvre `chrome://extensions` dans Chrome ou `brave://extensions` dans Brave. Active le **Mode développeur**.
3. Clique sur **Charger l’extension non empaquetée** et sélectionne le dossier qui contient `manifest.json`.
4. Recharge [Atlas](https://atlas-personnel.demo.example/) si tu l’avais déjà ouvert. Ouvre le site source dans un autre onglet du même profil et connecte-toi au site.

## Importer une source

Dans Atlas, demande la lecture de BodyOS, STI3D ou Folio. Une petite fenêtre de l’extension indique la source, le contenu demandé et la destination. Vérifie les deux adresses puis clique sur **Autoriser cette lecture**. Chaque opération exige une nouvelle confirmation. Refuser, fermer la fenêtre ou attendre 25 secondes annule la demande.

| Source | Données transmises à Atlas |
| --- | --- |
| [BodyOS](https://demo-body.demo.example/) | Export personnel JSON de `/api/bodyos?export=json`. Il peut contenir des données de santé. |
| [STI3D](https://sti3d.demo.example/) | Métadonnées de la collection, des bobines, des impressions et du journal provenant de `/api/vault`. Les fichiers, photos, miniatures, réglages et données de l’imprimante sont exclus avant le transfert. |
| [Folio](https://folio-inventaire.demo.example/) | Inventaire contenu dans `/inventory.js`. L’extension extrait uniquement le JSON affecté à `window.FOLIO_DATA`, sans exécuter le fichier. |

L’extension vise uniquement ces trois origines et la page Atlas ci-dessus. Elle utilise la session existante pour une requête GET de même origine dans l’onglet source. Elle n’accède ni aux cookies ni aux mots de passe et ne conserve aucune copie des données. Elle ne modifie aucun site source. Les réponses sont remises à la page Atlas, où elles peuvent être lues par les scripts de cette page. La conservation des données après import dépend d’Atlas. N’autorise la lecture que si tu fais confiance à la page ouverte.

## Si un import échoue

- Utilise une fenêtre normale du même profil, laisse les deux onglets ouverts et vérifie que le site source est connecté. En présence de plusieurs onglets du même site, l’extension privilégie un onglet actif, puis le plus récemment consulté.
- Vérifie les droits d’accès de l’extension sur les quatre domaines, puis recharge Atlas. Relance une seule lecture à la fois.
- L’extension refuse les redirections, les formats inattendus et les réponses de plus de 24 Mio. Elle interrompt la requête réseau au bout de 15 secondes. Si une page de connexion apparaît, reconnecte-toi sur le site source avant de réessayer.
- Pour retirer la passerelle, ouvre la page des extensions de ton navigateur, choisis **Supprimer** pour Passerelle Atlas, puis recharge Atlas. Cela ne supprime pas les données déjà importées dans Atlas.

## Vérification hors ligne

Les tests utilisent des données fictives et des API de navigateur simulées. Depuis ce dossier, avec Node.js 22 ou plus récent, lance `node --test tests/offline.test.mjs`. Aucun paquet à installer. Les tests ne valident ni la connexion réelle aux sites ni le fonctionnement dans un navigateur installé.
