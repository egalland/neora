# Néora

Ce dépôt contient le code et sept exemples fictifs. Avant déploiement, configurez le projet, les origines de confiance et votre propre catalogue dans un espace privé. La passerelle est fournie sous forme de modèle. Ses hôtes en .example doivent être remplacés par vos propres domaines avant de générer public/passerelle.zip depuis le contenu du dossier passerelle. Aucun secret ni inventaire réel n’est fourni.

Néora réunit un annuaire et un espace pour gérer des copies de données. Le compte du propriétaire est requis pour toutes les lectures et écritures. L’annuaire initial correspond à un inventaire daté. Les nouvelles adresses se saisissent avec « Ajouter un site ».

## Utilisation

- Rechercher un site avec Ctrl K. Filtrer selon la catégorie ou l’accès. Les étoiles, archives et notes sont personnelles. Archiver une fiche la masque dans Néora et conserve ses versions.
- Ouvrir « Mes données », puis « Copies », choisir un site et sélectionner un export. Les tableaux apparaissent dans le navigateur. Les modifier, les filtrer ou les exporter ne déclenche aucune écriture dans le site source.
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

## Néora V2 · Mes données

Cinq vues sont disponibles dans le même espace privé. Les liens directs utilisent un fragment générique. Aucun filtre, identifiant de copie ou contenu de tableau ne figure dans ce fragment.

- **Indicateurs** (`#indicateurs`) s’ouvre par défaut depuis « Mes données ». Les trois cartes affichent le dernier contrôle réussi ou la date de la copie choisie. Sélectionner 7, 30 ou 90 jours, ou toute la période disponible. « Voir le détail » donne les mesures complémentaires, la méthode et les chiffres du graphique. « Copies analysées » permet de revenir à une autre version.
- **Copies** (`#copies`) conserve l’import, l’édition, le téléchargement et la passerelle. Un aperçu en cours reste disponible pendant la consultation des autres vues. Il faut l’enregistrer pour le comparer.
- **Comparer** (`#comparer`) aligne BodyOS, Folio et STI3D sur le même calendrier. Le curseur répond au clavier, au toucher et à la souris. Un tableau donne toutes les valeurs. Chaque série possède sa propre échelle. Sous « Choisir les séries », sélectionner la copie, le tableau et le champ de date. Par défaut, la version de la dernière synchronisation est prioritaire. À défaut, la copie enregistrée la plus récente est proposée.
- **Historique** (`#historique`) filtre les copies par source et par date d’enregistrement. Comparer les deux dernières versions ou choisir une paire plus ancienne. Filtrer les ajouts, modifications et retraits par tableau, par champ ou par valeur. Ouvrir une ligne pour examiner son état avant et après. Les clés explicites uniques et de même type servent au rapprochement. En cas d’ambiguïté, seules les occurrences exactement identiques se compensent. Les autres apparaissent comme retraits et ajouts. Un simple changement d’ordre des lignes ou des clés ne crée pas de différence.
- **Anomalies** (`#anomalies`) distingue les échecs de lecture, la première synchronisation manquante, une dernière vérification vieille d’au moins une heure, les dates absentes ou invalides, les répétitions de contenu ou de clés et les variations du nombre de lignes. La fraîcheur se base sur la dernière vérification réussie de la passerelle. Les autres contrôles portent sur les versions sélectionnées, y compris les anciennes. Chaque signal explique sa règle. Aucune correction automatique.

### Calcul des indicateurs

Les périodes se terminent aujourd’hui, heure de Paris. Les valeurs d’inventaire couvrent toujours la version complète. Les indicateurs ignorent les dates invalides ou futures pour les mesures périodiques. Les jours sans valeur restent vides et les zéros explicites sont conservés. Une mesure absente est représentée par un tiret. Les nombres sous les libellés indiquent la couverture des mesures.

- BodyOS utilise le journal par jour et complète chaque champ manquant avec la montre. Le sommeil et les pas sont moyennés sur leurs seuls jours renseignés. Les séances de montre et de musculation ne sont jamais additionnées entre elles.
- Le détail de la montre affiche les données disponibles uniquement. Distance et calories actives sont cumulées. Sommeil par phase, pouls quotidien, pouls au repos, saturation en oxygène et fréquence respiratoire sont moyennés sur les jours renseignés. Les extrêmes de pouls sont ceux de la période. Le cardio en séance est présenté séparément. La disponibilité des mesures dépend du compagnon Android, des autorisations et des données partagées par Mi Fitness. Aucun avis médical n’est produit.
- Folio compte les projets dont le dernier échange tombe dans la période, une fois par clé de projet. Le code, les séances et le temps IA restent des cumuls par projet. Des séances peuvent se chevaucher. L’inventaire synchronisé exclut les ajouts locaux du navigateur, les mesures en direct du PC et les quotas.
- STI3D rapproche les impressions et le journal par identifiant de tâche ou de ligne. Le taux de réussite rapporte les succès aux tentatives terminées, échecs et annulations compris. Les quantités positives proviennent uniquement des réussites. Les champs mesurés de durée et de filament excluent les prévisions. Le poids restant ignore les bobines en transit, archivées ou non pesées. Le nombre de poids signalés comme estimés est précisé.

Pour une même clé, le premier enregistrement est conservé. Les graphiques de comparaison restent disponibles pour examiner séparément les tableaux bruts. Le calcul se fait à l’ouverture dans le navigateur, sans sauvegarde supplémentaire.

### Lecture des graphiques

Les dates civiles ISO et jour/mois/année restent celles du fichier. Les horodatages avec fuseau et les temps Unix en secondes ou millisecondes sont ramenés au jour civil à Paris. Les données sans date reconnue sont écartées du graphique. Les intervalles vides restent sans valeur. Les tranches sont contiguës, commencent au début de la période et incluent les dates de début et de fin. La dernière peut être plus courte. Le calcul porte sur les lignes enregistrées, répétitions comprises. La somme et la moyenne ignorent les mesures absentes ou non numériques et conservent les zéros.

Folio décrit un inventaire de projets par date de premier ou dernier échange lorsqu’elle existe. Les durées cumulées ne sont pas réparties entre les jours. Dans STI3D, Impressions et Journal sont deux séries distinctes. Les entrées en cours ou annulées sont des lignes, sans présumer du résultat d’une fabrication. Les unités suivent les champs de la source. Une évolution simultanée ne démontre aucun lien de causalité.

Pour les écarts de volume, le contrôle utilise la première colonne temporelle reconnue de chaque tableau et au moins huit journées renseignées. Il calcule les quartiles par interpolation linéaire et signale les effectifs hors de l’intervalle [Q1 − 1,5 × (Q3 − Q1), Q3 + 1,5 × (Q3 − Q1)]. Les jours non renseignés sont ignorés. Les mesures de santé n’interviennent pas dans cette règle. Ce contrôle ne produit aucune interprétation médicale.

Les comparaisons sont calculées dans la mémoire de l’onglet à partir des copies déjà enregistrées. Aucun nouveau service, envoi tiers, changement de schéma D1, droit de navigation ou accès aux sites sources n’est nécessaire. Les deux migrations existantes restent suffisantes.

## Développement

Node.js 24, Vinext, React, TypeScript, Cloudflare Workers, D1 et R2. Utiliser un hébergement privé qui authentifie le propriétaire et remplace les en-têtes d’identité à l’entrée. Renseigner ATLAS_OWNER dans les secrets du serveur, et FOLIO_READ seulement avec une origine Folio de confiance. Ne jamais exposer ces valeurs au navigateur. Les préférences et index de versions sont dans D1. Les tableaux vont dans R2 avec des identifiants aléatoires sous un préfixe propre au compte.

```sh
npm ci
node --test app/formats.test.mjs app/difference.test.mjs app/trends.test.mjs app/kpis.test.mjs
npm run build
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_faulty_satana.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0001_purple_piledriver.sql
npm run dev
```

Appliquer les migrations dans l’ordre sans rejouer celles déjà appliquées. La lecture de l’API exige une identité authentifiée et l’adresse du propriétaire configurée même en développement. La génération de nouvelles migrations passe par `npm run db:generate`.

Police DM Sans distribuée avec sa licence dans `public/DM-LICENSE.txt`. Cormorant Garamond est accompagnée de sa licence dans `public/ORBIT-LICENSE.txt`. Illustrations originales générées par rendu procédural.
