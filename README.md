# E.V. Solar

**Gestionnaire de recharge solaire souverain pour véhicules Tesla sur Raspberry Pi (ARM64).**

E.V. Solar est un dérivé indépendant et *local-first* de [ChargeHA](https://github.com/startswithaj/ChargeHA), conçu pour piloter finement la recharge de véhicules électriques à partir du surplus photovoltaïque en temps réel, tout en protégeant la batterie domestique, le raccordement réseau, le budget API Tesla et la longévité de la carte SD d'un Raspberry Pi 3B+.

> **Principes directeurs** : fonctionnement 100 % local pour l'énergie et la domotique, zéro dépendance à un cloud tiers de pilotage, préservation stricte de l'interface PWA iOS et des visuels 3D Tesla, garde-fous électriques en profondeur et validation reproductible avant tout déploiement.

---

## Capacités clés

### 1. Régulation solaire-d'abord & gestion batterie maison
- **Boucle locale rapide (4 s)** sur onduleur **Fronius GEN24** (`fronius_local`), avec prise en charge également de `fronius_cloud`, `sigenergy_local` (Modbus) et `enphase_local`.
- **Priorité et *handoff* batterie maison (ex. BYD HVS)** : seuil SOC configurable, tolérance de décharge temporaire et mémorisation par occurrence (`BatteryScheduleMemory`) pour éviter toute reprise parasite sur la batterie domestique.
- **Moteur de décision pur (`ControllerEngine`)** : suivi du surplus net, marge solaire configurable, gestion des passages nuageux (*grace* / *cooldown*), baisses de courant immédiates dès le cycle suivant et lissage configurable des hausses (`amp_debounce_settle_seconds`) avec presets de réactivité.
- **Contrôle fin par véhicule** : plafond de courant dédié au solaire (`vehicle_solar_current_limits`), plafond global, et mode **borne externe** (`external_charging_vehicles`) empêchant tout réveil ou commande sur un véhicule géré ailleurs.

### 2. Plages Heures Creuses strictes
- **Priorité des plages programmées** sur les contrôles solaires pendant les fenêtres actives, avec gestion fiable du passage de minuit dans le fuseau horaire configuré (ex. `Europe/Paris`).
- **Arrêt immédiat en fin de plage** lorsque le surplus photovoltaïque est insuffisant, évitant tout débordement involontaire en Heures Pleines.

### 3. Tesla Fleet Telemetry temps réel (~1–1,50 $/mois)
- **Flux temps réel sans polling inutile** : un conteneur léger dédié (`evsolar-telemetry`) reçoit les flux chiffrés **Tesla Fleet Telemetry** et les relaie en local via MQTT embarqué (`TelemetryMqttReceiver`) vers `chargeha`.
- **Couverture complète** : état détaillé de charge (`DetailedChargeState`, courant, puissance AC, tension, phases, SOC, limite, temps restant), connectivité, rapport engagé (`Gear`), vitesse (`VehicleSpeed`) et localisation (`Location`).
- **Sobriété API & résilience** : zéro réveil payant des voitures en veille hors nécessité, *cold-seeding* au redémarrage depuis `vehicle_poll_logs`, maintien anti-`no_power` au branchement (15 s) et disjoncteurs automatiques sur quota/authentification (15 min), *rate-limit* (2 min) et mise à jour OTA (10 min).

### 4. Ouverture automatique du portail DoorBird (100 % LAN)
- **Pilotage strictement local (`DoorBirdClient`)** : seules les adresses IPv4 privées RFC 1918 / *link-local* sont autorisées (rejet inconditionnel de toute cible Internet publique ou nom de domaine externe), authentification HTTP Basic avec *fallback* RFC 2617 Digest et timeout strict de 3 s.
- **Anticipation adaptative par vitesse et ETA (`GateAutomationService`)** : machine à états par véhicule (`HOME_PARKED`, `LEAVING`, `AWAY`, `ARRIVING`) exploitant la télémétrie Tesla temps réel (GPS 1 Hz, vitesse et rapport) pour ouvrir le portail au bon moment selon l'approche, avec hystérésis de distance et temporisation anti-rebond (*cooldown*).
- **Sécurité par défaut** : mode simulation (`GATE_DRY_RUN=true`) activé tant qu'il n'est pas explicitement désactivé, et carte de pilotage dédiée dans le tableau de bord (`ui-current/GateControlCard.js`).

### 5. Prévisions solaires multi-modèles & apprentissage des habitudes
- **Fusion Météo-France + DWD ICON** (`SolarForecastService`, `SolarPredictionModel`) via Open-Meteo au pas de 15 minutes sur 36 heures : modélisation physique multi-champs PV (orientation, inclinaison, modèle thermique de Faiman, dégradation annuelle), correction en direct décroissante, apprentissage historique par créneau/fournisseur et intervalles de confiance P10/P90.
- **Apprentissage local des habitudes (`ChargingHabitModel`)** : estimation locale et bornée de la probabilité de branchement selon le jour, l'heure, la météo et le SOC — observation purement passive, n'émettant jamais aucune commande véhicule.

### 6. Interface PWA iOS & patrimoine visuel 3D Tesla préservé
- **Interface unique compilée et protégée** : les bundles frontend de production (`packages/server/dist`, entrée `index-CQx0j9kn.js`) et les visuels 3D Tesla (`packages/server/dist/vehicles/*.png`) sont vérifiés par empreintes SHA-256 et conservés sans reconstruction risquée.
- **Expérience mobile & bilingue FR/EN** : PWA installable sur iOS (`manifest.json`, `evsolar-mobile.css`), persistance hors ligne de l'apparence Tesla (`TeslaAppearance`, `/api/vehicle-appearance`) entre redémarrages sans solliciter l'API Tesla.
- **Évolutions UI ciblées et reproductibles (`ui-current/`)** : carte portail DoorBird, contrôle borne externe, réglages simplifiés avec plafond solaire par véhicule, diagnostics *cache-only* et export en un clic de logs expurgés (`GET /api/logs/export`).

### 7. Sécurité, garde-fous électriques & longévité Raspberry Pi 3B+
- **`CommandPowerGuard`** : dernier rempart sérialisé vérifiant le plafond véhicule et la limite d'import réseau (`max_grid_import_kw`) avant chaque commande `start` ou `setChargeAmps`.
- **`Overseer` par véhicule** : détection anti-oscillation sur fenêtre glissante de 60 minutes, arrêt réel confirmé (alerte explicite en cas d'échec) et reprise encadrée sans jamais altérer le choix manuel *Automatic charging*.
- **Pré-armement sécurisé à 5 A** : tout démarrage solaire ou toute hausse de limite de charge à l'arrêt arme d'abord le courant minimum matériel (`5 A`) afin d'empêcher tout appel réseau brutal sur une consigne résiduelle.
- **Durcissement applicatif & Docker** : secrets chiffrés au repos en **AES-256-GCM** (`ENCRYPTION_KEY_FILE`), authentification locale (Argon2id) ou OIDC, en-têtes CSP / Permissions-Policy / HSTS, conteneurs durcis (`read_only`, `cap_drop: [ALL]`, `no-new-privileges:true`, `pids_limit`, quotas RAM ~186 Mo / 400 Mo pour `chargeha` et ~14 Mo / 96 Mo pour `evsolar-telemetry`).
- **Optimisation carte SD** : SQLite en mode `WAL` (`synchronous = NORMAL`, `temp_store = MEMORY`, `auto_vacuum = INCREMENTAL`), déduplication des logs contrôleur inactifs (heartbeat 5 min), compactage/déduplication des `plugin_logs` (-98,4 % de volume en veille), limitation des écritures GPS 1 Hz et `vehicle_poll_logs`, et sauvegardes quotidiennes cohérentes par `VACUUM INTO` + `PRAGMA quick_check`.

---

## Architecture

```mermaid
flowchart LR
    subgraph LAN["Réseau local (LAN)"]
        INV["Onduleur Fronius GEN24 (4 s) · Batterie BYD HVS"]
        DOOR["Portail DoorBird · Relais HTTP LAN (RFC 1918)"]
        PWA["Interface PWA iOS / Navigateur · Visuels 3D Tesla"]
    end

    subgraph PI["Raspberry Pi 3B+ (ARM64 · Docker durci)"]
        subgraph APP["Conteneur chargeha (Deno · Hono · tRPC)"]
            POLLER["EnergyPoller · DataRecorder"]
            CTRL["ChargeController · ControllerEngine"]
            GUARD["CommandPowerGuard · Overseer par véhicule"]
            FC["SolarForecastService · ChargingHabitModel"]
            GATE["GateAutomationService · TelemetryMqttReceiver"]
            PROXY["tesla-http-proxy (localhost TLS)"]
            DB[("SQLite WAL · Secrets AES-256-GCM")]
        end
        TEL["Conteneur evsolar-telemetry (Tesla Fleet Telemetry)"]
    end

    subgraph EXT["Services externes"]
        TESLA["Tesla Fleet API & Fleet Telemetry"]
        METEO["Open-Meteo (Météo-France + DWD ICON)"]
        TG["Telegram (alertes optionnelles)"]
    end

    INV -->|"API locale 4 s"| POLLER
    POLLER --> CTRL
    CTRL --> GUARD
    GUARD -->|"Pré-armement 5 A"| PROXY
    PROXY -->|"Commandes signées"| TESLA
    TESLA -->|"Flux temps réel mTLS"| TEL
    TEL -->|"MQTT local :1883"| GATE
    GATE -->|"Charge & position live"| CTRL
    GATE -->|"ETA adaptative / vitesse"| DOOR
    METEO -->|"Prévisions 15 min / 36 h"| FC
    FC --> DB
    CTRL <--> DB
    PWA <-->|"HTTPS / tRPC / SSE"| APP
    APP -.->|"Notifications"| TG
```

---

## Structure du dépôt

| Chemin | Rôle |
| --- | --- |
| `packages/server/` | Serveur Deno (Hono, tRPC, SQLite/Drizzle, contrôleur de charge, garde-fous, prévisions solaires, automatisation portail, export de logs expurgés) et assets frontend préservés dans `packages/server/dist/`. |
| `packages/shared/` | Moteur de décision pur (`engine/`), schémas de configuration (`configSections.ts`), simulateur de journées (`simulation/`) et types partagés. |
| `packages/plugins/` | Adaptateurs énergie (`fronius-local`, `fronius-cloud`, `sigenergy-local`, `enphase-local`) et véhicule (`tesla`, proxy HTTP, middleware API/télémétrie, persistance `TeslaAppearance`). |
| `drizzle/` | Migrations SQLite versionnées (0000 à 0011). |
| `ui-current/` | Modules lisibles greffés sur les bundles préservés (`GateControlCard.js`, `ExternalChargingControl.js`) et outillage reproductible de patch des réglages (`ui-current/settings/`). |
| `validation/` | Vérificateurs d'intégrité (`candidate.py`, `verify-preserved.py`), suite complète backend (`check-backend.sh`), tests Python d'intégrité (`test_*.py`), manifeste candidat (`candidate-manifest.json`) et rapports d'audit historiques. |
| `scripts/` | Déploiement overlay sécurisé sur Raspberry Pi (`deploy-pi.py`), vérification de l'archive de base figée (`load-current-image.sh`, `verify-current.py`). |
| `current/` | Empreintes immuables de la base de restauration d'urgence `evsolar-current-2026.10.08` (`manifest.json`, `SHA256SUMS`) et [procédure de restauration](current/RESTORE.md). |
| `docker/` | Modèles durcis de récupération et de référence : `compose.current.yml` (base figée) et `compose.evsolar.example.yml` (pile complète `chargeha` + `evsolar-telemetry`). |
| `.github/workflows/` | Pipelines de validation ARM64 et de déploiement sécurisé Raspberry Pi. |

---

## Vérifications locales

Les commandes ci-dessous s'exécutent entièrement en local sur une base SQLite isolée (accès réseau limité à `localhost`), sans démarrer l'application en production ni contacter aucun véhicule :

```sh
# 1. Vérifier l'intégrité des 496 fichiers suivis et la préservation de l'UI compilée
python3 validation/candidate.py verify

# 2. Vérifier la liste explicite des évolutions par rapport au manifeste de référence
python3 validation/verify-preserved.py

# 3. Exécuter les tests Python d'intégrité, de détection de dérive et du patch Settings
python3 -m unittest discover -s validation -p 'test_*.py'

# 4. Lancer la suite complète (intégrité, Python, fmt, lint, type-check et tests Deno)
bash validation/check-backend.sh
```

Sur l'état actuel du dépôt, `bash validation/check-backend.sh` vérifie l'intégrité candidat (`496` fichiers), `14` tests Python, le formatage, le lint, le type-check Deno (`--frozen`) ainsi que **242 suites / 2 253 tests backend** sans échec.

> **Note sur `scripts/verify-current.py`** : ce script contrôle strictement l'instantané figé du 8 octobre 2026 ([`current/manifest.json`](current/manifest.json)). Il est donc attendu qu'il échoue sur la branche `main` active dès que des évolutions backend approuvées sont présentes ; la référence d'intégrité active est `validation/candidate.py verify` + `validation/verify-preserved.py`.

---

## Pipeline CI/CD ARM64 & déploiement Raspberry Pi

- **`.github/workflows/deploy-pi.yml` (*Deploy to Raspberry Pi*)** — déclenché sur `push` vers `main` et `workflow_dispatch` (jamais sur les PRs de forks) :
  1. **Détection** des modifications runtime (`packages/`, `drizzle/`, `entrypoint.sh`, `deno.json`, `deno.lock`). Les modifications purement documentaires n'entraînent aucun redémarrage du conteneur.
  2. **Validation ARM64 native** sur `ubuntu-24.04-arm` (Deno `2.9.7`, compilation SQLite vérifiée, `deno check --frozen` et suite complète `deno test`).
  3. **Déploiement sécurisé (`scripts/deploy-pi.py`)** sur runner auto-hébergé Linux ARM64 : construction d'une image overlay `evsolar:ci-<sha>`, snapshot de la base SQLite avec `PRAGMA integrity_check` et sauvegarde de la clé de chiffrement avant bascule, tag de retour arrière `evsolar:rollback-prev`, attente du statut `healthy`, vérification SHA-256 de tous les fichiers déployés et du hash de configuration SQLite, avec **rollback automatique complet** (conteneur + base) au moindre échec.
- **`.github/workflows/ci.yml` (*Candidate & preserved UI integrity*)** — exécuté sur chaque `push` et Pull Request vers `main` : vérifie les empreintes candidat (`validation/candidate.py verify`), la liste d'évolutions autorisées (`validation/verify-preserved.py`), les 14 tests d'intégrité Python et la syntaxe du chargeur d'image de secours (`scripts/load-current-image.sh`).
- **`.github/workflows/verify-candidate.yml` (*Backend candidate integrity*)** — exécuté sur les Pull Requests vers `main` et en manuel : exécute `validation/candidate.py verify`, les tests Python, `validation/check-backend.sh` sur `ubuntu-24.04-arm` et `deno audit`.

---

## Restauration & données privées

Les bases SQLite, clés de chiffrement, jetons Tesla, certificats TLS privés et configurations réseau/portail locales ne sont **jamais** publiés dans ce dépôt et doivent être sauvegardés séparément.

- **Retour arrière immédiat après déploiement CI** : l'image précédente est taguée automatiquement en `evsolar:rollback-prev` et accompagnée d'une sauvegarde horodatée vérifiée avant chaque mise à jour.
- **Restauration d'urgence depuis la base figée (`evsolar-current-2026.10.08`)** : suivre [current/RESTORE.md](current/RESTORE.md) avec l'archive vérifiée par SHA-256 (`scripts/load-current-image.sh`) et le modèle durci [docker/compose.current.yml](docker/compose.current.yml).

---

## Licence & attribution

E.V. Solar est un dérivé open-source indépendant de [ChargeHA](https://github.com/startswithaj/ChargeHA), distribué sous licence **GNU Affero General Public License v3.0 (AGPL-3.0)**.

Voir [LICENSE](LICENSE) et [NOTICE.md](NOTICE.md) pour le détail complet des droits d'auteur, attributions et marques tierces.
