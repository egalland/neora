# Néora

Ce dépôt contient le code et sept exemples fictifs. Avant déploiement, configurez le projet, les origines de confiance et votre propre catalogue dans un espace privé. La passerelle est fournie sous forme de modèle. Ses hôtes en .example doivent être remplacés par vos propres domaines avant de générer public/passerelle.zip depuis le contenu du dossier passerelle. Aucun secret ni inventaire réel n’est fourni.

Néora réunit un annuaire et un espace pour gérer des copies de données. Le compte du propriétaire est requis pour toutes les lectures et écritures. L’annuaire initial correspond à un inventaire daté. Les nouvelles adresses se saisissent avec « Ajouter un site ».

## Utilisation

- Rechercher un site avec Ctrl K. Filtrer selon la catégorie ou l’accès. Les étoiles, archives et notes sont personnelles. Archiver une fiche la masque dans Néora et conserve ses versions.
- Ouvrir « Mes données », choisir un site et sélectionner un export. Les tableaux apparaissent dans le navigateur. Les modifier, les filtrer ou les exporter ne déclenche aucune écriture dans le site source.
- Cliquer sur « Enregistrer la copie » pour la conserver sur le compte. Consulter une version précédente puis la dupliquer pour la rétablir comme version la plus récente. La suppression d’une version nécessite une confirmation et concerne uniquement cette version dans Néora.
- Le JSON complet réunit les tableaux importés. Il se recharge dans Néora. Le CSV reprend le tableau et les filtres actuels. Ces fichiers peuvent contenir des informations personnelles. Les conserver dans un emplacement privé.
- L’export de l’annuaire comprend les notes et les métadonnées des versions. Il ne contient pas les lignes des tableaux.

## Formats

| Source | Données prises en charge |
| --- | --- |
| BodyOS | Listes de l’export JSON et journal CSV |
| Folio | Inventaire, CSV des projets ou sauvegarde des ajouts et préférences |
| STI3D | Modèles, bobines, impressions et journal dans un JSON ou une archive .strate, sans pièces jointes |
| Autres sites | JSON, CSV, TSV, notes et exports atlas-1 |

Les copies sont limitées à 12 Mio de données structurées et 60 000 lignes chacune. La lecture Folio côté serveur utilise une origine fixe et une autorisation de service. La passerelle Néora 2 lit les données au démarrage puis toutes les 30 minutes pendant que Brave est ouvert. Elle nécessite les sessions du même compte sur les quatre sites. Elle essaie les onglets connectés si le navigateur bloque une requête en arrière-plan. Les commandes de la passerelle permettent de suspendre, reprendre ou lancer le cycle.

## Synchronisation

La route réservée au propriétaire contrôle l’identité fournie par l’hébergement, l’origine de la passerelle ou du portail et le format du document. La passerelle transmet uniquement les listes BodyOS, l’inventaire Folio et les métadonnées des modèles, bobines et impressions STI3D. Aucune modification ne repart vers les trois applications sources. Le format atlas-1 des anciennes copies reste lisible pour conserver la compatibilité.

À chaque contrôle réussi, Néora actualise l’heure de vérification. La comparaison de contenu ignore la date d’export et l’ordre des clés. Seuls les changements créent une nouvelle version. Une synchronisation incomplète ne supprime pas la dernière version. La limite est de 12 Mio par copie et 60 000 lignes par source. Les changements manuels restent indépendants. Les tableaux peuvent contenir des données de santé.

## Développement

Node.js 24, Vinext, React, TypeScript, Cloudflare Workers, D1 et R2. Utiliser un hébergement privé qui authentifie le propriétaire et remplace les en-têtes d’identité à l’entrée. Renseigner ATLAS_OWNER dans les secrets du serveur, et FOLIO_READ seulement avec une origine Folio de confiance. Ne jamais exposer ces valeurs au navigateur. Les préférences et index de versions sont dans D1. Les tableaux vont dans R2 avec des identifiants aléatoires sous un préfixe propre au compte.

```sh
npm ci
node --test app/formats.test.mjs
npm run build
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_faulty_satana.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0001_purple_piledriver.sql
npm run dev
```

Appliquer les migrations dans l’ordre sans rejouer celles déjà appliquées. La lecture de l’API exige une identité authentifiée et l’adresse du propriétaire configurée même en développement. La génération de nouvelles migrations passe par `npm run db:generate`.

Police DM Sans distribuée avec sa licence dans `public/DM-LICENSE.txt`. Cormorant Garamond est accompagnée de sa licence dans `public/ORBIT-LICENSE.txt`. Illustrations originales générées par rendu procédural.
