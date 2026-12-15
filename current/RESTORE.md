# Restaurer E.V. Solar (base figée d'urgence)

Cette procédure décrit la restauration d'urgence depuis la release figée `evsolar-current-2026.10.08` (`evsolar:maintenance-20261007`). Elle est destinée à une reprise explicitement décidée ; aucun script de cette procédure ne modifie automatiquement le Raspberry Pi.

> **Rollback d'un déploiement CI courant** : pour revenir simplement à l'état immédiatement antérieur sur un Raspberry Pi déjà déployé via `scripts/deploy-pi.py`, privilégier l'image locale `evsolar:rollback-prev` et la sauvegarde horodatée vérifiée créée avant la bascule.

1. Conserver une sauvegarde cohérente de l’installation cible. Préparer la base et sa clé de chiffrement correspondante, conservées séparément de GitHub.
2. Télécharger l’image `evsolar-current-arm64.tar.gz` de la release `evsolar-current-2026.10.08`. Vérifier la release et `current/manifest.json`.
3. Sur un hôte Docker Linux ARM64, lancer `scripts/load-current-image.sh /chemin/evsolar-current-arm64.tar.gz`. Le script vérifie SHA-256 avant de charger l’image ; il ne démarre aucun conteneur.
4. Pour remplacer une installation, arrêter son service avant de restaurer la base et sa clé. Ne pas mélanger une base restaurée avec des fichiers WAL/SHM d’une autre copie.
5. Reprendre les volumes, les adresses/ports et le réseau de l’installation à restaurer. `docker/compose.current.yml` est uniquement un modèle ; une installation avec plusieurs adresses liées doit conserver l’ensemble de ses liaisons.
6. Après démarrage explicitement décidé, vérifier `/health`, le design, le choix Automatic charging et les voitures déclarées en borne externe.

L’image de cette release correspond à la base capturée le 8 octobre 2026, sans reconstruction. Aucun téléchargement d’une image `latest`, aucune mise à jour amont, aucun changement d’accès distant n’est nécessaire pour la charger. Si l'installation cible utilise des services compagnons déployés localement hors dépôt (ex. `evsolar-telemetry`, variables d'environnement locales pour le portail DoorBird ou le réseau Docker dédié), restaurer également ces configurations depuis la sauvegarde privée séparée.
