const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["assets/TeslaVehicleVisualDev-C6RS3WTw.js","assets/vendor-react-BYv-AQ32.js","assets/trpc-YfVePORP.js","assets/vendor-icons-DHujlvtW.js","assets/vendor-radix-B-Qd10_a.js","assets/vendor-radix-DrrCDJrq.css","assets/vendor-data-XEb-PM-R.js","assets/TeslaVehicleVisualDev-CtCR_bB9.css","assets/Stats-Brkyx1mD.js","assets/vehicleColor-BKShnRyA.js","assets/Stats-D5-Zz-MB.css","assets/Schedules-R8LrB50u.js","assets/componentRegistry-bNm8U2v7.js","assets/componentRegistry-CnYcZpD_.css","assets/TimePicker-DchUb06j.js","assets/TimePicker-DTqz6vYe.css","assets/Schedules-DNCaZXvh.css","assets/Settings-C2gay-IT.js","assets/usePluginOnboardingState-BqxFoWUS.js","assets/timezones-BqtDy1tG.js","assets/Settings-D6NgHVjr.css","assets/WizardRouter-BG7hMVUZ.js","assets/WizardShell-lO30GDsB.js","assets/WizardShell-Cxtxc9GU.css","assets/PluginSetupRouter-B8f-OVM-.js"])))=>i.map(i=>d[i]);
import{r as h,j as s,m as kt}from"./vendor-react-BYv-AQ32.js";import{p as f,u as ze,o as $,e as Oe,a as pe,r as je,b as D,R as Wt}from"./vendor-radix-B-Qd10_a.js";import{c as Lt,Q as Tt,M as zt,a as At,s as Pt,h as It,T as $t,b as Bt,_ as R,d as Vt}from"./vendor-data-XEb-PM-R.js";import{L as Ue,T as X,a as Dt,C as qt,b as Ft,S as He,c as Ge,X as Qe,M as Rt,d as be,H as Ot,Z as Se,e as Ae,K as Ut,f as Ke,g as Ye,h as Ze,B as Ht,i as Gt,P as Qt,U as Kt,j as Yt,k as Zt,I as Xe,l as Xt,m as Jt,n as es}from"./vendor-icons-DHujlvtW.js";(function(){const t=document.createElement("link").relList;if(t&&t.supports&&t.supports("modulepreload"))return;for(const a of document.querySelectorAll('link[rel="modulepreload"]'))r(a);new MutationObserver(a=>{for(const i of a)if(i.type==="childList")for(const o of i.addedNodes)o.tagName==="LINK"&&o.rel==="modulepreload"&&r(o)}).observe(document,{childList:!0,subtree:!0});function n(a){const i={};return a.integrity&&(i.integrity=a.integrity),a.referrerPolicy&&(i.referrerPolicy=a.referrerPolicy),a.crossOrigin==="use-credentials"?i.credentials="include":a.crossOrigin==="anonymous"?i.credentials="omit":i.credentials="same-origin",i}function r(a){if(a.ep)return;a.ep=!0;const i=n(a);fetch(a.href,i)}})();const m=Lt();function $o(){return m}
const EV_LANG_STORAGE_KEY="evsolar_lang",evLangListeners=new Set;
function readStoredEvLang(){try{const v=globalThis.localStorage==null?void 0:globalThis.localStorage.getItem(EV_LANG_STORAGE_KEY);return v==="en"||v==="fr"?v:"fr"}catch{return"fr"}}
let currentEvLang=readStoredEvLang();
function syncDocLang(l){try{typeof document<"u"&&document.documentElement&&(document.documentElement.lang=l)}catch{}}
syncDocLang(currentEvLang);
if(typeof globalThis.addEventListener=="function")globalThis.addEventListener("storage",e=>{if(e.key===EV_LANG_STORAGE_KEY){const n=e.newValue==="en"?"en":"fr";n!==currentEvLang&&(currentEvLang=n,syncDocLang(n),evLangListeners.forEach(r=>r()))}});
function getEvLang(){return currentEvLang}
function setEvLang(n){const l=n==="en"?"en":"fr";if(l!==currentEvLang){currentEvLang=l;try{globalThis.localStorage==null||globalThis.localStorage.setItem(EV_LANG_STORAGE_KEY,l)}catch{}syncDocLang(l),evLangListeners.forEach(r=>r())}}
function subscribeEvLang(e){return evLangListeners.add(e),()=>evLangListeners.delete(e)}
function useEvLang(){return h.useSyncExternalStore(subscribeEvLang,getEvLang,()=>"fr")}
function evT(frText,enText,lang=currentEvLang){return lang==="en"?enText:frText}
function EVLangToggle(){const lang=useEvLang(),fr=lang==="fr";return s.jsxs("div",{className:"ev-lang-toggle",role:"group","aria-label":fr?"Langue":"Language","data-testid":"language-toggle",children:[s.jsx("button",{type:"button",className:"ev-lang-btn","data-lang":"fr","data-active":fr?"true":"false","aria-pressed":fr,"aria-label":fr?"Langue : Français":"Switch language to French",title:"Français",onClick:()=>setEvLang("fr"),children:"FR"}),s.jsx("button",{type:"button",className:"ev-lang-btn","data-lang":"en","data-active":fr?"false":"true","aria-pressed":!fr,"aria-label":fr?"Passer en anglais":"English",title:"English",onClick:()=>setEvLang("en"),children:"EN"})]})}
const EV_BE_EXACT={
"Offline":"Hors ligne",
"Offline. Reconnect before trying again.":"Hors ligne. Reconnectez-vous avant de réessayer.",
"Invalid credentials":"Identifiants invalides",
"Vehicle not found":"Véhicule introuvable",
"Vehicle state unavailable":"État du véhicule indisponible",
"Missing target amperage":"Intensité cible manquante",
"Unable to change charge limit":"Impossible de modifier la limite de charge",
"Failed to save":"Échec de l'enregistrement",
"Failed to wake vehicle":"Impossible de réveiller le véhicule",
"Failed to refresh vehicle state":"Impossible d'actualiser l'état du véhicule",
"Failed to dismiss alert":"Impossible de fermer l'alerte",
"Unknown error":"Erreur inconnue",
"Schedule not found":"Programmation introuvable",
"Schedule not found after update":"Programmation introuvable après la mise à jour",
"Failed to create schedule":"Impossible de créer la programmation",
"This schedule overlaps with an existing charge schedule for the same vehicle.":"Cette programmation chevauche une programmation de charge existante pour le même véhicule.",
"vehicleId is required for charge schedules":"Un véhicule est requis pour les programmations de charge",
"chargeAmps must be a positive number":"L'intensité doit être un nombre positif",
"chargeLimitPct must be between 1 and 100":"La limite de charge doit être comprise entre 1 et 100 %",
"Solar.web password is required":"Le mot de passe Solar.web est requis",
"Start date must be before or equal to end date":"La date de début doit être antérieure ou égale à la date de fin",
"No notification provider configured":"Aucun service de notification configuré",
"Telegram bot token or chat ID not configured":"Jeton du bot Telegram ou ID de discussion non configuré",
"Bot token is required":"Le jeton du bot est requis",
"Chat ID is required":"L'ID de discussion est requis",
"Controlled by an external charger":"Contrôlé par un chargeur externe",
"Controlled by E.V. Solar":"Contrôlé par E.V. Solar",
"E.V. Solar cannot read home energy data right now. It will keep trying automatically.":"E.V. Solar ne parvient pas à lire les données d'énergie du foyer pour le moment. De nouvelles tentatives sont effectuées automatiquement.",
"No energy data from your inverter yet.":"Aucune donnée d'énergie reçue de votre onduleur pour le moment.",
"Live energy data unavailable":"Données d'énergie en direct indisponibles",
"No live energy data":"Aucune donnée d'énergie en direct",
"Energy inverter poll failed":"Échec de lecture de l'onduleur",
"Energy data contains non-finite measurements":"Les données d'énergie contiennent des mesures invalides",
"Energy data timestamp is invalid":"L'horodatage des données d'énergie est invalide",
"Energy data available":"Données d'énergie disponibles",
"Tesla Proxy Unreachable":"Proxy Tesla inaccessible",
"Vehicle commands will fail. Make sure tesla-http-proxy is running on port 4443.":"Les commandes du véhicule échoueront. Vérifiez que tesla-http-proxy fonctionne sur le port 4443.",
"The Tesla command proxy is not running.":"Le proxy de commande Tesla ne fonctionne pas.",
"Your vehicle's key pairing is incomplete — the key must be approved on the vehicle's touchscreen before commands can be sent.":"L'appairage de la clé du véhicule est incomplet — la clé doit être approuvée sur l'écran tactile du véhicule avant de pouvoir envoyer des commandes.",
"Tesla proxy not reachable":"Proxy Tesla inaccessible",
"If you have a schedule that triggers when your Tesla is likely in deep sleep (e.g. overnight), set a matching Scheduled Departure or charge start time in the Tesla app. The API can sometimes fail to wake the vehicle from deep sleep.":"Si une programmation démarre alors que votre Tesla est probablement en veille profonde (par ex. la nuit), réglez un Départ programmé ou une heure de début de charge identique dans l'application Tesla. L'API peut parfois échouer à réveiller le véhicule depuis la veille profonde.",
"Flat Rate":"Tarif fixe",
"Off-Peak":"Heures creuses",
"Peak":"Heures pleines",
"Shoulder":"Heures intermédiaires",
"EV":"Tarif VE",
"Time of Use":"Heures pleines / creuses",
"EV Time of Use":"Tarif VE heures creuses",
"Default":"Par défaut",
"Automatic charging disabled":"Charge automatique désactivée",
"Home battery priority active":"Priorité batterie maison active",
"Home battery protection":"Protection batterie maison",
"Cooldown / command delay":"Délai d'attente / stabilisation",
"Command debounce":"Temporisation des commandes",
"Available solar surplus":"Surplus solaire disponible",
"Configure Solar Forecast in Settings first.":"Configurez d'abord les prévisions solaires dans Réglages.",
"Solar weather forecast is temporarily unavailable.":"Les prévisions météo solaires sont temporairement indisponibles.",
"Vehicle state is unavailable.":"L'état du véhicule est indisponible.",
"Vehicle is not plugged in.":"Le véhicule n'est pas branché.",
"Solar forecast is only available for charging at home.":"Les prévisions solaires ne sont disponibles que pour la charge à domicile.",
"Home location must be confirmed before solar charging is available.":"L'adresse du domicile doit être confirmée avant d'activer la charge solaire.",
"Forecast is only available in Solar Only and Solar + clock.":"Les prévisions ne sont disponibles qu'en mode Solaire pur ou Solaire + Heures creuses.",
"Live energy data is unavailable.":"Les données d'énergie en direct sont indisponibles.",
"Charging disabled":"Charge automatique désactivée",
"Stop — mode set to stop":"Arrêt — mode réglé sur Arrêt",
"Stop — automatic charging disabled":"Arrêt — charge automatique désactivée",
"Stabilisation pause — automatic recovery after five minutes once STOP is confirmed":"Pause de stabilisation — reprise automatique après 5 minutes une fois l'arrêt confirmé",
"No vehicle state available":"État du véhicule indisponible",
"Not plugged in":"Véhicule non branché",
"Away from home — automation suspended":"Hors domicile — automatisation suspendue",
"Home location not confirmed — automation suspended":"Domicile non confirmé — automatisation suspendue",
"Stop — battery at charge limit":"Arrêt — batterie à la limite de charge",
"Already stopped — battery at limit":"Déjà arrêté — batterie à la limite",
"Already stopped":"Déjà arrêté",
"Stop — no usable solar surplus":"Arrêt — aucun surplus solaire utilisable",
"Solar only — waiting for solar surplus":"Solaire pur — en attente de surplus solaire",
"Solar only — waiting for home solar":"Solaire pur — en attente de surplus solaire",
"Blocked by blockout schedule":"Bloqué par une plage d'interdiction",
"Solar current limit is below the vehicle minimum":"Le plafond de courant solaire est inférieur au minimum du véhicule",
"Stop — no solar generation, no grace period":"Arrêt — aucune production solaire, sans délai de tolérance",
"Not charging — below minimum solar generation":"En pause — production solaire sous le seuil minimal",
"Waiting for available power within the configured electrical limits":"En attente de puissance disponible selon les limites électriques",
"Bot Token":"Jeton du bot Telegram",
"Create a bot via @BotFather on Telegram to get a token.":"Créez un bot via @BotFather sur Telegram pour obtenir un jeton.",
"Chat ID":"ID du chat / discussion",
"Your user or group chat ID. Use @userinfobot to find it.":"Votre ID utilisateur ou de groupe Telegram. Utilisez @userinfobot pour le trouver.",
"Topic ID (optional)":"ID du sujet / topic (optionnel)",
"For supergroups with topics enabled. Leave empty for normal chats.":"Pour les supergroupes avec sujets activés. Laissez vide pour une discussion normale.",
"Send Silently":"Envoyer en silence",
"Send notifications without sound on the recipient's device.":"Envoie les notifications sans sonnerie sur l'appareil du destinataire.",
"Tesla authentication expired — reconnect in Settings":"Authentification Tesla expirée — reconnectez-vous dans Réglages",
"Tesla rejected the request — check your API permissions":"Tesla a refusé la requête — vérifiez vos autorisations API",
"Vehicle not found — it may have been removed from your Tesla account":"Véhicule introuvable — il a peut-être été supprimé de votre compte Tesla",
"Vehicle did not respond — it may be asleep or out of range":"Le véhicule n'a pas répondu — il est peut-être en veille ou hors de portée",
"Too many requests — Tesla is rate limiting, try again shortly":"Trop de requêtes — Tesla limite le débit, réessayez dans un instant",
"Vehicle is offline or in a deep sleep state":"Le véhicule est hors ligne ou en veille profonde",
"Unable to create WebGL shader":"Impossible de créer le shader WebGL",
"WebGL shader compilation failed":"Échec de compilation du shader WebGL",
"Unable to create WebGL program":"Impossible de créer le programme WebGL",
"WebGL program link failed":"Échec de liaison du programme WebGL",
"Unable to allocate WebGL buffers":"Impossible d'allouer les tampons WebGL",
"Missing WebGL vertex attributes":"Attributs de sommet WebGL manquants",
"Charging request superseded by stop":"Demande de charge remplacée par un arrêt",
"Charging is controlled by an external charger":"La charge est pilotée par un chargeur externe",
"Vehicle not registered":"Véhicule non enregistré",
"Command backoff active":"Temporisation des commandes active",
"startCharging rejected by vehicle":"Démarrage de charge refusé par le véhicule",
"stopCharging rejected by vehicle":"Arrêt de charge refusé par le véhicule",
"wakeVehicle rejected by vehicle":"Réveil refusé par le véhicule",
"Charge limit must be between 50 and 100%":"La limite de charge doit être comprise entre 50 et 100 %",
"Vehicle must be plugged in to change the charge limit":"Le véhicule doit être branché pour modifier la limite de charge",
"Charge-limit control is not supported by this vehicle":"Le réglage de limite de charge n'est pas pris en charge par ce véhicule",
"Vehicle control is temporarily unavailable":"Le contrôle du véhicule est temporairement indisponible",
"Vehicle state unavailable; STOP not confirmed":"État du véhicule indisponible ; arrêt (STOP) non confirmé",
"Tesla client credentials not configured":"Identifiants client Tesla non configurés",
"Tunnel is not running — start it on the hosting step before registering":"Le tunnel n'est pas démarré — lancez-le à l'étape d'hébergement avant l'enregistrement",
"Tesla domain not configured":"Domaine Tesla non configuré",
"Partner registration successful":"Enregistrement partenaire réussi",
"Partner registration failed":"Échec de l'enregistrement partenaire",
"No Tesla vehicle configured":"Aucun véhicule Tesla configuré",
"Proxy not reachable":"Proxy inaccessible",
"Could not read vehicle data after waking":"Impossible de lire les données du véhicule après le réveil",
"Public key has not been paired with the vehicle":"La clé publique n'a pas encore été appairée au véhicule",
"Could not determine pairing status":"Impossible de déterminer l'état d'appairage",
"Failed to obtain partner token":"Impossible d'obtenir le jeton partenaire",
"Key generation failed":"Échec de génération des clés",
"Key import failed":"Échec d'importation de la clé",
"Invalid private key: must be PEM-encoded (BEGIN PRIVATE KEY or BEGIN EC PRIVATE KEY)":"Clé privée invalide : format PEM requis (BEGIN PRIVATE KEY ou BEGIN EC PRIVATE KEY)",
"Failed to generate TLS certificates for Tesla proxy":"Impossible de générer les certificats TLS pour le proxy Tesla",
"Missing authorization code":"Code d'autorisation manquant",
"Missing state parameter":"Paramètre state manquant",
"Unrecognised or expired state":"État non reconnu ou expiré",
"Failed to list vehicles":"Impossible de lister les véhicules",
"No tokens available":"Aucun jeton disponible",
"Token refresh failed":"Échec du renouvellement du jeton",
"No tokens to refresh":"Aucun jeton à renouveler",
"Failed to start tunnel":"Impossible de démarrer le tunnel",
"Charging history unavailable":"Historique de charge indisponible",
"Command failed":"Échec de la commande",
"unknown error":"erreur inconnue",
"No local user exists":"Aucun utilisateur local n'existe",
"Invalid session":"Session invalide",
"Username is required":"Le nom d'utilisateur est requis",
"No active session":"Aucune session active",
"localConfig is required for local auth mode":"La configuration locale est requise pour ce mode d'authentification",
"oidcConfig is required for oidc auth mode":"La configuration OIDC est requise pour ce mode d'authentification",
"OIDC discovery failed":"Échec de la découverte OIDC",
"OIDC issuer URL must not contain credentials":"L'URL de l'émetteur OIDC ne doit pas contenir d'identifiants",
"ENCRYPTION_KEY is not set":"ENCRYPTION_KEY n'est pas défini",
"ENCRYPTION_KEY is empty":"ENCRYPTION_KEY est vide",
"ENCRYPTION_KEY_FILE could not be read":"Impossible de lire ENCRYPTION_KEY_FILE",
"Invalid statistics year":"Année de statistiques invalide",
"SSE backlog exceeded; reconnect to resynchronise":"File SSE saturée ; reconnectez-vous pour resynchroniser",
"Failed to send test":"Échec de l'envoi du test",
"Unauthorized":"Non autorisé",
"Invalid external charging ownership configuration":"Configuration de contrôle externe de la charge invalide",
"No data available yet":"Aucune donnée disponible pour l'instant",
"EnergyAdapterManager not initialized":"Gestionnaire d'adaptateur d'énergie non initialisé",
"Vehicle charging history import failed":"Échec de l'importation de l'historique de charge",
"Geocoding service unavailable":"Service de géocodage indisponible",
"No results found for that address":"Aucun résultat trouvé pour cette adresse",
"Enphase host not configured":"Hôte Enphase non configuré",
"Entrez returned an empty token":"Entrez a renvoyé un jeton vide",
"Envoy /info returned no serial":"Envoy /info n'a renvoyé aucun numéro de série",
"Enphase login response had no session_id":"La réponse de connexion Enphase ne contenait pas de session_id",
"Envoy rejected the configured token (401). Generate a new token and update the plugin settings.":"L'Envoy a rejeté le jeton configuré (401). Générez un nouveau jeton et mettez à jour les réglages du plugin.",
"Envoy rejected a freshly fetched token — pausing token refresh to avoid an Enphase account lockout":"L'Envoy a rejeté un jeton fraîchement obtenu — pause du renouvellement pour éviter le blocage du compte Enphase",
"Pausing Enphase cloud token refresh after a failed attempt, to avoid an account lockout":"Pause du renouvellement du jeton Enphase cloud après un échec pour éviter le blocage du compte",
"No valid token and no Enphase credentials configured":"Aucun jeton valide ni identifiant Enphase configuré",
"Fronius Cloud credentials incomplete":"Identifiants Fronius Cloud incomplets",
"Solar.web password is not configured":"Le mot de passe Solar.web n'est pas configuré",
"No refresh token available":"Aucun jeton de rafraîchissement disponible",
"Failed to login to Fronius Cloud":"Échec de connexion à Fronius Cloud",
"Failed to refresh Fronius Cloud token":"Échec du renouvellement du jeton Fronius Cloud",
"Login returned 200 but no access token — check email/password":"La connexion a renvoyé 200 sans jeton d'accès — vérifiez l'e-mail et le mot de passe",
"Token refresh returned 200 but no access token":"Le renouvellement a renvoyé 200 sans jeton d'accès",
"Fronius local host not configured":"Hôte Fronius local non configuré",
"Missing Body.Data.Site in PowerFlow response":"Champ Body.Data.Site manquant dans la réponse PowerFlow",
"Missing Body.Data in InverterInfo response":"Champ Body.Data manquant dans la réponse InverterInfo",
"Sigenergy host not configured":"Hôte Sigenergy non configuré",
"Modbus socket is not connected":"La connexion Modbus n'est pas établie",
"Quoted CSV cells are not supported in ChargeHQ interval exports":"Les cellules CSV entre guillemets ne sont pas prises en charge dans les exports d'intervalles ChargeHQ",
"ChargeHQ CSV is empty":"Le fichier CSV ChargeHQ est vide",
"Unsupported ChargeHQ CSV header; export Interval Data from ChargeHQ":"En-tête CSV ChargeHQ non pris en charge ; exportez « Interval Data » depuis ChargeHQ",
"Solar.web login returned no access token":"La connexion Solar.web n'a renvoyé aucun jeton d'accès"
};
function trBackendInner(str,depth=0){
if(!str||typeof str!=="string"||depth>4)return str;
if(EV_BE_EXACT[str])return EV_BE_EXACT[str];
let m;
if((m=str.match(/^Telegram API error (\d+): (.*)$/)))return`Erreur API Telegram ${m[1]} : ${m[2]}`;
if((m=str.match(/^Energy data is stale \((\d+)s old\)$/)))return`Données d'énergie obsolètes (${m[1]} s)`;
if((m=str.match(/^Energy data recovering \((\d+)\/(\d+) valid readings\)$/)))return`Reprise des données d'énergie (${m[1]}/${m[2]} mesures valides)`;
if((m=str.match(/^Tesla vehicle (.+) is not configured$/)))return`Le véhicule Tesla ${m[1]} n'est pas configuré`;
if((m=str.match(/^Vehicle maximum \((\d+(?:\.\d+)?) A\)$/)))return`Maximum du véhicule (${m[1]} A)`;
if((m=str.match(/^Vehicle electrical limit \((\d+(?:\.\d+)?) A\)$/)))return`Limite électrique du véhicule (${m[1]} A)`;
if((m=str.match(/^Grid import guard \(([\d.]+) kW\)$/)))return`Plafond réseau (${m[1]} kW)`;
if((m=str.match(/^Configured solar ceiling \((\d+(?:\.\d+)?) A\)$/)))return`Plafond solaire configuré (${m[1]} A)`;
if((m=str.match(/^(\d+(?:\.\d+)?) A \(([\d.]+) kW\) — (.+)$/)))return`${m[1]} A (${m[2]} kW) — ${trBackendInner(m[3],depth+1)}`;
if((m=str.match(/^Vehicle stopped at ([\d.]+)% — within 1% of ([\d.]+)% limit, not retrying$/)))return`Véhicule arrêté à ${m[1]} % — à moins de 1 % de la limite (${m[2]} %), aucune relance`;
if((m=str.match(/^Start charging at (\d+)A \(charge_now\)$/)))return`Démarrage de la charge à ${m[1]} A (Charge immédiate)`;
if((m=str.match(/^Adjust to (\d+)A \(charge_now\)$/)))return`Ajustement à ${m[1]} A (Charge immédiate)`;
if((m=str.match(/^Already charging at (\d+)A \(charge_now\)$/)))return`Déjà en charge à ${m[1]} A (Charge immédiate)`;
if((m=str.match(/^Stop — blockout schedule active \((.+)-(.+)\)$/)))return`Arrêt — plage d'interdiction active (${m[1]}-${m[2]})`;
if((m=str.match(/^Stop — scheduled charge target reached \(([\d.]+)% >= ([\d.]+)%\)$/)))return`Arrêt — objectif de charge programmée atteint (${m[1]} % >= ${m[2]} %)`;
if((m=str.match(/^Scheduled charge target reached \(([\d.]+)% >= ([\d.]+)%\)$/)))return`Objectif de charge programmée atteint (${m[1]} % >= ${m[2]} %)`;
if((m=str.match(/^Start charging at (\d+)A \(schedule (.+)-(.+)\)$/)))return`Démarrage à ${m[1]} A (programme ${m[2]}-${m[3]})`;
if((m=str.match(/^Adjust to (\d+)A \(schedule\)$/)))return`Ajustement à ${m[1]} A (programme)`;
if((m=str.match(/^Already charging at (\d+)A \(schedule\)$/)))return`Déjà en charge à ${m[1]} A (programme)`;
if((m=str.match(/^Stop — home battery below minimum SOC \(([\d.]+)% < ([\d.]+)%\)$/)))return`Arrêt — batterie maison sous la réserve minimale (${m[1]} % < ${m[2]} %)`;
if((m=str.match(/^Waiting — home battery below minimum SOC \(([\d.]+)% < ([\d.]+)%\)$/)))return`En attente — batterie maison sous la réserve minimale (${m[1]} % < ${m[2]} %)`;
if((m=str.match(/^Waiting — home battery discharging at ([\d.]+)W \(tolerance ([\d.]+)W\)$/)))return`En attente — batterie maison en décharge de ${m[1]} W (tolérance ${m[2]} W)`;
if((m=str.match(/^Stop — home battery discharging at ([\d.]+)W for (\d+)s \(tolerance ([\d.]+)W\)$/)))return`Arrêt — batterie maison en décharge de ${m[1]} W depuis ${m[2]} s (tolérance ${m[3]} W)`;
if((m=str.match(/^Cooldown active — (\d+)s remaining$/)))return`Délai d'attente actif — ${m[1]} s restantes`;
if((m=str.match(/^Start charging at (\d+)A \(solar tracking\)$/)))return`Démarrage à ${m[1]} A (suivi solaire)`;
if((m=str.match(/^Adjust to (\d+)A \(solar: ([\d.]+)W\)$/)))return`Ajustement à ${m[1]} A (solaire : ${m[2]} W)`;
if((m=str.match(/^Already charging at (\d+)A \(solar: ([\d.]+)W\)$/)))return`Déjà en charge à ${m[1]} A (solaire : ${m[2]} W)`;
if((m=str.match(/^Not charging — excess solar below minimum \(([\d.]+) kW < ([\d.]+) kW\)$/)))return`En pause — surplus solaire sous le seuil minimal (${m[1]} kW < ${m[2]} kW)`;
if((m=str.match(/^Charging limited to (\d+) A by the configured electrical limits$/)))return`Charge limitée à ${m[1]} A par les limites électriques configurées`;
if((m=str.match(/^solar generation below minimum \(([\d.]+) kW < ([\d.]+) kW\)$/)))return`production solaire sous le minimum (${m[1]} kW < ${m[2]} kW)`;
if((m=str.match(/^insufficient solar \(([\d.]+)W\s*(?:→|->)\s*(\d+)A < min (\d+)A\)$/)))return`solaire insuffisant (${m[1]} W → ${m[2]} A < min ${m[3]} A)`;
if((m=str.match(/^Missing WebGL uniform (.+)$/)))return`Uniforme WebGL manquant : ${m[1]}`;
if((m=str.match(/^Tesla service error — try again in a moment \((.*)\)$/)))return`Erreur du service Tesla — réessayez dans un instant (${m[1]})`;
if((m=str.match(/^Tesla returned an unexpected error \((\d+)\)$/)))return`Tesla a renvoyé une erreur inattendue (${m[1]})`;
if((m=str.match(/^setChargeLimit\((\d+)\) rejected by vehicle$/)))return`Réglage de limite (${m[1]} %) refusé par le véhicule`;
if((m=str.match(/^setChargeAmps\((\d+)\) rejected by vehicle$/)))return`Réglage d'intensité (${m[1]} A) refusé par le véhicule`;
if((m=str.match(/^Tesla API error: (.*)$/)))return`Erreur API Tesla : ${m[1]}`;
if((m=str.match(/^Token exchange failed \((\d+)\): (.*)$/)))return`Échec de l'échange de jeton (${m[1]}) : ${m[2]}`;
if((m=str.match(/^Token refresh failed \((\d+)\): (.*)$/)))return`Échec du renouvellement de jeton (${m[1]}) : ${m[2]}`;
if((m=str.match(/^Partner registration failed: Tesla API returned (\d+): (.*)$/)))return`Échec de l'enregistrement partenaire : l'API Tesla a renvoyé ${m[1]} : ${m[2]}`;
if((m=str.match(/^Failed to obtain partner token: Tesla auth returned (\d+): (.*)$/)))return`Impossible d'obtenir le jeton partenaire : Tesla auth a renvoyé ${m[1]} : ${m[2]}`;
if((m=str.match(/^Tesla vehicle_config unavailable \((\d+)\): (.*)$/)))return`Configuration véhicule Tesla indisponible (${m[1]}) : ${m[2]}`;
if((m=str.match(/^Charging history failed: HTTP (\d+) — (.*)$/)))return`Échec de l'historique de charge : HTTP ${m[1]} — ${m[2]}`;
if((m=str.match(/^(Stop|Wait) — vehicle state refresh failed: (.*)$/)))return`${m[1]==="Stop"?"Arrêt":"En attente"} — échec d'actualisation de l'état du véhicule : ${trBackendInner(m[2],depth+1)}`;
if((m=str.match(/^Command not executed — ([^;]+); (.*)$/)))return`Commande non exécutée — ${trBackendInner(m[1],depth+1)} ; ${trBackendInner(m[2],depth+1)}`;
if((m=str.match(/^Discovery endpoint returned (\d+)$/)))return`Le point de terminaison de découverte a renvoyé ${m[1]}`;
if((m=str.match(/^Discovery endpoint unreachable: (.*)$/)))return`Point de terminaison de découverte injoignable : ${m[1]}`;
if((m=str.match(/^Unknown provider: (.*)$/)))return`Fournisseur inconnu : ${m[1]}`;
if((m=str.match(/^[Tt]imed out after (\d+)ms$/)))return`Délai d'attente dépassé après ${m[1]} ms`;
if((m=str.match(/^Invalid value for config key: (.*)$/)))return`Valeur invalide pour le paramètre : ${m[1]}`;
if((m=str.match(/^(.+) binary not found — the tunnel needs it installed\.$/)))return`Binaire ${m[1]} introuvable — il doit être installé pour le tunnel.`;
if((m=str.match(/^(.+) binary not found at "([^"]+)"$/)))return`Binaire ${m[1]} introuvable à « ${m[2]} »`;
if((m=str.match(/^Timed out waiting for (.+) tunnel URL$/)))return`Délai d'attente dépassé pour l'URL du tunnel ${m[1]}`;
if((m=str.match(/^Failed to fetch state for (.+?): (.*)$/)))return`Impossible de récupérer l'état de ${m[1]} : ${trBackendInner(m[2],depth+1)}`;
if((m=str.match(/^No Enphase Envoy found at (.+)$/)))return`Aucun Enphase Envoy trouvé à l'adresse ${m[1]}`;
if((m=str.match(/^Envoy request to https:\/\/(.+?)(\/.*) failed: (.*)$/)))return`Échec de la requête vers l'Envoy (${m[1]}${m[2]}) : ${trBackendInner(m[3],depth+1)}`;
if((m=str.match(/^Envoy (.+?) returned HTTP (\d+)$/)))return`Envoy ${m[1]} a renvoyé HTTP ${m[2]}`;
if((m=str.match(/^Envoy (.+?) returned invalid JSON: (.*)$/)))return`Envoy ${m[1]} a renvoyé un JSON invalide : ${m[2]}`;
if((m=str.match(/^Token request failed: HTTP (\d+) from entrez(?: — (.*))?$/)))return`Échec de demande de jeton : HTTP ${m[1]} depuis entrez${m[2]?` — ${m[2]}`:""}`;
if((m=str.match(/^Enphase login failed: HTTP (\d+) — check email\/password(?: \((.*)\))?$/)))return`Échec de connexion Enphase : HTTP ${m[1]} — vérifiez l'e-mail et le mot de passe${m[2]?` (${m[2]})`:""}`;
if((m=str.match(/^Failed to fetch PV system info: HTTP (\d+)$/)))return`Impossible de récupérer les infos de l'installation PV : HTTP ${m[1]}`;
if((m=str.match(/^Fronius returned HTTP (\d+) for (.+)$/)))return`Fronius a renvoyé HTTP ${m[1]} pour ${m[2]}`;
if((m=str.match(/^Fronius returned HTTP (\d+)$/)))return`Fronius a renvoyé HTTP ${m[1]}`;
if((m=str.match(/^Cannot reach Fronius inverter at (.+)$/)))return`Impossible de joindre l'onduleur Fronius à ${m[1]}`;
if((m=str.match(/^Failed to fetch (.+) from Fronius at (.+)$/)))return`Impossible de récupérer ${m[1]} depuis Fronius (${m[2]})`;
if((m=str.match(/^Fronius Cloud returned HTTP (\d+) for (.+)$/)))return`Fronius Cloud a renvoyé HTTP ${m[1]} pour ${m[2]}`;
if((m=str.match(/^Failed to fetch (.+) from Fronius Cloud$/)))return`Impossible de récupérer ${m[1]} depuis Fronius Cloud`;
if((m=str.match(/^Login failed: HTTP (\d+)$/)))return`Échec de connexion : HTTP ${m[1]}`;
if((m=str.match(/^Token refresh failed: HTTP (\d+)$/)))return`Échec du renouvellement du jeton : HTTP ${m[1]}`;
if((m=str.match(/^Cannot reach Sigenergy at (.+)$/)))return`Impossible de joindre Sigenergy à ${m[1]}`;
if((m=str.match(/^Timed out connecting to Sigenergy at (.+)$/)))return`Délai de connexion dépassé pour Sigenergy à ${m[1]}`;
if((m=str.match(/^Timed out on Modbus (.+)$/)))return`Délai d'attente dépassé sur Modbus ${m[1]}`;
if((m=str.match(/^Invalid (.+) on line (\d+)$/)))return`${m[1]} invalide à la ligne ${m[2]}`;
if((m=str.match(/^Duplicate start_time_epoch (\d+)$/)))return`Horodatage start_time_epoch en double (${m[1]})`;
if((m=str.match(/^Expected (\d+) columns on line (\d+), got (\d+)$/)))return`${m[1]} colonnes attendues à la ligne ${m[2]}, ${m[3]} reçues`;
if((m=str.match(/^(.+) is inconsistent on line (\d+): (.+)$/)))return`${m[1]} incohérent à la ligne ${m[2]} : ${m[3]}`;
if((m=str.match(/^Solar\.web API rate limit persisted after (\d+) attempts: HTTP 429(?: — (.*))?$/)))return`Limite de débit API Solar.web atteinte après ${m[1]} tentatives : HTTP 429${m[2]?` — ${m[2]}`:""}`;
if((m=str.match(/^Solar\.web quota requires waiting (\d+) minutes\. Retry the import later; no early retry was sent\.$/)))return`Le quota Solar.web impose d'attendre ${m[1]} minutes. Réessayez l'importation plus tard ; aucune nouvelle tentative anticipée n'a été envoyée.`;
if((m=str.match(/^Solar\.web login failed: HTTP (\d+)(?: — (.*))?$/)))return`Échec de connexion Solar.web : HTTP ${m[1]}${m[2]?` — ${m[2]}`:""}`;
if((m=str.match(/^Solar\.web aggregate request failed: HTTP (\d+)(?: — (.*))?$/)))return`Échec de la requête d'agrégats Solar.web : HTTP ${m[1]}${m[2]?` — ${m[2]}`:""}`;
if((m=str.match(/^Not charging — (.+)$/)))return`En pause — ${trBackendInner(m[1],depth+1)}`;
if((m=str.match(/^Stop — (.+), grace period expired$/)))return`Arrêt — ${trBackendInner(m[1],depth+1)}, délai de tolérance expiré`;
if((m=str.match(/^Adjust to (\d+)A \(min\) — grace period active \((\d+)s\/(\d+)s\) — (.+)$/)))return`Ajustement à ${m[1]} A (min) — tolérance active (${m[2]}s/${m[3]}s) — ${trBackendInner(m[4],depth+1)}`;
if((m=str.match(/^Grace period active \((\d+)s\/(\d+)s\) — (.+)$/)))return`Délai de tolérance actif (${m[1]}s/${m[2]}s) — ${trBackendInner(m[3],depth+1)}`;
if((m=str.match(/^at (\d+)A from grid — (.+) \(solar\+grid mode\)$/)))return`à ${m[1]} A sur réseau — ${trBackendInner(m[2],depth+1)} (mode solaire+réseau)`;
if((m=str.match(/^Start charging (.+)$/)))return`Démarrage de la charge ${trBackendInner(m[1],depth+1)}`;
if((m=str.match(/^Charging (.+)$/)))return`En charge ${trBackendInner(m[1],depth+1)}`;
if((m=str.match(/^(.+) — automatic start suspended$/)))return`${trBackendInner(m[1],depth+1)} — démarrage automatique suspendu`;
if((m=str.match(/^Stop — (.+) for (\d+)s$/)))return`Arrêt — ${trBackendInner(m[1],depth+1)} depuis ${m[2]} s`;
if((m=str.match(/^Adjust to (\d+)A — (.+) \((\d+)s\/(\d+)s\)$/)))return`Ajustement à ${m[1]} A — ${trBackendInner(m[2],depth+1)} (${m[3]}s/${m[4]}s)`;
if((m=str.match(/^Holding at (\d+)A — (.+) \((\d+)s\/(\d+)s\)$/)))return`Maintien à ${m[1]} A — ${trBackendInner(m[2],depth+1)} (${m[3]}s/${m[4]}s)`;
if((m=str.match(/^Stop — (.+)$/)))return`Arrêt — ${trBackendInner(m[1],depth+1)}`;
if((m=str.match(/^Safety pause: (.+?) had (\d+) start\/stop cycles in (\d+) minutes.*$/s))){const stopFail=/stop/i.test(str.slice(str.indexOf("minutes")))&&/fail/i.test(str.slice(str.indexOf("minutes")))?" L'ordre d'arrêt a échoué.":"";return`Pause de sécurité : ${m[1]} a effectué ${m[2]} cycles démarrage/arrêt en ${m[3]} minutes (risque d'oscillation).${stopFail} Votre interrupteur de charge automatique reste inchangé. Reprise automatique vérifiée après 5 minutes une fois l'arrêt confirmé.`}
return str}
function trBackend(str,lang=currentEvLang){if(!str||typeof str!=="string")return str??"";return lang==="en"?str:trBackendInner(str)}
function Je(e){var n,r;if(!(e instanceof $t))return!1;if(((n=e.data)==null?void 0:n.code)==="UNAUTHORIZED")return!0;const t=e.meta;return((r=t==null?void 0:t.response)==null?void 0:r.status)===401}function ts(e,t){return Je(t)?!1:e<1}function Pe(e){Je(e)&&V.clear()}function ss(){V.invalidateQueries({queryKey:[["config","getAll"]]})}const V=new Tt({defaultOptions:{mutations:{networkMode:"always",retry:false},queries:{staleTime:3e4,retry:ts,refetchOnWindowFocus:!0}},queryCache:new At({onError:Pe}),mutationCache:new zt({onMutate:()=>{if(!navigator.onLine)throw new Error(getEvLang()==="en"?"Offline. Reconnect before trying again.":"Hors ligne. Reconnectez-vous avant de réessayer.")},onError:Pe,onSuccess:ss})});V.setQueryDefaults([["vehicle","list"]],{staleTime:0,refetchOnMount:"always"});const ns=()=>[Pt({condition:e=>e.type==="subscription",true:Bt({url:"/trpc"}),false:It({url:"/trpc"})})],rs=m.createClient({links:ns()}),as={BASE_URL:"/"},ge=as,ne=(ge==null?void 0:ge.BASE_URL).replace(/\/$/,""),et=e=>`${ne}${e}`,is=e=>{const t=ne&&e.startsWith(ne)?e.slice(ne.length):e;return t===""?"/":t},os={"/":"dashboard","/stats":"stats","/schedules":"schedules","/settings":"settings","/dev/vehicle-visual":"vehicleVisualDev"},cs={dashboard:"/",stats:"/stats",schedules:"/schedules",settings:"/settings",simulator:"/",vehicleVisualDev:"/dev/vehicle-visual"};function ls(e){return os[e]??"dashboard"}function tt(e){if(e==="/wizard"||e.startsWith("/wizard/"))return{type:"wizard"};const t=e.match(/^\/setup\/([^/]+)/);return t?{type:"pluginSetup",pluginId:t[1]}:e==="/login"?{type:"login"}:{type:"app",page:ls(e)}}function us(e){switch(e.type){case"app":return cs[e.page];case"wizard":return"/wizard";case"pluginSetup":return`/setup/${e.pluginId}`;case"login":return"/login"}}const we=()=>tt(is(globalThis.location.pathname));let Me=we();const re=new Set,Ne=e=>{Me=e,re.forEach(t=>t())},ds=e=>{globalThis.history.pushState(null,"",et(us(e))),Ne(e)},hs=e=>{globalThis.history.replaceState(null,"",et(e)),Ne(tt(e))};globalThis.addEventListener("popstate",()=>Ne(we()));const ms=e=>(re.size===0&&(Me=we()),re.add(e),()=>re.delete(e));function Ce(){return{route:h.useSyncExternalStore(ms,()=>Me),navigate:ds,replacePath:hs}}const gs="_logo_1uely_1",fs="_artwork_1uely_7",Ie={logo:gs,artwork:fs};function st({alt:e="E.V. Solar",className:t=""}){return s.jsxs("picture",{className:`${Ie.logo} ${t}`,children:[s.jsx("source",{media:"(prefers-color-scheme: dark)",srcSet:"/ev-solar-logo-dark-exact.webp"}),s.jsx("img",{className:Ie.artwork,src:"/ev-solar-logo-exact.webp",alt:e})]})}function ps({onSuccess:e}){const lang=useEvLang(),fr=lang==="fr",[t,n]=h.useState(""),[r,a]=h.useState(""),i=m.auth.login.useMutation({onSuccess:()=>e()}),o=l=>{l.preventDefault(),i.mutate({username:t,password:r})},c=i.error?ys(i.error.message,lang):null;return s.jsxs("form",{onSubmit:o,style:{display:"flex",flexDirection:"column",gap:"1rem"},children:[s.jsxs("div",{style:{display:"flex",flexDirection:"column",gap:"0.375rem"},children:[s.jsx(f,{as:"label",size:"2",weight:"medium",children:fr?"Nom d'utilisateur":"Username"}),s.jsx(ze,{placeholder:fr?"Nom d'utilisateur":"Username",value:t,onChange:l=>n(l.target.value),autoComplete:"username",autoFocus:!0})]}),s.jsxs("div",{style:{display:"flex",flexDirection:"column",gap:"0.375rem"},children:[s.jsx(f,{as:"label",size:"2",weight:"medium",children:fr?"Mot de passe":"Password"}),s.jsx(ze,{type:"password",placeholder:fr?"Mot de passe":"Password",value:r,onChange:l=>a(l.target.value),autoComplete:"current-password"})]}),c&&s.jsx(f,{as:"p",size:"2",color:"red",children:c}),s.jsxs($,{type:"submit",size:"3",disabled:!t||!r||i.isPending,children:[s.jsx(Ue,{size:18}),i.isPending?(fr?"Connexion…":"Signing in..."):(fr?"Se connecter":"Sign in")]})]})}function ys(e,lang=getEvLang()){const fr=lang==="fr";if(e==="invalid_credentials")return fr?"Nom d'utilisateur ou mot de passe incorrect":"Invalid username or password";if(e.startsWith("{"))try{const t=JSON.parse(e);if(t.retryAfter){const sec=Math.ceil(t.retryAfter/1e3);return fr?`Trop de tentatives. Réessayez dans ${sec} secondes.`:`Too many attempts. Try again in ${sec} seconds.`}}catch(t){console.debug("Message is not JSON, using as-is:",t)}return trBackend(e,lang)}function _s(){const lang=useEvLang(),fr=lang==="fr",e=()=>{globalThis.location.href="/auth/oidc/login"};return s.jsxs($,{size:"3",onClick:e,style:{width:"100%"},children:[s.jsx(Ue,{size:18}),fr?"Se connecter via SSO":"Sign in with SSO"]})}const xs="_loginWrapper_1ez0z_1",vs="_loginCard_1ez0z_9",js="_brand_1ez0z_18",bs="_brandLogo_1ez0z_25",Ss="_formWrapper_1ez0z_29",ws="_errorBanner_1ez0z_33",H={loginWrapper:xs,loginCard:vs,brand:js,brandLogo:bs,formWrapper:Ss,errorBanner:ws},Ms={provider_denied:{fr:"L'accès a été refusé par votre fournisseur d'identité",en:"Access was denied by your identity provider"},state_mismatch:{fr:"La session de connexion a expiré — veuillez réessayer",en:"Login session expired — please try again"},token_exchange_failed:{fr:"Échec de l'authentification — veuillez réessayer",en:"Authentication failed — please try again"},provider_unreachable:{fr:"Impossible de joindre votre fournisseur d'identité",en:"Could not reach your identity provider"}};function Ns({authMode:e,onSuccess:t,errorCode:n}){const lang=useEvLang(),r=n?(Ms[n]?Ms[n][lang]:trBackend(n,lang)):null;return s.jsx("div",{className:H.loginWrapper,children:s.jsxs("div",{className:H.loginCard,children:[s.jsx("div",{style:{display:"flex",justifyContent:"flex-end",marginBottom:"0.5rem"},children:s.jsx(EVLangToggle,{})}),s.jsx("div",{className:H.brand,children:s.jsx(st,{className:H.brandLogo})}),r&&s.jsx("div",{className:H.errorBanner,children:s.jsx(f,{as:"p",size:"2",color:"red",children:r})}),s.jsxs("div",{className:H.formWrapper,children:[e==="local"&&s.jsx(ps,{onSuccess:t}),e==="oidc"&&s.jsx(_s,{})]})]})})}const Cs="_spinner_10aiy_1",Es="_spin_10aiy_1",ks="_sm_10aiy_12",Ws="_lg_10aiy_17",$e={spinner:Cs,spin:Es,sm:ks,lg:Ws};function le({size:e="md",className:t}){const n=[$e.spinner,e!=="md"&&$e[e],t].filter(Boolean).join(" ");return s.jsx("span",{className:n})}function Ls(){const lang=useEvLang(),fr=lang==="fr";return s.jsxs("div",{style:{background:"var(--orange-a3)",borderBottom:"1px solid var(--orange-a6)",padding:"8px 16px",display:"flex",alignItems:"center",justifyContent:"center",gap:"8px"},children:[s.jsx(X,{size:16,style:{color:"var(--orange-9)",flexShrink:0}}),s.jsx(f,{size:"2",color:"orange",weight:"medium",children:fr?"L'authentification est désactivée via la variable d'environnement RESET_AUTH":"Authentication is disabled via RESET_AUTH environment variable"})]})}function Ts({children:e}){const{navigate:t}=Ce(),n=m.auth.session.useQuery(void 0,{retry:!1}),r=n.data,a=(r==null?void 0:r.authMode)??"none",i=(r==null?void 0:r.authenticated)!==!1,o=r!=null&&"resetAuthActive"in r&&r.resetAuthActive===!0,c=a==="none"||i,l=h.useMemo(()=>new URLSearchParams(globalThis.location.search).get("error"),[]),u=h.useCallback(()=>{V.invalidateQueries({queryKey:[["auth","session"]]}),t({type:"app",page:"dashboard"})},[t]),d=m.auth.logout.useMutation({onSuccess:()=>{V.clear(),t({type:"login"}),V.invalidateQueries({queryKey:[["auth","session"]]})}}),g=h.useCallback(()=>{d.mutate()},[d]);return n.isPending?s.jsx("div",{style:{display:"flex",alignItems:"center",justifyContent:"center",minHeight:"100vh"},children:s.jsx(le,{size:"lg"})}):c?s.jsxs(s.Fragment,{children:[o&&s.jsx(Ls,{}),e({authMode:a,onLogout:g})]}):s.jsx(Ns,{authMode:a,onSuccess:u,errorCode:l})}function zs(e){const t=h.useRef(e);t.current=e;const[r,a]=h.useState(()=>typeof document==="undefined"||document.visibilityState!=="hidden");h.useEffect(()=>{if(typeof document==="undefined")return;const i=()=>{const o=document.visibilityState!=="hidden";a(o);if(o)t.current.onVehiclesChanged()};return document.addEventListener("visibilitychange",i),()=>document.removeEventListener("visibilitychange",i)},[]);m.subscription.onEvents.useSubscription(void 0,{enabled:r,onData:n=>{switch(n.type){case"energy_update":t.current.onEnergyUpdate(n.data);break;case"vehicle_update":t.current.onVehicleUpdate(n.data);break;case"vehicles_changed":t.current.onVehiclesChanged();break;case"vehicle_error":t.current.onVehicleError(n.data);break;case"controller_status":t.current.onControllerStatus(n.data);break}}})}function nt(e){let t=e;const n=new Set;return{getSnapshot:()=>t,setState(r){r!==t&&(t=r,n.forEach(a=>a()))},subscribe(r){return n.add(r),()=>n.delete(r)}}}const G=nt({}),K={setError(e,t){const n=G.getSnapshot();n[e]!==t&&G.setState({...n,[e]:t})},clearError(e){const t=G.getSnapshot();if(!(e in t))return;const{[e]:n,...r}=t;G.setState(r)},getSnapshot:G.getSnapshot,subscribe:G.subscribe};function As(){return h.useSyncExternalStore(K.subscribe,K.getSnapshot)}const se=nt({}),ye={update(e,t,n,r,a,i){const o=se.getSnapshot(),c=o[e];(c==null?void 0:c.action)===t&&(c==null?void 0:c.detail)===r&&(c==null?void 0:c.reason)===n&&(c==null?void 0:c.targetAmps)===a&&(c==null?void 0:c.checksJson)===i||se.setState({...o,[e]:{action:t,reason:n,detail:r,targetAmps:a,checksJson:i}})},getSnapshot:se.getSnapshot,subscribe:se.subscribe};function Ps(){return h.useSyncExternalStore(ye.subscribe,ye.getSnapshot)}function Is(){const e=m.useUtils();return zs({onEnergyUpdate:t=>{e.energy.realtime.setData(void 0,{timestamp:t.lastUpdated,realtime:{solarProductionW:t.solarProductionW,gridPowerW:t.gridPowerW,homeConsumptionW:t.homeConsumptionW,batteryPowerW:t.batteryPowerW,batterySoc:t.batterySoc,gridVoltageV:t.gridVoltageV,lastUpdated:t.lastUpdated,pollFailed:t.pollFailed,pollError:t.pollError},cumulative:{solarProducedWh:t.solarProducedWh,gridImportedWh:t.gridImportedWh,gridExportedWh:t.gridExportedWh,dailySolarProducedWh:t.dailySolarProducedWh,dailyGridImportWh:t.dailyGridImportWh,dailyGridExportWh:t.dailyGridExportWh}})},onVehicleUpdate:t=>{e.vehicle.list.setData(void 0,n=>n&&{vehicles:n.vehicles.map(r=>r.id===t.vehicleId?{...r,state:t}:r)})},onVehiclesChanged:()=>{e.vehicle.list.invalidate(),e.vehicle.getPlugins.invalidate(),e.plugin.vehicle.invalidate()},onVehicleError:t=>{t.error===null?K.clearError(t.vehicleId):K.setError(t.vehicleId,t.error)},onControllerStatus:t=>{ye.update(t.vehicleId,t.action,t.reason,t.detail,t.targetAmps,t.checksJson)}}),null}const $s="_brand_q8is1_1",Bs="_navLink_q8is1_2",Vs="_navLinkActive_q8is1_3",Ds="_mobileNavLink_q8is1_4",qs="_mobileNavLinkActive_q8is1_5",Fs="_nav_q8is1_2",Rs="_mobileNav_q8is1_4",Os="_layout_q8is1_18",Us="_header_q8is1_24",Hs="_brandLogo_q8is1_46",Gs="_status_q8is1_79",Qs="_main_q8is1_86",Ks="_footer_q8is1_94",Ys="_menuButton_q8is1_113",Zs="_mobileMenu_q8is1_114",Xs="_statusLogout_q8is1_118",Js="_mobileMenuFooter_q8is1_234",C={brand:$s,navLink:Bs,navLinkActive:Vs,mobileNavLink:Ds,mobileNavLinkActive:qs,nav:Fs,mobileNav:Rs,layout:Os,header:Us,brandLogo:Hs,status:Gs,main:Qs,footer:Ks,menuButton:Ys,mobileMenu:Zs,statusLogout:Xs,mobileMenuFooter:Js},rt=[{page:"dashboard",fr:"Accueil",en:"Home",icon:Dt},{page:"stats",fr:"Stats",en:"Stats",icon:qt},{page:"schedules",fr:"Programmes",en:"Schedules",icon:Ft},{page:"settings",fr:"Réglages",en:"Settings",icon:He}],en="https://github.com/samlegs31/ChargeHA",tn="https://github.com/samlegs31/ChargeHA/blob/main/LICENSE";function sn({activePage:e,authMode:t,onLogout:n,handleNavigate:r}){const lang=useEvLang(),fr=lang==="fr";return s.jsxs("div",{id:"mobile-navigation",className:C.mobileMenu,children:[s.jsx("nav",{className:C.mobileNav,children:rt.map(({page:a,fr:frL,en:enL,icon:o})=>s.jsxs("button",{type:"button","aria-current":e===a?"page":void 0,className:e===a?C.mobileNavLinkActive:C.mobileNavLink,onClick:()=>r(a),children:[s.jsx(o,{size:16}),evT(frL,enL,lang)]},a))}),t&&t!=="none"&&n&&s.jsxs("div",{className:C.mobileMenuFooter,children:[s.jsx(Oe,{content:fr?"Se déconnecter":"Log out",children:s.jsx(pe,{size:"1",variant:"ghost",color:"gray",onClick:n,"aria-label":fr?"Se déconnecter":"Log out",children:s.jsx(Ge,{size:14})})}),s.jsx(f,{size:"2",color:"gray",children:fr?"Déconnexion":"Log out"})]})]})}// Uses the React, Radix and icon bindings in the current entry bundle.
function EVAppLayout({ children, activePage, onNavigate, authMode, onLogout }) {
  const lang = useEvLang();
  const fr = lang === "fr";
  const tabs = rt.map(({ page, fr: frLabel, en: enLabel, icon }) =>
    s.jsxs("button", {
      type: "button",
      "aria-current": activePage === page ? "page" : undefined,
      className: activePage === page ? C.navLinkActive : C.navLink,
      onClick: () => onNavigate(page),
      children: [
        s.jsx(icon, {
          size: 21,
          strokeWidth: 1.8,
          "aria-hidden": "true",
          className: "ev-tab-icon",
        }),
        s.jsx("span", { children: evT(frLabel, enLabel, lang) }),
      ],
    }, page)
  );
  return s.jsxs("div", {
    className: C.layout + " ev-app",
    children: [
      s.jsxs("header", {
        className: C.header,
        children: [
          s.jsx("button", {
            type: "button",
            className: C.brand,
            onClick: () => onNavigate("dashboard"),
            "aria-label": "E.V. Solar",
            children: s.jsx(st, { className: C.brandLogo, alt: "" }),
          }),
          s.jsx("nav", {
            className: C.nav + " ev-desktop-navigation",
            "aria-label": fr ? "Navigation principale" : "Main navigation",
            children: tabs,
          }),
          s.jsxs("div", {
            className: C.status + " ev-account ev-header-actions",
            children: [
              s.jsx(EVLangToggle, {}),
              authMode && authMode !== "none" && onLogout &&
              s.jsx(Oe, {
                content: fr ? "Se déconnecter" : "Log out",
                children: s.jsx(pe, {
                  size: "2",
                  variant: "ghost",
                  color: "gray",
                  onClick: onLogout,
                  "aria-label": fr ? "Se déconnecter" : "Log out",
                  className: "ev-account-button",
                  children: s.jsx(Ge, { size: 20 }),
                }),
              }),
            ],
          }),
        ],
      }),
      s.jsx("main", { className: C.main, "data-page": activePage, children }),
      s.jsx("footer", {
        className: C.footer,
        children: s.jsxs(f, {
          size: "1",
          color: "gray",
          children: [
            "E.V. Solar · ",
            s.jsx("a", {
              href: en,
              target: "_blank",
              rel: "noreferrer",
              children: fr ? "Code source" : "Source code",
            }),
            " · ",
            s.jsx("a", {
              href: tn,
              target: "_blank",
              rel: "noreferrer",
              children: "AGPL-3.0",
            }),
            fr ? " · Fourni sans garantie" : " · Provided without warranty",
          ],
        }),
      }),
      s.jsx("nav", {
        className: "ev-navigation",
        "aria-label": fr ? "Navigation principale" : "Main navigation",
        children: tabs,
      }),
    ],
  });
}

const rn=h.lazy(()=>R(()=>import("./TeslaVehicleVisualDev-C6RS3WTw.js"),__vite__mapDeps([0,1,2,3,4,5,6,7])).then(e=>({default:e.TeslaVehicleVisualDev}))),an={"vehicle-visual":rn},on="_overlay_1xlko_1",cn="_modal_1xlko_12",ln="_header_1xlko_24",un="_icon_1xlko_32",dn="_title_1xlko_37",hn="_closeButton_1xlko_44",mn="_message_1xlko_58",gn="_stack_1xlko_66",fn="_actions_1xlko_80",pn="_retryButton_1xlko_88",yn="_dismissButton_1xlko_103",z={overlay:on,modal:cn,header:ln,icon:un,title:dn,closeButton:hn,message:mn,stack:gn,actions:fn,retryButton:pn,dismissButton:yn};function EVErrorBoundaryModal({error:t,errorInfo:n,label:r,onDismiss:d,onRetry:y}){const lang=useEvLang(),fr=lang==="fr";return s.jsx("div",{className:z.overlay,children:s.jsxs("div",{className:z.modal,children:[s.jsxs("div",{className:z.header,children:[s.jsx("span",{className:z.icon,children:"⚠"}),s.jsx("span",{className:z.title,children:r?(fr?`Erreur dans ${r}`:`Error in ${r}`):(fr?"Une erreur s'est produite":"Something went wrong")}),s.jsx("button",{type:"button",className:z.closeButton,onClick:d,"aria-label":fr?"Fermer l'erreur":"Dismiss error",children:"✕"})]}),s.jsx("div",{className:z.message,children:trBackend(t.message,lang)}),(n==null?void 0:n.componentStack)&&s.jsx("pre",{className:z.stack,children:n.componentStack.trim()}),s.jsxs("div",{className:z.actions,children:[s.jsx("button",{type:"button",className:z.retryButton,onClick:y,children:fr?"Réessayer":"Try again"}),s.jsx("button",{type:"button",className:z.dismissButton,onClick:d,children:fr?"Fermer":"Dismiss"})]})]})})}class _n extends h.Component{constructor(){super(...arguments),this.state={error:null,errorInfo:null},this.handleDismiss=()=>{this.setState({error:null,errorInfo:null})},this.handleRetry=()=>{this.setState({error:null,errorInfo:null})}}static getDerivedStateFromError(t){return{error:t}}componentDidCatch(t,n){this.setState({errorInfo:n}),console.error(`[ErrorBoundary${this.props.label?`: ${this.props.label}`:""}]`,t,n)}render(){const{error:t,errorInfo:n}=this.state,{label:r}=this.props;return s.jsxs(s.Fragment,{children:[this.props.children,t&&s.jsx(EVErrorBoundaryModal,{error:t,errorInfo:n,label:r,onDismiss:this.handleDismiss,onRetry:this.handleRetry})]})}}function Ee(){return m.energy.realtime.useQuery(void 0,{select:t=>({realtime:t.realtime,cumulative:t.cumulative,lastUpdated:new Date(t.timestamp)})})}const at=h.createContext(null);let xn=0;const vn={error:6e3,success:3e3,info:4e3};function jn({children:e}){const[t,n]=h.useState([]),r=h.useCallback(i=>{n(o=>o.filter(c=>c.id!==i))},[]),a=h.useCallback((i,o="error")=>{const c=xn++;n(l=>[...l,{id:c,message:i,type:o}]),setTimeout(()=>r(c),vn[o])},[r]);return s.jsx(at.Provider,{value:{toasts:t,addToast:a,removeToast:r},children:e})}function O(){const e=h.useContext(at);if(!e)throw new Error("useToast must be used within a ToastProvider");return e}function J(e){return Math.abs(e)>=1e3?`${(e/1e3).toFixed(1)} kW`:`${Math.round(e)} W`}function Bo(e){return Math.abs(e)>=1e3?`${(e/1e3).toFixed(1)} kWh`:`${Math.round(e)} Wh`}function bn(e){return e===0?12:e>12?e-12:e}function Vo(e,lang=getEvLang()){const[t,n]=e.split(":").map(Number);if(lang==="fr")return`${String(t).padStart(2,"0")}:${String(n).padStart(2,"0")}`;const r=t>=12?"PM":"AM";return`${bn(t)}:${String(n).padStart(2,"0")} ${r}`}const Sn={mon:{fr:"Lun",en:"Mon"},tue:{fr:"Mar",en:"Tue"},wed:{fr:"Mer",en:"Wed"},thu:{fr:"Jeu",en:"Thu"},fri:{fr:"Ven",en:"Fri"},sat:{fr:"Sam",en:"Sat"},sun:{fr:"Dim",en:"Sun"}},wn=["mon","tue","wed","thu","fri","sat","sun"],Mn=["mon","tue","wed","thu","fri"],Nn=["sat","sun"];function Do(e,lang=getEvLang()){const fr=lang==="fr",t=wn.filter(n=>e.includes(n));return t.length===7?(fr?"Tous les jours":"Every Day"):t.length===5&&Mn.every(n=>t.includes(n))?(fr?"Jours ouvrés":"Weekdays"):t.length===2&&Nn.every(n=>t.includes(n))?(fr?"Week-end":"Weekends"):t.map(n=>Sn[n][fr?"fr":"en"]).join(", ")}function qo(e,t){const n=e/100;return`${t}${n.toFixed(2)}`}function Fo(e,t){const n=Math.round(e*100)/100;return e===n?`${t}${e.toFixed(2)}`:`${t}${e.toFixed(4)}`}function Cn(e,lang=getEvLang()){const fr=lang==="fr",t=Math.max(0,Math.round((Date.now()-e.getTime())/1e3));if(t<60)return fr?`il y a ${t} s`:`${t}s ago`;const n=Math.floor(t/60);return n<60?(fr?`il y a ${n} min`:`${n}m ago`):(fr?`il y a ${Math.floor(n/60)} h`:`${Math.floor(n/60)}h ago`)}function En({setPending:e,updateCacheState:t}){const n=m.useUtils(),{addToast:r}=O();return m.vehicle.command.useMutation({onMutate:({vehicleId:a})=>e(a,"start"),onSuccess:(a,{vehicleId:i})=>{a.state&&t(i,a.state),n.vehicle.list.invalidate()},onError:a=>{const l=getEvLang();r(l==="fr"?`Échec du démarrage de la charge : ${trBackend(a.message,l)}`:`Failed to start charging: ${a.message}`,"error")},onSettled:(a,i,o)=>{o&&e(o.vehicleId,!1)}})}function kn({setPending:e,updateCacheState:t}){const n=m.useUtils(),{addToast:r}=O();return m.vehicle.command.useMutation({onMutate:({vehicleId:a})=>e(a,"stop"),onSuccess:(a,{vehicleId:i})=>{a.state&&t(i,a.state),n.vehicle.list.invalidate()},onError:a=>{const l=getEvLang();r(l==="fr"?`Échec de l'arrêt de la charge : ${trBackend(a.message,l)}`:`Failed to stop charging: ${a.message}`,"error")},onSettled:(a,i,o)=>{o&&e(o.vehicleId,!1)}})}function Wn({setPending:e,updateCacheState:t}){const{addToast:n}=O();return m.vehicle.setAmps.useMutation({onMutate:({vehicleId:r})=>e(r,"amps"),onSuccess:(r,{vehicleId:a})=>{r.state&&t(a,r.state)},onError:r=>{const l=getEvLang();n(l==="fr"?`Échec du réglage d'intensité : ${trBackend(r.message,l)}`:`Failed to set amps: ${r.message}`,"error")},onSettled:(r,a,i)=>{i&&e(i.vehicleId,!1)}})}function Ln({setPending:e}){const t=m.useUtils(),{addToast:n}=O();return m.vehicle.setMode.useMutation({onMutate:({vehicleId:r,mode:a})=>e(r,`mode:${a}`),onSuccess:(r,{vehicleId:a,mode:i})=>{t.vehicle.list.setData(void 0,o=>o&&{vehicles:o.vehicles.map(c=>c.id===a?{...c,mode:i}:c)})},onError:r=>{const l=getEvLang();n(l==="fr"?`Échec du changement de mode : ${trBackend(r.message,l)}`:`Failed to change mode: ${r.message}`,"error")},onSettled:(r,a,i)=>{i&&e(i.vehicleId,!1)}})}// Synchronous per-vehicle barrier: React rendering alone cannot prevent two clicks.
function Tn({ utils, startMutation, stopMutation, ampsMutation, modeMutation }) {
  const pending = h.useRef(new Set());
  const invoke = async (mutation, input) => {
    if (pending.current.has(input.vehicleId)) return;
    pending.current.add(input.vehicleId);
    try { await mutation.mutateAsync(input); }
    catch (error) { console.error("Vehicle command failed:", error.message); }
    finally { pending.current.delete(input.vehicleId); }
  };
  return {
    startCharging: vehicleId => invoke(startMutation, { vehicleId, command: "start" }),
    stopCharging: vehicleId => invoke(stopMutation, { vehicleId, command: "stop" }),
    setAmps: (vehicleId, amps) => invoke(ampsMutation, { vehicleId, amps }),
    changeMode: (vehicleId, mode) => invoke(modeMutation, { vehicleId, mode }),
    refreshVehicles: () => utils.vehicle.list.invalidate(),
  };
}

function it(){const e=m.useUtils(),[t,n]=h.useState({}),r=As(),a=(w,T)=>{n(v=>({...v,[w]:T}))},i=(w,T)=>{e.vehicle.list.setData(void 0,v=>v&&{vehicles:v.vehicles.map(L=>L.id===w?{...L,state:T}:L)})},{data:o,isLoading:c,error:l}=m.vehicle.list.useQuery(void 0,{select:w=>w.vehicles}),u=o??[];h.useEffect(()=>{u.forEach(w=>{w.lastError&&K.setError(w.id,w.lastError)})},[u]);const d=(l==null?void 0:l.message)??null,g={setPending:a,updateCacheState:i},y=En(g),b=kn(g),j=Wn(g),M=Ln({setPending:a}),S=h.useMemo(()=>Object.fromEntries((u??[]).map(w=>[w.id,t[w.id]??!1])),[u,t]),{startCharging:W,stopCharging:E,setAmps:N,changeMode:P,refreshVehicles:k}=Tn({utils:e,startMutation:y,stopMutation:b,ampsMutation:j,modeMutation:M});return{vehicles:u,loading:c,error:d,commandPending:S,vehicleErrors:r,startCharging:W,stopCharging:E,setAmps:N,changeMode:P,refreshVehicles:k}}function U({size:e=32,style:t,...n}){return s.jsxs("svg",{viewBox:"0 0 64 32",width:e,height:Math.round(e*.5),fill:"none",stroke:"currentColor",strokeWidth:"2.2",strokeLinecap:"round",strokeLinejoin:"round",style:{flexShrink:0,...t},"data-testid":"vehicle-silhouette-icon",...n,children:[s.jsx("path",{d:"M4 22.5c.7-3.4 3.2-5.6 7.1-6.2l7.2-1.1 6.6-6.1C26.4 7.7 28.4 7 30.5 7h8.7c2.7 0 5.3.9 7.3 2.6l7.2 5.9 3.5.9c2.1.6 3.5 2.4 3.5 4.6v2.4h-4.4",fill:"currentColor",fillOpacity:"0.1"}),s.jsx("path",{d:"M18.3 15.2h32.1",opacity:"0.8"}),s.jsx("path",{d:"m25 9.1-4.6 6.1M29.4 8.4l1.3 6.8M40.1 8.3l7.5 6.9",opacity:"0.72"}),s.jsx("path",{d:"M9.5 22.5H6.3M27.1 22.5h17.8"}),s.jsx("path",{d:"M55.9 17.3h2.6",strokeWidth:"2.8"}),s.jsx("circle",{cx:"18.2",cy:"22.7",r:"5.1",fill:"currentColor",fillOpacity:"0.1"}),s.jsx("circle",{cx:"18.2",cy:"22.7",r:"1.7"}),s.jsx("circle",{cx:"50.5",cy:"22.7",r:"5.1",fill:"currentColor",fillOpacity:"0.1"}),s.jsx("circle",{cx:"50.5",cy:"22.7",r:"1.7"})]})}const zn="_shell_pgtqh_1",An="_flowHeader_pgtqh_15",Pn="_flowEyebrow_pgtqh_24",In="_flowSummary_pgtqh_33",$n="_liveSignal_pgtqh_41",Bn="_vehicleFlows_pgtqh_81",Vn="_vehicleFlow_pgtqh_81",Dn="_vehicleNode_pgtqh_98",qn="_vehicleIcon_pgtqh_116",Fn="_vehicleText_pgtqh_147",Rn="_vehicleName_pgtqh_151",On="_vehicleValue_pgtqh_161",Un="_energyBus_pgtqh_171",Hn="_energyBusTrack_pgtqh_179",Gn="_energyBusStream_pgtqh_196",Qn="_energyBead_pgtqh_219",Kn="_endpoints_pgtqh_269",Yn="_withBattery_pgtqh_275",Zn="_withoutBattery_pgtqh_278",Xn="_endpoint_pgtqh_269",Jn="_flowBranch_pgtqh_291",er="_flowTrack_pgtqh_301",tr="_flowActive_pgtqh_313",sr="_branchBead_pgtqh_319",nr="_node_pgtqh_370",rr="_iconBadge_pgtqh_398",ar="_active_pgtqh_428",ir="_idle_pgtqh_433",or="_nodeLabel_pgtqh_437",cr="_nodeValue_pgtqh_444",lr="_nodeMeta_pgtqh_453",ur="_batteryGlyph_pgtqh_463",dr="_batteryGlyphFill_pgtqh_488",p={shell:zn,flowHeader:An,flowEyebrow:Pn,flowSummary:In,liveSignal:$n,vehicleFlows:Bn,vehicleFlow:Vn,vehicleNode:Dn,vehicleIcon:qn,vehicleText:Fn,vehicleName:Rn,vehicleValue:On,energyBus:Un,energyBusTrack:Hn,energyBusStream:Gn,energyBead:Qn,endpoints:Kn,withBattery:Yn,withoutBattery:Zn,endpoint:Xn,flowBranch:Jn,flowTrack:er,flowActive:tr,branchBead:sr,node:nr,iconBadge:rr,active:ar,idle:ir,nodeLabel:or,nodeValue:cr,nodeMeta:lr,batteryGlyph:ur,batteryGlyphFill:dr},A=25,Y=6e3,Q=12e3;function ot(e){const t=Math.abs(e)/1e3;return Math.min(2.8,Math.max(1.1,2.9-t*.18))}function ct(e,t){const n=Math.min(1,Math.abs(e)/t);return Math.round((7+n*6)*10)/10}function ae(e,t){return Math.round(Math.min(1,Math.abs(e)/t)*360)}function Z(e){switch(e){case"solar":return"var(--color-solar)";case"battery":return"var(--color-battery)";case"grid":return"var(--color-grid-import)";default:return"var(--gray-7)"}}function hr(e,t,n){const a=[{source:"solar",powerW:Math.max(0,e)},{source:"battery",powerW:Math.max(0,t)},{source:"grid",powerW:Math.max(0,n)}].reduce((i,o)=>o.powerW>i.powerW?o:i);return a.powerW>=A?a:{source:"idle",powerW:0}}function mr({source:e,routes:t}){return s.jsxs("div",{className:p.energyBus,"data-testid":"energy-bus","data-source":e,"data-route-count":t.length,"aria-hidden":"true",children:[s.jsx("span",{className:p.energyBusTrack,"data-testid":"energy-bus-track"}),t.map(n=>{const r=n.endPct>n.startPct,a=Math.min(n.startPct,n.endPct),i=Math.abs(n.endPct-n.startPct),o=Math.max(1.45,ot(n.powerW));return s.jsx("span",{className:p.energyBusStream,"data-testid":`energy-bus-${n.id}`,"data-motion":r?"forward":"reverse","data-bead-count":"1",style:{"--route-color":n.color,"--route-left":`${a}%`,"--route-width":`${i}%`,"--bus-duration":`${o}s`,"--bus-bead-size":`${ct(n.powerW,n.limitW)}px`},children:s.jsx("span",{className:p.energyBead})},n.id)})]})}function ie(e,t,n,r){return r.reduce((a,i)=>{const o=a.transfers.filter(u=>u.destination===t).reduce((u,d)=>u+d.powerW,0),c=Math.max(0,n-o),l=Math.min(c,a.available[i]);return l<A?a:{available:{...a.available,[i]:Math.max(0,a.available[i]-l)},transfers:[...a.transfers,{source:i,destination:t,powerW:l}]}},e)}function gr(e,t){const n=`vehicle:${t.id}`,a=[{source:"solar",powerW:Math.max(0,t.solarW)},{source:"battery",powerW:Math.max(0,t.batteryW??0)},{source:"grid",powerW:Math.max(0,t.gridW)}].reduce((i,o)=>o.powerW<A?i:{available:{...i.available,[o.source]:Math.max(0,i.available[o.source]-o.powerW)},transfers:[...i.transfers,{source:o.source,destination:n,powerW:o.powerW}]},e);return ie(a,n,t.chargePowerW,["solar","battery","grid"])}function fr({solarW:e,batteryW:t,gridW:n,homeW:r,vehicles:a}){const i={available:{solar:Math.max(0,e),battery:Math.max(0,t),grid:Math.max(0,n)},transfers:[]},o=a.reduce(gr,i),c=ie(o,"home",r,["solar","battery","grid"]),l=ie(c,"battery",Math.max(0,-t),["solar","grid"]);return ie(l,"grid",Math.max(0,-n),["solar","battery"]).transfers}function _e(e,t){return e.filter(t).reduce((n,r)=>n+r.powerW,0)}function ee(e,t){return e.filter(t).reduce((n,r)=>{const a=n.find(i=>i.source===r.source);return a?n.map(i=>i===a?{...i,powerW:i.powerW+r.powerW}:i):[...n,{source:r.source,powerW:r.powerW}]},[])}function lt(e){return e.reduce((t,n)=>!t||n.powerW>t.powerW?n:t,null)}function pr(e,t,n){const r=e?{solar:12.5,battery:37.5,home:62.5,grid:87.5}:{solar:16.67,battery:50,home:50,grid:83.33},a=new Map(n.map((c,l)=>[`vehicle:${c.id}`,n.length===1?50:50+(l-(n.length-1)/2)*25])),i=c=>c.startsWith("vehicle:")?a.get(c)??50:c==="battery"?r.battery:c==="grid"?r.grid:r.home;return t.reduce((c,l)=>{const u=c.find(d=>d.source===l.source&&d.destination===l.destination);return u?c.map(d=>d===u?{...d,powerW:d.powerW+l.powerW}:d):[...c,l]},[]).map(c=>{const l=r[c.source],u=i(c.destination),d=c.destination.replace(":","-");return{id:`${c.source}-to-${d}`,color:Z(c.source),startPct:l,endPct:u,powerW:c.powerW,limitW:c.source==="grid"?Q:Y}}).filter(c=>c.startPct!==c.endPct)}function te({testId:e,direction:t,role:n,limitW:r,streams:a}){const i=a.filter(l=>l.powerW>=A),o=lt(i),c=i.length>0;return s.jsxs("div",{className:`${p.flowBranch} ${c?p.flowActive:p.flowIdle}`,"data-testid":e,"data-direction":t,"data-role":n,"data-active":c,"data-bead-count":i.length,"data-sources":i.map(l=>l.source).join(" "),style:{"--branch-color":o?Z(o.source):"var(--gray-7)"},"aria-hidden":"true",children:[s.jsx("span",{className:p.flowTrack}),i.map((l,u)=>{const d=ot(l.powerW);return s.jsx("span",{className:p.branchBead,"data-source":l.source,style:{"--bead-color":Z(l.source),"--branch-duration":`${d}s`,"--branch-delay":`${-u*d/i.length}s`,"--branch-bead-size":`${ct(l.powerW,r)}px`,"--branch-lane":`${(u-(i.length-1)/2)*5}px`}},l.source)})]})}function he({testId:e,icon:t,label:n,value:r,tone:a,role:i,active:o,powerW:c,limitW:l,children:u}){return s.jsxs("div",{className:`${p.node} ${o?p.active:p.idle}`,"data-testid":e,"data-tone":a,"data-role":i,style:{"--node-progress":`${ae(c,l)}deg`},children:[s.jsx("div",{className:p.iconBadge,"aria-hidden":"true",children:t}),s.jsx("div",{className:p.nodeLabel,children:n}),s.jsx("div",{className:p.nodeValue,children:r}),u]})}function yr({vehicle:e,loading:t,streams:n}){const r=e.chargePowerW>=A,a=Math.max(1,n.reduce((g,y)=>g+y.powerW,0)),i=g=>{var y;return((y=n.find(b=>b.source===g))==null?void 0:y.powerW)??0},o=ae(i("solar"),a),c=o+ae(i("battery"),a),l=c+ae(i("grid"),a),u=lt(n),d=u?Z(u.source):"var(--gray-8)";return s.jsxs("div",{className:p.vehicleFlow,children:[s.jsxs("div",{className:`${p.vehicleNode} ${r?p.active:p.idle}`,"data-testid":`vehicle-node-${e.id}`,"data-role":r?"destination":"idle","data-sources":n.map(g=>g.source).join(" "),style:{"--vehicle-energy-color":d},children:[s.jsx("div",{className:p.vehicleIcon,"aria-hidden":"true",style:{"--vehicle-solar-stop":`${o}deg`,"--vehicle-battery-stop":`${c}deg`,"--vehicle-grid-stop":`${l}deg`},children:s.jsx(U,{size:42})}),s.jsxs("div",{className:p.vehicleText,children:[s.jsx("div",{className:p.vehicleName,children:e.name}),s.jsx("div",{className:p.vehicleValue,children:t?"---":J(e.chargePowerW)})]})]}),s.jsx(te,{testId:`flow-vehicle-${e.id}`,direction:"up",role:r?"destination":"idle",limitW:Q,streams:n})]})}function _r(e){return e==null?"unknown":e<25?"low":e<75?"medium":"high"}function xr({soc:e,charging:t}){const n=e==null?0:Math.min(100,Math.max(0,Math.round(e)));return s.jsx("span",{className:p.batteryGlyph,"data-testid":"home-battery-icon","data-fill":n,"data-level":_r(e),"data-charging":t,style:{"--battery-fill":`${n}%`},children:s.jsx("span",{className:p.batteryGlyphFill})})}function vr(e,lang=getEvLang()){const sep=lang==="fr"?" et ":" and ";return e.length<2?e[0]??(lang==="fr"?"maison":"home"):`${e.slice(0,-1).join(", ")}${sep}${e.at(-1)}`}function jr(e){return["solar","battery","grid"].reduce((n,r)=>{const a=_e(e,o=>o.source===r),i=_e(e,o=>o.source===n);return a>i?r:n},"solar")}function br(e,lang=getEvLang()){if(lang==="fr")return e.startsWith("vehicle:")?"voiture":({home:"maison",battery:"batterie",grid:"réseau"}[e]??e);return e.startsWith("vehicle:")?"car":e}function Sr(e,t,lang=getEvLang()){const fr=lang==="fr";if(e)return fr?"Connexion aux données d'énergie…":"Connecting to live energy";const n=jr(t),r=t.filter(o=>o.source===n).map(o=>br(o.destination,lang)),a=[...new Set(r)];if(a.length===0)return fr?"Énergie équilibrée":"Energy is balanced";return fr?`${{solar:"Solaire",battery:"Batterie",grid:"Réseau"}[n]} → ${vr(a,lang)}`:`${{solar:"Solar",battery:"Battery",grid:"Grid"}[n]} is flowing to ${vr(a,lang)}`}function wr(e,t){return e?"destination":t?"source":"idle"}function Mr(e,t,lang=getEvLang()){const fr=lang==="fr";return e?(fr?"En charge":"Charging"):t?(fr?"Décharge":"Discharging"):(fr?"Inactif":"Idle")}function Nr(e,t){return e?"source":t?"destination":"idle"}function Cr({solarW:e,loading:t,transfers:n}){const lang=useEvLang(),fr=lang==="fr",r=ee(n,i=>i.source==="solar"),a=e>=A;return s.jsxs("div",{className:p.endpoint,children:[s.jsx(te,{testId:"flow-solar",direction:"up",role:a?"source":"idle",limitW:Y,streams:r}),s.jsx(he,{testId:"node-solar",icon:s.jsx(be,{size:28}),label:fr?"Solaire":"Solar",value:t?"---":J(e),tone:"solar",role:a?"source":"idle",active:a,powerW:e,limitW:Y})]})}function Er({data:e,batteryW:t,loading:n,transfers:r}){const lang=useEvLang(),fr=lang==="fr",a=t<-A,i=t>A,o=wr(a,i),c=ee(r,l=>a?l.destination==="battery":l.source==="battery");return s.jsxs("div",{className:p.endpoint,children:[s.jsx(te,{testId:"flow-battery",direction:a?"down":"up",role:o,limitW:Y,streams:c}),s.jsx(he,{testId:"node-battery",icon:s.jsx(xr,{soc:(e==null?void 0:e.batterySoc)??null,charging:a}),label:fr?"Batterie":"Battery",value:n?"---":J(Math.abs(t)),tone:"battery",role:o,active:a||i,powerW:t,limitW:Y,children:!n&&(e==null?void 0:e.batterySoc)!=null&&s.jsxs("div",{className:p.nodeMeta,children:[Math.round(e.batterySoc),"% · ",Mr(a,i,lang)]})})]})}function kr({homeW:e,loading:t,transfers:n}){const lang=useEvLang(),fr=lang==="fr",r=ee(n,i=>i.destination==="home"),a=_e(n,i=>i.destination==="home")>=A;return s.jsxs("div",{className:p.endpoint,children:[s.jsx(te,{testId:"flow-home",direction:"down",role:a?"destination":"idle",limitW:Q,streams:r}),s.jsx(he,{testId:"node-home",icon:s.jsx(Ot,{size:28}),label:fr?"Maison":"Home",value:t?"---":J(e),tone:"home",role:a?"destination":"idle",active:a,powerW:e,limitW:Q})]})}function Wr({gridW:e,loading:t,transfers:n}){const lang=useEvLang(),fr=lang==="fr",r=e>A,a=e<-A,i=Nr(r,a),o=ee(n,c=>r?c.source==="grid":c.destination==="grid");return s.jsxs("div",{className:p.endpoint,children:[s.jsx(te,{testId:"flow-grid",direction:a?"down":"up",role:i,limitW:Q,streams:o}),s.jsx(he,{testId:"node-grid",icon:s.jsx(Se,{size:28}),label:fr?"Réseau":"Grid",value:t?"---":J(Math.abs(e)),tone:a?"grid-export":"grid-import",role:i,active:r||a,powerW:e,limitW:Q,children:!t&&(r||a)&&s.jsx("div",{className:p.nodeMeta,children:a?(fr?"Injection":"Export"):(fr?"Import":"Import")})})]})}function Lr({data:e,solarW:t,batteryW:n,homeW:r,gridW:a,hasBattery:i,loading:o,transfers:c}){return s.jsxs("div",{className:`${p.endpoints} ${i?p.withBattery:p.withoutBattery}`,children:[s.jsx(Cr,{solarW:t,loading:o,transfers:c}),i&&s.jsx(Er,{data:e,batteryW:n,loading:o,transfers:c}),s.jsx(kr,{homeW:r,loading:o,transfers:c}),s.jsx(Wr,{gridW:a,loading:o,transfers:c})]})}function Tr({vehicles:e,loading:t,transfers:n}){return e.length===0?null:s.jsx("div",{className:p.vehicleFlows,children:e.map(r=>s.jsx(yr,{vehicle:r,loading:t,streams:ee(n,a=>a.destination===`vehicle:${r.id}`)},r.id))})}function zr({data:e,loading:t=!1,chargingVehicles:n=[]}){const lang=useEvLang(),isFr=lang==="fr",age=Date.now()-Date.parse(e?.lastUpdated);const unavailable=!e||e.pollFailed||!Number.isFinite(age)||age>=120000||age< -60000||![e.solarProductionW,e.homeConsumptionW,e.gridPowerW].every(Number.isFinite);if(unavailable){e=null;n=[];}const waiting=t;t=t||unavailable;const r=(e==null?void 0:e.solarProductionW)??0,a=(e==null?void 0:e.batteryPowerW)??0,i=(e==null?void 0:e.gridPowerW)??0,o=n.reduce((g,y)=>g+y.chargePowerW,0),c=Math.max(0,((e==null?void 0:e.homeConsumptionW)??0)-o),l=(e==null?void 0:e.batteryPowerW)!==null&&(e==null?void 0:e.batteryPowerW)!==void 0,u=hr(r,a,i),d=t?[]:fr({solarW:r,batteryW:a,gridW:i,homeW:c,vehicles:n});return s.jsxs("section",{className:p.shell,"data-testid":"energy-flow","data-source":u.source,style:{"--flow-color":Z(u.source)},"aria-label":unavailable?(isFr?"Données d'énergie indisponibles":"Energy data unavailable"):(isFr?"Flux d'énergie en direct":"Live energy flow"),children:[s.jsxs("header",{className:p.flowHeader,children:[s.jsxs("div",{children:[s.jsx("div",{className:p.flowEyebrow,children:isFr?"Énergie en direct":"Energy now"}),s.jsx("div",{className:p.flowSummary,"data-testid":"flow-summary","aria-live":"polite",children:unavailable&&!waiting?(isFr?"Données d'énergie indisponibles":"Energy data unavailable"):Sr(t,d,lang)})]}),s.jsxs("div",{className:p.liveSignal,"data-active":u.source!=="idle",children:[s.jsx("span",{"aria-hidden":"true"}),(t?(isFr?"Indisponible":"Unavailable"):(isFr?"En direct":"Live"))]})]}),s.jsx(Tr,{vehicles:n,loading:t,transfers:d}),s.jsx(mr,{source:u.source,routes:pr(l,d,n)}),s.jsx(Lr,{data:e,solarW:r,batteryW:a,homeW:c,gridW:i,hasBattery:l,loading:t,transfers:d})]})}function Ar(e,t,n,r){const i=u=>u*Math.PI/180,o=i(n-e),c=i(r-t),l=Math.sin(o/2)**2+Math.cos(i(e))*Math.cos(i(n))*Math.sin(c/2)**2;return 6371e3*2*Math.atan2(Math.sqrt(l),Math.sqrt(1-l))}const Pr=200;function ke(e,t){return!e||t==null||t.latitude==null||t.longitude==null?null:Ar(e.lat,e.lng,t.latitude,t.longitude)<=Pr}function Ir(e,t,n,r,a=0){const i=Math.max(0,e),o=Math.max(0,t),c=o>0?i/o:1,l=Math.max(0,r-o),u=Math.max(0,n),d=Math.max(0,a),g=Math.min(u,l),y=Math.max(0,l-g),b=Math.min(d,y),j=Math.max(0,u-g),M=Math.max(0,d-b),S=Math.min(i,j*c),W=Math.max(0,i-S),E=Math.min(W,M*c),N=Math.max(0,i-S-E);return{solarW:S,batteryW:E,gridW:N}}const $r=300;function q(){const[e,t]=h.useState({state:"idle",tick:0}),n=h.useRef(null),r=h.useRef(null),a=h.useRef(0),i=h.useCallback(()=>{n.current&&clearTimeout(n.current),r.current&&clearTimeout(r.current),r.current=setTimeout(()=>t({state:"saving",tick:a.current}),$r)},[]),o=h.useCallback(()=>{a.current++,r.current&&clearTimeout(r.current),t({state:"saved",tick:a.current}),n.current=setTimeout(()=>t({state:"idle",tick:a.current}),2e3)},[]),c=h.useCallback(l=>{a.current++,r.current&&clearTimeout(r.current);const lang=getEvLang();t({state:"error",tick:a.current,message:l instanceof Error?trBackend(l.message,lang):(lang==="fr"?"Échec de l'enregistrement":"Failed to save")}),n.current=setTimeout(()=>t({state:"idle",tick:a.current}),5e3)},[]);return{saveStatus:e,onMutate:i,onSuccess:o,onError:c}}function Br(){return m.config.charging.get.useQuery()}function Ro(){const e=m.useUtils(),{saveStatus:t,onMutate:n,onSuccess:r,onError:a}=q();return{...m.config.charging.set.useMutation({onMutate:n,onSuccess:async(_,values)=>{await e.config.charging.get.cancel();e.config.charging.get.setData(void 0,old=>({...old,...values}));e.config.charging.get.invalidate(),r()},onError:a}),saveStatus:t}}function Oo(){return m.config.solar.get.useQuery()}function Uo(){const e=m.useUtils(),{saveStatus:t,onMutate:n,onSuccess:r,onError:a}=q();return{...m.config.solar.set.useMutation({onMutate:n,onSuccess:async(_,values)=>{await e.config.solar.get.cancel();e.config.solar.get.setData(void 0,old=>({...old,...values}));e.config.solar.get.invalidate(),r()},onError:a}),saveStatus:t}}function Ho(){return m.config.solarForecast.get.useQuery()}function Go(){const e=m.useUtils(),{saveStatus:t,onMutate:n,onSuccess:r,onError:a}=q();return{...m.config.solarForecast.set.useMutation({onMutate:n,onSuccess:async(_,values)=>{await e.config.solarForecast.get.cancel();e.config.solarForecast.get.setData(void 0,old=>({...old,...values}));e.config.solarForecast.get.invalidate(),e.forecast.today.invalidate(),r()},onError:a}),saveStatus:t}}function Qo(){return m.config.battery.get.useQuery()}function Ko(){const e=m.useUtils(),{saveStatus:t,onMutate:n,onSuccess:r,onError:a}=q();return{...m.config.battery.set.useMutation({onMutate:n,onSuccess:async(_,values)=>{await e.config.battery.get.cancel();e.config.battery.get.setData(void 0,old=>({...old,...values}));e.config.battery.get.invalidate(),r()},onError:a}),saveStatus:t}}function ut(){return m.config.home.get.useQuery()}function Yo(){const e=m.useUtils(),{saveStatus:t,onMutate:n,onSuccess:r,onError:a}=q();return{...m.config.home.set.useMutation({onMutate:n,onSuccess:async(_,values)=>{await e.config.home.get.cancel();e.config.home.get.setData(void 0,old=>({...old,...values}));e.config.home.get.invalidate(),r()},onError:a}),saveStatus:t}}function Zo(){return m.config.equipment.get.useQuery()}function Xo(){const e=m.useUtils(),{saveStatus:t,onMutate:n,onSuccess:r,onError:a}=q();return{...m.config.equipment.set.useMutation({onMutate:n,onSuccess:async(_,values)=>{await e.config.equipment.get.cancel();e.config.equipment.get.setData(void 0,old=>({...old,...values}));e.config.equipment.get.invalidate(),r()},onError:a}),saveStatus:t}}function Vr(){return m.config.system.get.useQuery()}function Jo(){const e=m.useUtils(),{saveStatus:t,onMutate:n,onSuccess:r,onError:a}=q();return{...m.config.system.set.useMutation({onMutate:n,onSuccess:async(_,values)=>{await e.config.system.get.cancel();e.config.system.get.setData(void 0,old=>({...old,...values}));e.config.system.get.invalidate(),r()},onError:a}),saveStatus:t}}function ec(){return m.config.notification.get.useQuery()}function tc(){const e=m.useUtils(),{saveStatus:t,onMutate:n,onSuccess:r,onError:a}=q();return{...m.config.notification.set.useMutation({onMutate:n,onSuccess:()=>{e.config.notification.get.invalidate(),r()},onError:a}),saveStatus:t}}function dt(){const{data:e}=ut(),t=e==null?void 0:e.homeLatitude,n=e==null?void 0:e.homeLongitude;return h.useMemo(()=>t!=null&&n!=null?{lat:t,lng:n}:null,[t,n])}function ht(e,t){var n;const age=Date.now()-Date.parse(e.state?.lastUpdated);if(!Number.isFinite(age)||age< -60000||age>=120000)return false;return!!((n=e.state)!=null&&n.isCharging)&&ue(e.state)>0&&ke(t,e.lastLocation??null)===!0}function ue(e){if(!e.isCharging)return 0;const t=e.chargeAmps>0&&e.chargerVoltage>0?e.chargeAmps*e.chargerVoltage*Math.max(1,e.chargerPhases):0;return t>0?t:Math.max(0,e.chargePowerKw*1e3)}function mt(e,t){const n=dt();if(!e||e.pollFailed)return{};const r=t.filter(i=>ht(i,n)),a=r.reduce((i,o)=>i+ue(o.state),0);return Object.fromEntries(r.map(i=>{const o=ue(i.state);return[i.id,Ir(o,a,e.solarProductionW,e.homeConsumptionW,e.batteryPowerW??0)]}))}function Dr(e,t){const n=dt(),r=mt(e,t);return t.filter(a=>ht(a,n)).map(a=>{var i,o,c;return{id:a.id,name:a.name||a.state.vehicleName,chargePowerW:ue(a.state),solarW:((i=r[a.id])==null?void 0:i.solarW)??0,batteryW:((o=r[a.id])==null?void 0:o.batteryW)??0,gridW:((c=r[a.id])==null?void 0:c.gridW)??0}})}const qr="_card_bzpfz_1",Fr="_icon_bzpfz_14",Rr="_copy_bzpfz_24",Or="_state_bzpfz_45",I={card:qr,icon:Fr,copy:Rr,state:Or};// Display only: charging rules and tariff configuration are unchanged.
function xe(label) {
  const value = String(label ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
  if (/^(hc|heures?\s+creuses?|off[\s-]?peak)$/i.test(value)) return "offpeak";
  if (/^(hp|heures?\s+pleines?|peak|on[\s-]?peak)$/i.test(value)) return "peak";
  return "unknown";
}
function Hr() {
  const lang = useEvLang();
  const fr = lang === "fr";
  const locale = fr ? "fr-FR" : "en-GB";
  const {data, isLoading} = m.tariff.currentRate.useQuery(void 0, {refetchInterval: 60000});
  if (isLoading) return s.jsx("div", {className: I.card, "aria-label": fr ? "Chargement du tarif d'électricité" : "Loading electricity tariff", children: s.jsx(je, {width: "100%", height: "54px"})});
  const kind = xe(data?.label);
  const title = kind === "offpeak" ? (fr ? "Heures creuses" : "Off-peak hours") : kind === "peak" ? (fr ? "Heures pleines" : "Peak hours") : (fr ? "Tarif actuel" : "Current tariff");
  const rate = data?.ratePerKwh;
  const price = typeof rate === "number" && Number.isFinite(rate)
    ? `${new Intl.NumberFormat(locale, {maximumFractionDigits: 4}).format(rate)} ${data.currencySymbol ?? ""}/kWh`
    : (fr ? "Tarif indisponible" : "Tariff unavailable");
  const nextKind = xe(data?.nextRate?.label);
  const nextLabel = nextKind === "offpeak" ? (fr ? "Heures creuses" : "Off-peak") : nextKind === "peak" ? (fr ? "Heures pleines" : "Peak") : trBackend(data?.nextRate?.label ?? "", lang);
  const nextPrice = typeof data?.nextRate?.ratePerKwh === "number" && Number.isFinite(data.nextRate.ratePerKwh)
    ? ` (${new Intl.NumberFormat(locale, {maximumFractionDigits: 4}).format(data.nextRate.ratePerKwh)} ${data.currencySymbol ?? ""}/kWh)`
    : "";
  const nextSummary = data?.nextRate?.startsAt
    ? (fr ? ` · Ensuite : ${nextLabel} à ${ve(data.nextRate.startsAt, undefined, lang)}${nextPrice}` : ` · Next: ${nextLabel} at ${ve(data.nextRate.startsAt, undefined, lang)}${nextPrice}`)
    : "";
  const detail = (kind === "unknown" && data?.label && data.label !== "Default"
    ? `${trBackend(data.label, lang)} · ${price}` : price) + nextSummary;
  const icon = kind === "offpeak" ? s.jsx(Ae, {size: 20}) : s.jsx("svg", {
    width: 20, height: 20, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round",
    children: kind === "peak" ? s.jsx("path", {d: "m13 2-3 8H4l7 12 3-8h6L13 2Z"}) : s.jsxs("g", {children: [s.jsx("circle", {cx: 12, cy: 12, r: 9}), s.jsx("path", {d: "M12 8v4l3 2"})]})
  });
  return s.jsxs("section", {
    className: I.card, style: {gridTemplateColumns: "40px minmax(0,1fr)"},
    "aria-label": title, "data-testid": "off-peak-status", "data-tariff": kind,
    children: [
      s.jsx("span", {className: I.icon, "aria-hidden": "true", style: kind === "peak" ? {color: "var(--amber-11)", background: "var(--amber-a3)"} : kind === "unknown" ? {color: "var(--gray-10)", background: "var(--gray-a3)"} : undefined, children: icon}),
      s.jsxs("span", {className: I.copy, children: [s.jsx("strong", {children: title}), s.jsx("span", {children: detail})]})
    ]
  });
}
function Ve({warning:e}){return s.jsx(D,{style:{borderLeft:"3px solid var(--orange-9)"},children:s.jsxs("div",{style:{display:"flex",alignItems:"center",gap:12},children:[s.jsx(X,{size:20,style:{color:"var(--orange-9)",flexShrink:0}}),s.jsxs("div",{children:[s.jsx(f,{size:"2",weight:"bold",style:{display:"block"},children:e.title}),s.jsx(f,{size:"2",color:"gray",children:e.message})]})]})})}function Gr({pluginWarnings:e}){const lang=useEvLang(),fr=lang==="fr",[,tick]=h.useReducer(x=>x+1,0);h.useEffect(()=>{const id=setInterval(tick,30000);const resume=()=>tick();window.addEventListener("focus",resume);document.addEventListener("visibilitychange",resume);return()=>{clearInterval(id);window.removeEventListener("focus",resume);document.removeEventListener("visibilitychange",resume)}},[]);const{data:t,isLoading:n}=Ee(),r=(t==null?void 0:t.realtime)??null,{vehicles:a}=it(),i=Dr(r,a);return s.jsxs(s.Fragment,{children:[s.jsx(zr,{data:r,loading:n,chargingVehicles:i}),s.jsx(Hr,{}),(r==null?void 0:r.pollFailed)&&s.jsx(Ve,{warning:{title:fr?"Données d'énergie indisponibles":"Energy data unavailable",message:trBackend(r.pollError??"E.V. Solar cannot read home energy data right now. It will keep trying automatically.",lang)}}),e.map(o=>s.jsx(Ve,{warning:{...o,title:trBackend(o.title,lang),message:trBackend(o.message,lang)}},o.title))]})}const Qr="_visual_1id3d_1",Kr="_stage_1id3d_6",Yr="_fallback_1id3d_38",Zr="_thumbnail_1id3d_46",oe={visual:Qr,stage:Kr,fallback:Yr,thumbnail:Zr},Xr={modely:"Model Y",model3:"Model 3",models:"Model S",modelx:"Model X",cybertruck:"Cybertruck"};function gt(e){return(e??"").toLowerCase().replace(/[\s_-]/g,"")}function ft(e,lang=getEvLang()){return Xr[gt(e)]??e??(lang==="fr"?"Véhicule électrique":"Electric vehicle")}function pt(e){const t=[e.carType,e.exteriorColor,e.wheelType].map(gt).join("/");return{"model3/deepblue/stilettorefresh19":"/vehicles/model-3-deepblue-sport19.png","modely/pearlwhite/induction20black":"/vehicles/model-y-pearlwhite-induction20.png"}[t]??null}function Jr({state:e}){const lang=useEvLang(),fr=lang==="fr",t=pt(e),[n,r]=h.useState(null),a=t!==null&&n!==t;return s.jsx("div",{className:oe.visual,"data-testid":"vehicle-visual",children:s.jsxs("div",{className:oe.stage,children:[a&&s.jsx("img",{src:t,width:"1536",height:"1024",alt:fr?`Illustration ${ft(e.carType,lang)}, vue trois-quarts`:`${ft(e.carType,lang)} illustration, three-quarter view`,onError:()=>r(t),decoding:"async",draggable:!1}),!a&&s.jsx("div",{className:oe.fallback,role:"img","aria-label":fr?"Silhouette du véhicule":"Vehicle silhouette",children:s.jsx(U,{size:240})})]})})}function ea({state:e}){const t=pt(e),[n,r]=h.useState(null);return!t||t===n?s.jsx(U,{size:46}):s.jsx("img",{src:t,width:"96",height:"64",alt:"",onError:()=>r(t),decoding:"async",className:oe.thumbnail})}const ta="_banner_15nym_1",sa="_header_15nym_11",na="_icon_15nym_17",fe={banner:ta,header:sa,icon:na};function De({title:e,description:t,children:n}){return s.jsxs("div",{className:fe.banner,children:[s.jsxs("div",{className:fe.header,children:[s.jsx(X,{size:16,className:fe.icon}),s.jsx(f,{size:"2",weight:"bold",children:e})]}),t&&s.jsx(f,{size:"2",color:"gray",style:{lineHeight:1.5},children:t}),n]})}const ra="_card_6rh39_1",aa="_header_6rh39_15",ia="_vehicleIdentity_6rh39_23",oa="_vehicleNameGroup_6rh39_30",ca="_vehicleName_6rh39_30",la="_activeMode_6rh39_46",ua="_status_6rh39_88",da="_statusIcon_6rh39_125",ha="_statusCopy_6rh39_137",ma="_statusHeadline_6rh39_144",ga="_chargeMetrics_6rh39_156",fa="_bannerWrap_6rh39_161",pa="_batterySection_6rh39_165",ya="_batteryTop_6rh39_170",_a="_batteryPercent_6rh39_178",xa="_batteryBar_6rh39_188",va="_batteryFill_6rh39_196",ja="_chargeLimitMarker_6rh39_204",ba="_chargeLimitSlider_6rh39_214",Sa="_chargeLimitError_6rh39_287",wa="_scheduleNotice_6rh39_293",Ma="_scheduleIcon_6rh39_310",Na="_scheduleCopy_6rh39_326",Ca="_modeSection_6rh39_333",Ea="_modeLabel_6rh39_340",ka="_modeGrid_6rh39_346",Wa="_modeButton_6rh39_356",La="_modeIcon_6rh39_414",Ta="_nowAmpsRow_6rh39_420",za="_ampsControl_6rh39_430",_={card:ra,header:aa,vehicleIdentity:ia,vehicleNameGroup:oa,vehicleName:ca,activeMode:la,status:ua,statusIcon:da,statusCopy:ha,statusHeadline:ma,chargeMetrics:ga,bannerWrap:fa,batterySection:pa,batteryTop:ya,batteryPercent:_a,batteryBar:xa,batteryFill:va,chargeLimitMarker:ja,chargeLimitSlider:ba,chargeLimitError:Sa,scheduleNotice:wa,scheduleIcon:Ma,scheduleCopy:Na,modeSection:Ca,modeLabel:Ea,modeGrid:ka,modeButton:Wa,modeIcon:La,nowAmpsRow:Ta,ampsControl:za},yt=50,_t=100,Aa=new Set(["ArrowLeft","ArrowRight","ArrowUp","ArrowDown","Home","End","PageUp","PageDown"]);function Pa(e){return Math.max(yt,Math.min(_t,Math.round(e)))}function Ia(e){return typeof e!="number"||!Number.isFinite(e)||e<0?null:Math.round(e)}function $a({batteryPercent:e,rangeKm:t,chargeLimitPercent:n,isCharging:r,isPluggedIn:a,disabled:i,onSetChargeLimit:o}){const lang=useEvLang(),fr=lang==="fr",c=Pa(n),[l,u]=h.useState(c),[d,g]=h.useState(!1),[y,b]=h.useState(!1),[j,M]=h.useState(!1);h.useEffect(()=>{u(c),g(!1)},[c]);const S=a&&o!==void 0,W=S?l:c,E=Ia(t),N=async()=>{if(!(!S||i||y||!d)){if(l===c){g(!1);return}b(!0),M(!1);try{await o(l),g(!1)}catch{u(c),g(!1),M(!0)}finally{b(!1)}}},P=k=>{Aa.has(k.key)&&N()};return s.jsxs("div",{className:_.batterySection,children:[s.jsxs("div",{className:_.batteryTop,children:[s.jsxs("div",{children:[s.jsxs("div",{className:_.batteryPercent,children:[e,"%"]}),s.jsx(f,{size:"1",color:"gray",children:E===null?(fr?"Batterie":"Battery"):`${E} km`})]}),s.jsxs(f,{size:"2",color:"gray",children:[fr?"Limite de charge ":"Charge limit ",W,"%",y?(fr?" · Enregistrement…":" · Saving…"):""]})]}),s.jsxs("div",{className:_.batteryBar,children:[s.jsx("div",{className:_.batteryFill,style:{width:`${e}%`,backgroundColor:r?"var(--color-charging)":"var(--ev-accent-strong)"}}),S&&s.jsx("input",{className:_.chargeLimitSlider,type:"range",min:yt,max:_t,step:1,value:l,disabled:i||y,"aria-label":fr?"Limite de charge":"Charge limit","aria-valuetext":`${l}%`,onChange:k=>{u(Number(k.currentTarget.value)),g(!0),M(!1)},onPointerUp:()=>void N(),onKeyUp:P}),!S&&s.jsx("div",{className:_.chargeLimitMarker,style:{left:`${c}%`}})]}),j&&s.jsx(f,{size:"1",color:"red",className:_.chargeLimitError,children:fr?"Limite de charge non modifiée":"Charge limit not changed"})]})}const de={auto:"Solar + Off-Peak",vacation:"Solar Only",charge_now:"Charge Now",stop:"Stop"},EV_MODE_LABELS={auto:{fr:"Solaire + Heures creuses",en:"Solar + Off-Peak"},vacation:{fr:"Solaire pur",en:"Solar Only"},charge_now:{fr:"Charge immédiate",en:"Charge Now"},stop:{fr:"Arrêt",en:"Stop"}};function evModeLabel(m,lang=getEvLang()){return EV_MODE_LABELS[m]?.[lang==="en"?"en":"fr"]??de[m]??m}const Ba=new Set(["energy_unavailable","power_limit","battery_priority","grace_period","cooldown","blockout","solar_tracking"]);function Va(e){if(!Number.isFinite(e)||e<0)return"—";const t=Math.round(e*1e3);return t<1e3?`${t} W`:`${(t/1e3).toFixed(1)} kW`}function We({state:e,mode:t,controllerReason:n,vehicleError:r,commandsDisabled:a=!1}){return r||a||!e.isOnline?"error":e.isPluggedIn?e.isCharging?"charging":t==="stop"?"connected":t==="vacation"||Ba.has(n??"")?"waiting":"connected":"disconnected"}function xt(e,t,n,lang=getEvLang()){const fr=lang==="fr";return e==="charging"?`${fr?"En charge":"Charging"} · ${Va(t.chargePowerKw)}`:e==="waiting"?(fr?"En attente":"Waiting"):e==="connected"?n==="stop"?(fr?"Branché · en pause":"Plugged in · not charging"):(fr?"Branché":"Connected"):e==="disconnected"?(fr?"Débranché":"Disconnected"):(fr?"Erreur":"Error")}function vt(e,t,n,r,lang=getEvLang()){const fr=lang==="fr";return e.isOnline?e.isPluggedIn?n===!1?e.isCharging?(fr?"En charge hors domicile":"Charging away from home"):(fr?"Branché hors domicile":"Plugged in away from home"):t==="stop"?e.isCharging?(fr?"Arrêt demandé":"Stop requested"):(fr?"Charge arrêtée":"Charging stopped"):e.isCharging?r==="schedule"?(fr?"Charge programmée":"Scheduled charging"):r==="solar_tracking"||t==="vacation"?(fr?"Charge solaire":"Solar charging"):r==="power_limit"?(fr?"Puissance limitée":"Power limited"):r==="energy_unavailable"?(fr?"Charge au courant minimal":"Charging at minimum current"):t==="charge_now"?(fr?"Charge manuelle":"Manual charging"):(fr?"En charge":"Charging"):r==="energy_unavailable"?(fr?"En attente des données d'énergie":"Waiting for energy data"):r==="power_limit"?(fr?"En attente de puissance disponible":"Waiting for available power"):r==="battery_priority"?(fr?"Priorité à la batterie maison":"Waiting for home battery"):r==="grace_period"?(fr?"En attente d'un surplus solaire stable":"Waiting for stable solar"):r==="cooldown"?(fr?"En attente de reprise solaire":"Waiting for solar"):r==="blockout"?(fr?"En pause (plage d'interdiction)":"Paused during a no-charge period"):t==="vacation"||r==="solar_tracking"?(fr?"En attente de surplus solaire":"Waiting for solar"):t==="charge_now"?(fr?"Démarrage de la charge":"Starting charge"):(fr?"Branché · Prêt":"Plugged in · Ready"):(fr?"Non branché":"Unplugged"):(fr?"Véhicule injoignable":"Vehicle unreachable")}const Da=[{value:"stop",fr:"Arrêt",en:"Stop",icon:s.jsx(Ye,{size:17,"aria-hidden":"true"})},{value:"auto",fr:"Solaire + Heures creuses",en:"Solar + Off-Peak",icon:s.jsx(Ze,{size:18,"aria-hidden":"true"})},{value:"vacation",fr:"Solaire pur",en:"Solar Only",icon:s.jsx(be,{size:18,"aria-hidden":"true"})}];function qa({mode:e}){const lang=useEvLang(),fr=lang==="fr",label=evModeLabel(e,lang),t={auto:s.jsx(Ze,{size:14,"aria-hidden":"true"}),vacation:s.jsx(be,{size:14,"aria-hidden":"true"}),charge_now:s.jsx(Se,{size:14,"aria-hidden":"true"}),stop:s.jsx(Ye,{size:12,"aria-hidden":"true"})};return s.jsxs("div",{className:_.activeMode,"data-mode":e,"aria-label":fr?`Mode actif : ${label}`:`Active mode: ${label}`,children:[t[e],s.jsx("strong",{children:label})]})}function Fa({kind:e}){return e==="charging"?s.jsx(Ht,{size:21,"aria-hidden":"true"}):e==="waiting"?s.jsx(Gt,{size:20,"aria-hidden":"true"}):e==="connected"?s.jsx(Qt,{size:20,"aria-hidden":"true"}):e==="error"?s.jsx(X,{size:20,"aria-hidden":"true"}):s.jsx(Kt,{size:20,"aria-hidden":"true"})}// Shares the current status calculation and icons with the existing vehicle UI.
function EVChargeStatus({
  state,
  mode,
  atHome,
  controllerReason,
  controllerDetail,
  vehicleError,
  commandsDisabled,
}) {
  const lang = useEvLang();
  const fr = lang === "fr";
  const status = We({
    state,
    mode,
    controllerReason,
    vehicleError,
    commandsDisabled,
  });
  const headline = xt(status, state, mode, lang);
  const translatedDetail = controllerDetail ? trBackend(controllerDetail, lang) : controllerDetail;
  return s.jsx(EVDataAge, {
    lastUpdated: state.lastUpdated,
    children: ({ message, isStale, isValid, timestamp }) =>
      s.jsxs("section", {
        className: "ev-charge-summary",
        "data-status": status,
        "data-freshness": !isValid ? "unknown" : isStale ? "stale" : "fresh",
        "data-mode": mode,
        "data-testid": "vehicle-charge-status",
        "aria-label": fr ? "État de charge" : "Charging status",
        "aria-live": "polite",
        children: [
          s.jsxs("div", {
            className: "ev-charge-summary-heading",
            children: [
              s.jsx("span", {
                className: "ev-charge-summary-icon",
                "aria-hidden": "true",
                children: s.jsx(Fa, { kind: status }),
              }),
              s.jsx("strong", {
                children:
                  (isStale || !isValid) && !vehicleError && !commandsDisabled
                    ? (fr ? "Dernier état connu : " : "Last known: ") + headline
                    : headline,
              }),
            ],
          }),
          s.jsx("span", {
            className: "ev-charge-summary-detail",
            children: commandsDisabled
              ? (fr ? "Contrôle indisponible" : "Control unavailable")
              : vt(state, mode, atHome, controllerReason, lang),
          }),
          translatedDetail && status === "waiting" && atHome !== false &&
          s.jsx("span", {
            className: "ev-charge-summary-detail",
            "data-testid": "charging-decision-detail",
            children: translatedDetail,
          }),
          status === "charging" && isValid && !isStale &&
          s.jsxs("span", {
            className: "ev-charge-summary-detail",
            children: [
              state.chargeAmps,
              " A · ",
              state.energyAddedKwh.toFixed(1),
              fr ? " kWh ajoutés" : " kWh added",
              state.minutesToFull > 0
                ? " · " + state.minutesToFull + (fr ? " min restantes" : " min remaining")
                : "",
            ],
          }),
          s.jsx("span", {
            className: "ev-charge-summary-age",
            title: isValid ? new Date(timestamp).toLocaleString(fr ? "fr-FR" : undefined) : undefined,
            children: message,
          }),
        ],
      }),
  });
}

function Oa({charge:e}){const t=e.status==="active";return s.jsxs("div",{className:_.scheduleNotice,"data-active":t,"data-testid":"scheduled-charge-notice","aria-live":"polite",children:[s.jsx("div",{className:_.scheduleIcon,"aria-hidden":"true",children:s.jsx(Ke,{size:19})}),s.jsxs("div",{className:_.scheduleCopy,children:[s.jsx(f,{size:"2",weight:"bold",children:e.title}),s.jsx(f,{size:"1",color:"gray",children:e.detail})]})]})}function Ua({commandsDisabled:e,onNavigateSettings:t,vehicleError:n}){const lang=useEvLang(),fr=lang==="fr";return!e&&!n?null:e?s.jsx("div",{className:_.bannerWrap,children:s.jsx(De,{title:fr?"Contrôle du véhicule indisponible":"Vehicle control unavailable",description:fr?"Si cela persiste, vérifiez la connexion du véhicule dans Réglages.":"If this continues, check the vehicle connection in Settings.",children:t&&s.jsxs($,{variant:"soft",color:"orange",size:"2",onClick:t,children:[s.jsx(Ut,{size:14}),fr?"Ouvrir les réglages":"Open Settings"]})})}):s.jsx("div",{className:_.bannerWrap,children:s.jsx(De,{title:fr?"Connexion au véhicule indisponible":"Vehicle connection unavailable",description:fr?"E.V. Solar réessaiera automatiquement.":"E.V. Solar will retry automatically."})})}function Ha({mode:e,disabled:t,pending:n,onChangeMode:r}){const lang=useEvLang(),fr=lang==="fr";return s.jsxs("div",{className:_.modeSection,children:[s.jsx(f,{size:"1",color:"gray",weight:"medium",className:_.modeLabel,children:fr?"Mode de charge":"Charging mode"}),s.jsx("div",{className:_.modeGrid,"aria-label":fr?"Mode de charge":"Charging mode",children:Da.map(a=>{const i=e===a.value,o=n===`mode:${a.value}`,label=evT(a.fr,a.en,lang);return s.jsxs("button",{type:"button",className:_.modeButton,"data-mode":a.value,"data-active":i,disabled:t,onClick:()=>{i||r(a.value)},"aria-label":fr?`Mode ${label}${i?", sélectionné":""}`:`${label} mode${i?", selected":""}`,"aria-pressed":i,children:[s.jsx("span",{className:_.modeIcon,"aria-hidden":"true",children:o?s.jsx(le,{}):a.icon}),s.jsx("span",{children:label})]},a.value)})})]})}function Ga({state:e,disabled:t,commandPending:n,onSetAmps:r}){const lang=useEvLang(),fr=lang==="fr",a=e.chargeAmps;return s.jsxs("div",{className:_.nowAmpsRow,children:[s.jsx(f,{size:"2",weight:"bold",children:fr?"Courant manuel":"Manual current"}),s.jsxs("div",{className:_.ampsControl,children:[s.jsx($,{variant:"ghost",size:"1",disabled:t||a<=e.chargeAmpsMin,onClick:()=>r(Math.round(a)-1),children:n==="amps"?s.jsx(le,{}):"−"}),s.jsxs(f,{size:"2",weight:"bold",children:[a," A"]}),s.jsx($,{variant:"ghost",size:"1",disabled:t||a>=e.chargeAmpsMax,onClick:()=>r(Math.round(a)+1),children:n==="amps"?s.jsx(le,{}):"+"})]})]})}function Qa(){return s.jsx(D,{className:_.card,children:s.jsx(je,{width:"100%",height:"220px"})})}// The current vehicle card, with status and data age presented together.
function EVVehicleCard({
  name,
  state,
  mode,
  commandPending,
  onSetAmps,
  onSetChargeLimit,
  onChangeMode,
  onNavigateSettings,
  loading = false,
  commandsDisabled = false,
  vehicleError,
  atHome,
  controllerReason,
  controllerDetail,
  forecastContent,
  scheduledCharge,
}) {
  const lang = useEvLang();
  state = EVPreservedAppearance(state);
  if (loading) return s.jsx(Qa, {});
  const disabled = !!commandPending || commandsDisabled;
  return s.jsxs(D, {
    className: _.card,
    "data-status": We({
      state,
      mode,
      controllerReason,
      vehicleError,
      commandsDisabled,
    }),
    children: [
      s.jsxs("div", {
        className: _.header,
        children: [
          s.jsx("div", {
            className: _.vehicleIdentity,
            children: s.jsxs("div", {
              className: _.vehicleNameGroup,
              children: [
                s.jsx(f, {
                  size: "4",
                  weight: "bold",
                  className: _.vehicleName,
                  children: name,
                }),
                s.jsx(f, {
                  size: "1",
                  color: "gray",
                  children: ft(state.carType, lang),
                }),
              ],
            }),
          }),
          s.jsx(EVChargingMode, { vehicleId: state.vehicleId, mode }),
        ],
      }),
      s.jsx(Jr, { state }),
      s.jsx(EVChargeStatus, {
        state,
        mode,
        atHome,
        controllerReason,
        controllerDetail,
        vehicleError,
        commandsDisabled,
      }),
      s.jsx(EVExternalChargingControl, {
        vehicleId: state.vehicleId,
        lastUpdated: state.lastUpdated,
        showAge: false,
      }),
      s.jsx(Ua, { commandsDisabled, onNavigateSettings, vehicleError }),
      scheduledCharge && s.jsx(Oa, { charge: scheduledCharge }),
      s.jsx($a, {
        batteryPercent: Math.round(state.batteryLevel),
        rangeKm: state.rangeKm,
        chargeLimitPercent: Math.round(state.chargeLimit),
        isCharging: state.isCharging,
        isPluggedIn: state.isPluggedIn,
        disabled,
        onSetChargeLimit,
      }),
      s.jsx(EVManagedModes, {
        vehicleId: state.vehicleId,
        children: s.jsx(Ha, {
          mode,
          disabled,
          pending: commandPending || "",
          onChangeMode,
        }),
      }),
      forecastContent,
      mode === "charge_now" && state.isOnline && state.isPluggedIn &&
      s.jsx(Ga, {
        state,
        disabled,
        commandPending: commandPending || "",
        onSetAmps,
      }),
    ],
  });
}

const Ya="_panel_1e9nr_1",Za="_statusPanel_1e9nr_2",Xa="_header_1e9nr_39",Ja="_confidence_1e9nr_58",ei="_solarSummary_1e9nr_69",ti="_solarIcon_1e9nr_91",si="_scheduleRow_1e9nr_103",ni="_explanation_1e9nr_104",B={panel:Ya,statusPanel:Za,header:Xa,confidence:Ja,solarSummary:ei,solarIcon:ti,scheduleRow:si,explanation:ni};function ve(e,t,lang=getEvLang()){if(!e)return"—";try{return new Intl.DateTimeFormat(lang==="fr"?"fr-FR":"en-GB",{hour:"2-digit",minute:"2-digit",timeZone:t||void 0}).format(new Date(e))}catch{return new Date(e).toLocaleTimeString(lang==="fr"?"fr-FR":"en-GB",{hour:"2-digit",minute:"2-digit"})}}function qe({text:e}){const lang=useEvLang(),fr=lang==="fr";return s.jsxs("div",{"data-testid":"solar-forecast-inline",className:B.statusPanel,children:[s.jsx(Xt,{size:23,"aria-hidden":"true"}),s.jsxs("div",{children:[s.jsx(f,{size:"1",color:"gray",weight:"bold",children:fr?"Prévisions de charge solaire":"Solar charging forecast"}),s.jsx(f,{size:"2",children:e})]})]})}function ri(e,lang=getEvLang()){const fr=lang==="fr";return e.available?null:e.reason==="not_configured"?(fr?"Configurez les prévisions solaires dans Réglages":"Set up the solar forecast in Settings"):e.reason==="weather_unavailable"||e.reason==="energy_unavailable"?(fr?"Prévisions solaires temporairement indisponibles":"Solar forecast temporarily unavailable"):null}function ai(e,lang=getEvLang()){const fr=lang==="fr",soc=Math.round(e.socAtSolarEnd);return e.solarEndAt?(fr?`Environ ${soc} % grâce au soleil du jour`:`About ${soc}% from today's sun`):(fr?`Environ ${soc} % ce soir`:`About ${soc}% this evening`)}function ii(e,lang=getEvLang()){const fr=lang==="fr";return!e.solarEndAt||e.solarChargeRemainingKwh<=.05?(fr?"Pas assez de soleil prévu pour charger davantage aujourd'hui.":"Not enough solar expected for more charging today."):(fr?`${e.solarChargeRemainingKwh.toFixed(1)} kWh de charge solaire prévus d'ici ${ve(e.solarEndAt,e.timezone,lang)}.`:`${e.solarChargeRemainingKwh.toFixed(1)} kWh of solar charging expected by ${ve(e.solarEndAt,e.timezone,lang)}.`)}function oi(e,t,lang=getEvLang()){const fr=lang==="fr";if(e!=="auto"||t.schedule===null)return null;const n=t.schedule;return t.finalSoc>=n.targetPercent-.05?(fr?`Puis ${n.targetPercent} % prévus vers ${ve(n.expectedFinishAt??n.endAt,t.timezone,lang)}`:`Then ${n.targetPercent}% expected around ${ve(n.expectedFinishAt??n.endAt,t.timezone,lang)}`):(fr?`D'ici ${ve(n.endAt,t.timezone,lang)} : environ ${Math.round(t.finalSoc)} % prévus`:`By ${ve(n.endAt,t.timezone,lang)}: about ${Math.round(t.finalSoc)}% expected`)}function ci(e,lang=getEvLang()){const fr=lang==="fr";return e.confidence==="high"?(fr?"Confiance élevée":"High confidence"):e.confidence==="medium"?(fr?"Confiance moyenne":"Medium confidence"):(fr?"Confiance faible":"Low confidence")}function hi_outlook(e,lang=getEvLang()){const fr=lang==="fr",t=e?.connectionOutlook;if(!t?.summary)return null;const n=[];if(typeof t.sampleDays==="number"&&t.sampleDays>0)n.push(fr?`${t.sampleDays} j d'historique`:`${t.sampleDays}d history`);if(t.confidence){const confFr={high:"confiance élevée",medium:"confiance moyenne",low:"confiance faible",learning:"en apprentissage"}[t.confidence]??t.confidence;n.push(fr?confFr:`${t.confidence} confidence`)}const sum=trBackend(t.summary,lang);return n.length>0?`${sum} (${n.join(", ")})`:sum}function li({mode:e,data:t,isLoading:n,isError:r}){const lang=useEvLang(),fr=lang==="fr";if(n)return s.jsx(qe,{text:fr?"Analyse du soleil du jour…":"Checking today's solar…"});if(r||!t)return null;const a=ri(t,lang),l=hi_outlook(t,lang);if(!t.available)return a||l?s.jsx(qe,{text:[a,l].filter(Boolean).join(" · ")}):null;const i=ai(t,lang),o=ii(t,lang),c=oi(e,t,lang);return s.jsxs("div",{"data-testid":"solar-forecast-inline",className:B.panel,"aria-label":fr?"Charge solaire estimée":"Estimated solar charging",children:[s.jsxs("div",{className:B.header,children:[s.jsxs("div",{children:[s.jsx(f,{size:"1",color:"gray",weight:"bold",children:fr?"Prévisions de charge solaire":"Solar charging forecast"}),s.jsx(f,{size:"1",color:"gray",children:fr?"Estimées selon votre installation":"Estimated from your installation"})]}),s.jsx("span",{className:B.confidence,children:ci(t,lang)})]}),s.jsxs("div",{className:B.solarSummary,children:[s.jsx("span",{className:B.solarIcon,"aria-hidden":"true",children:s.jsx(Yt,{size:25})}),s.jsxs("div",{children:[s.jsx(f,{size:"3",weight:"bold",children:i}),s.jsx(f,{size:"2",color:"gray",children:o})]})]}),c&&s.jsxs("div",{className:B.scheduleRow,children:[s.jsx(Zt,{size:19,"aria-hidden":"true"}),s.jsx(f,{size:"2",weight:"medium",children:c})]}),l&&s.jsxs("div",{"data-testid":"solar-habit-outlook",className:B.scheduleRow,children:[s.jsx(Zt,{size:19,"aria-hidden":"true"}),s.jsx(f,{size:"2",color:"gray",children:l})]}),s.jsxs("div",{className:B.explanation,children:[s.jsx(Xe,{size:16,"aria-hidden":"true"}),s.jsx(f,{size:"1",color:"gray",children:fr?"Basé sur la production solaire, le niveau de batterie et vos programmations.":"Based on solar production, vehicle battery level and saved schedules."})]})]})}const Fe={0:"sun",1:"mon",2:"tue",3:"wed",4:"thu",5:"fri",6:"sat"},ui={Sun:0,Mon:1,Tue:2,Wed:3,Thu:4,Fri:5,Sat:6};function di(e,t){var a,i,o;const r=new Intl.DateTimeFormat("en-US",{timeZone:t,hour:"numeric",minute:"numeric",weekday:"short",hour12:!1}).formatToParts(e);return{day:ui[((a=r.find(c=>c.type==="weekday"))==null?void 0:a.value)??""]??e.getDay(),hours:Number(((i=r.find(c=>c.type==="hour"))==null?void 0:i.value)??0),minutes:Number(((o=r.find(c=>c.type==="minute"))==null?void 0:o.value)??0)}}function hi(e,t,n){const{day:r,hours:a,minutes:i}=n?di(t,n):{day:t.getDay(),hours:t.getHours(),minutes:t.getMinutes()},o=Fe[String(r)],c=a*60+i,[l,u]=e.startTime.split(":").map(Number),[d,g]=e.endTime.split(":").map(Number),y=l*60+u,b=d*60+g;if(y<=b)return e.days.includes(o)&&c>=y&&c<b;if(c>=y)return e.days.includes(o);if(c<b){const j=Fe[String((r+6)%7)];return e.days.includes(j)}return!1}const mi={sun:0,mon:1,tue:2,wed:3,thu:4,fri:5,sat:6},gi={fr:["dimanche","lundi","mardi","mercredi","jeudi","vendredi","samedi"],en:["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"]},fi={Sun:0,Mon:1,Tue:2,Wed:3,Thu:4,Fri:5,Sat:6};function pi(e,t){const n=new Intl.DateTimeFormat("en-US",{timeZone:t,weekday:"short",hour:"numeric",minute:"numeric",hour12:!1}).formatToParts(e),r=a=>{var i;return((i=n.find(o=>o.type===a))==null?void 0:i.value)??""};return{day:fi[r("weekday")]??e.getDay(),minutes:Number(r("hour"))%24*60+Number(r("minute"))}}function jt(e){const[t,n]=e.split(":").map(Number);return t*60+n}function yi(e,t){const n=jt(e.startTime);return e.days.map(r=>(mi[r]-t.day+7)%7).map(r=>r===0&&n<=t.minutes?7:r).reduce((r,a)=>Math.min(r,a),7)}function _i(e,t,n,lang=getEvLang()){const fr=lang==="fr";return e==="active"?(fr?"Plage de charge programmée active":"Scheduled charging window active"):e==="inactive_mode"?(fr?"Programme enregistré · inactif dans ce mode":"Schedule saved · not active in this mode"):t===0?(fr?"Prochaine charge programmée : aujourd'hui":"Next scheduled charge: today"):t===1?(fr?"Prochaine charge programmée : demain":"Next scheduled charge: tomorrow"):(fr?`Prochaine charge programmée : ${gi.fr[(n.day+t)%7]}`:`Next scheduled charge: ${gi.en[(n.day+t)%7]}`)}function xi(e,t,lang=getEvLang()){const fr=lang==="fr";if(t==="active")return fr?`Jusqu'à ${e.endTime} · Objectif ${e.chargeLimitPct} %`:`Until ${e.endTime} · Target ${e.chargeLimitPct}%`;const n=fr?`${e.startTime}–${e.endTime} · Objectif ${e.chargeLimitPct} %`:`${e.startTime}–${e.endTime} · Target ${e.chargeLimitPct}%`;return t==="inactive_mode"?`${n}${fr?" · Sélectionnez Solaire + Heures creuses pour l'activer":" · Select Solar + Off-Peak to use this schedule"}`:n}function vi(e,t){return e.filter(n=>n.scheduleType==="charge"&&n.enabled&&n.vehicleId===t&&n.days.length>0)}function ji(e,t){return e!=="auto"?"inactive_mode":t?"active":"upcoming"}function bt(e,t,n,r,a,lang=getEvLang()){const i=pi(r,a),c=vi(e,t).map(u=>({schedule:u,active:hi(u,r,a),dayOffset:yi(u,i),startMinutes:jt(u.startTime)})).reduce((u,d)=>u?u.active?u:d.active?d:d.dayOffset!==u.dayOffset?d.dayOffset<u.dayOffset?d:u:d.startMinutes<u.startMinutes?d:u:d,null);if(!c)return null;const l=ji(n,c.active);return{scheduleId:c.schedule.id,status:l,title:_i(l,c.dayOffset,i,lang),detail:xi(c.schedule,l,lang)}}const bi="_list_q4jgw_1",Si="_vehicleCards_q4jgw_2",wi="_secondaryVehicles_q4jgw_3",Mi="_secondaryVehicle_q4jgw_3",Ni="_secondaryVehicleIcon_q4jgw_78",Ci="_asleepIcon_q4jgw_79",Ei="_secondaryVehicleCopy_q4jgw_95",ki="_secondaryTopLine_q4jgw_102",Wi="_compactMode_q4jgw_119",Li="_secondaryStatus_q4jgw_138",Ti="_secondaryDetail_q4jgw_146",zi="_secondaryVehicleBattery_q4jgw_155",Ai="_compactBatteryTrack_q4jgw_171",Pi="_compactBatteryFill_q4jgw_180",Ii="_asleepCard_q4jgw_188",$i="_asleepMain_q4jgw_200",Bi="_asleepCopy_q4jgw_212",Vi="_asleepStatus_q4jgw_219",Di="_compactSchedule_q4jgw_223",qi="_wakeButton_q4jgw_235",Fi="_wakingSpinner_q4jgw_240",Ri="_loadingCard_q4jgw_250",Oi="_messageCard_q4jgw_257",Ui="_messageCopy_q4jgw_273",x={list:bi,vehicleCards:Si,secondaryVehicles:wi,secondaryVehicle:Mi,secondaryVehicleIcon:Ni,asleepIcon:Ci,secondaryVehicleCopy:Ei,secondaryTopLine:ki,compactMode:Wi,secondaryStatus:Li,secondaryDetail:Ti,secondaryVehicleBattery:zi,compactBatteryTrack:Ai,compactBatteryFill:Pi,asleepCard:Ii,asleepMain:$i,asleepCopy:Bi,asleepStatus:Vi,compactSchedule:Di,wakeButton:qi,wakingSpinner:Fi,loadingCard:Ri,messageCard:Oi,messageCopy:Ui};function Hi(e,t,n,r,a){return e?s.jsx(li,{mode:t,data:n,isLoading:r,isError:a}):null}function Gi({vehicleId:e,...t}){const n=m.useUtils(),{data:r}=m.vehicle.commandStatus.useQuery({vehicleId:e},{refetchInterval:3e4}),a=m.vehicle.setChargeLimit.useMutation(),i=t.state.isPluggedIn&&t.atHome===!0&&(t.mode==="vacation"||t.mode==="auto"),o=m.forecast.today.useQuery({vehicleId:e},{enabled:i,refetchInterval:15*6e4,refetchOnWindowFocus:!0,retry:1}),c=Hi(i,t.mode,o.data,o.isLoading,o.isError),l=async u=>{const d=await a.mutateAsync({vehicleId:e,percent:u});if(!d.success)throw new Error(d.error??(getEvLang()==="fr"?"Impossible de modifier la limite de charge":"Unable to change charge limit"));d.state&&n.vehicle.list.setData(void 0,g=>g&&{vehicles:g.vehicles.map(y=>y.id===e?{...y,state:d.state??y.state}:y)})};return s.jsx(EVVehicleCard,{...t,commandsDisabled:(r==null?void 0:r.commandsDisabled)??!1,commandsDisabledReason:(r==null?void 0:r.reason)??void 0,forecastContent:c,onSetChargeLimit:l})}function Qi(){return s.jsx("span",{className:x.wakingSpinner,"aria-hidden":"true"})}function Ki({vehicle:e,isWaking:t,onWake:n,scheduledCharge:r}){const lang=useEvLang(),fr=lang==="fr",a=e.mode;return s.jsxs(D,{className:x.asleepCard,"data-status":"disconnected",children:[s.jsxs("div",{className:x.asleepMain,children:[s.jsx("span",{className:x.asleepIcon,"aria-hidden":"true",children:s.jsx(U,{size:46})}),s.jsxs("div",{className:x.asleepCopy,children:[s.jsx(f,{size:"4",weight:"bold",children:e.name||(fr?"Véhicule":"Vehicle")}),s.jsx(f,{size:"2",weight:"bold",className:x.asleepStatus,children:fr?"État indisponible":"Status unavailable"}),s.jsx(f,{size:"1",color:"gray",children:fr?"Le véhicule est peut-être en veille ou déconnecté":"Vehicle may be asleep or disconnected"})]}),s.jsx(EVChargingMode,{vehicleId:e.id,mode:a,compact:true})]}),r&&s.jsxs("div",{className:x.compactSchedule,children:[s.jsx(Ke,{size:15,"aria-hidden":"true"}),s.jsx("span",{children:r.title})]}),s.jsx(EVExternalChargingControl,{vehicleId:e.id,lastUpdated:e.state?.lastUpdated}),s.jsxs($,{variant:"soft",size:"2",className:x.wakeButton,disabled:t,onClick:n,children:[t?s.jsx(Qi,{}):s.jsx(Se,{size:15}),t?(fr?"Réveil…":"Waking…"):(fr?"Réveiller":"Wake")]})]})}function Yi({state:e,mode:t,atHome:n,controllerReason:r,vehicleError:a,commandsDisabled:i,scheduledCharge:o,lang:lang=getEvLang()}){const fr=lang==="fr";if(!e)return{statusKind:"disconnected",statusHeadline:fr?"État indisponible":"Status unavailable",statusDetail:(o==null?void 0:o.title)??(fr?"Le véhicule est peut-être en veille ou déconnecté":"Vehicle may be asleep or disconnected"),batteryPercent:null};const c=We({state:e,mode:t,controllerReason:r,vehicleError:a,commandsDisabled:i}),l=(o==null?void 0:o.title)??vt(e,t,n,r,lang),lk=fr?"Dernier état connu : ":"Last known: ";return{statusKind:c,statusHeadline:(!e.isOnline?(fr?"Hors ligne / en veille":"Offline / asleep"):Date.now()-Date.parse(e.lastUpdated)>120000?lk+xt(c,e,t,lang):xt(c,e,t,lang)),statusDetail:l,batteryPercent:Math.round(e.batteryLevel)}}function Zi({vehicle:e,scheduledCharge:t,home:n,controllerReason:r,vehicleError:a,onSelect:i}){const lang=useEvLang(),fr=lang==="fr",o=e.state,c=e.mode,l=e.name||(o==null?void 0:o.vehicleName)||(fr?"Véhicule":"Vehicle"),u=e.lastLocation?ke(n,e.lastLocation):null,{data:d}=m.vehicle.commandStatus.useQuery({vehicleId:e.id},{enabled:o!==null,refetchInterval:3e4}),g=Yi({state:o,mode:c,atHome:u,controllerReason:r,vehicleError:a,commandsDisabled:(d==null?void 0:d.commandsDisabled)??!1,scheduledCharge:t,lang});return s.jsxs("button",{type:"button",className:x.secondaryVehicle,onClick:i,"aria-label":fr?`Afficher ${l} comme véhicule principal`:`Show ${l} as the main vehicle`,"data-status":g.statusKind,"data-testid":"secondary-vehicle-card",children:[s.jsx("span",{className:x.secondaryVehicleIcon,"aria-hidden":"true",children:o?s.jsx(ea,{state:o}):s.jsx(U,{size:46})}),s.jsxs("span",{className:x.secondaryVehicleCopy,children:[s.jsxs("span",{className:x.secondaryTopLine,children:[s.jsx("strong",{children:l}),s.jsx(EVChargingMode,{vehicleId:e.id,mode:c,compact:true})]}),s.jsx("span",{className:x.secondaryStatus,children:g.statusHeadline}),s.jsx("span",{className:x.secondaryDetail,children:g.statusDetail}),s.jsx(EVDataAge,{lastUpdated:o?.lastUpdated})]}),s.jsxs("span",{className:x.secondaryVehicleBattery,children:[s.jsx("strong",{children:g.batteryPercent===null?"—":`${g.batteryPercent}%`}),s.jsx("span",{className:x.compactBatteryTrack,"aria-hidden":"true",children:s.jsx("span",{className:x.compactBatteryFill,style:{width:`${g.batteryPercent??0}%`}})})]})]})}function Xi(){return s.jsx(D,{className:x.loadingCard,children:s.jsx(je,{width:"100%",height:"168px"})})}function Ji({error:e,onRetry:t}){const lang=useEvLang(),fr=lang==="fr";return s.jsxs(D,{className:x.messageCard,"data-tone":"error",children:[s.jsx(U,{size:38,"aria-hidden":"true"}),s.jsxs("div",{className:x.messageCopy,children:[s.jsx(f,{size:"3",weight:"bold",children:fr?"Impossible de charger les véhicules":"Unable to load vehicles"}),s.jsx(f,{size:"2",color:"gray",children:trBackend(e,lang)})]}),s.jsx($,{variant:"soft",size:"2",onClick:t,children:fr?"Réessayer":"Retry"})]})}function eo({onNavigateSettings:e}){const lang=useEvLang(),fr=lang==="fr";return s.jsxs(D,{className:x.messageCard,children:[s.jsx(U,{size:38,"aria-hidden":"true"}),s.jsxs("div",{className:x.messageCopy,children:[s.jsx(f,{size:"3",weight:"bold",children:fr?"Aucun véhicule configuré":"No vehicles configured"}),s.jsx(f,{size:"2",color:"gray",children:fr?"Ajoutez un véhicule dans Réglages pour piloter sa charge.":"Add a vehicle in Settings to manage its charging."})]}),s.jsxs($,{variant:"soft",size:"2",onClick:e,children:[s.jsx(He,{size:16}),fr?"Ajouter un véhicule":"Add Vehicle"]})]})}function to(e,t,n,lang=getEvLang()){const fr=lang==="fr";return h.useMemo(()=>{if(!e||t.length<2)return{};const r=[...t].sort((i,o)=>i.priority-o.priority),a=r.find(i=>{var o,c;return((o=i.state)==null?void 0:o.isCharging)&&((c=n[i.id])==null?void 0:c.reason)==="solar_tracking"});return Object.fromEntries(r.map(i=>{var c,l,u;return((c=i.state)==null?void 0:c.isCharging)&&((l=n[i.id])==null?void 0:l.reason)==="solar_tracking"&&i===a?[i.id,fr?"Priorité : reçoit tout le surplus solaire":"Priority: receiving all solar"]:!((u=i.state)!=null&&u.isCharging)&&a?[i.id,fr?"En attente du véhicule prioritaire":"Waiting for priority vehicle"]:null}).filter(i=>i!==null))},[e,t,n,fr])}function so({vehicle:e,schedules:t,now:n,timezone:r,home:a,vehiclesLoading:i,commandPending:o,vehicleErrors:c,vehicleSolarGrid:l,allocationStatus:u,controllerStatuses:d,wakeMutation:g,refreshMutation:y,startCharging:b,stopCharging:j,setAmps:M,changeMode:S,onNavigateSettings:W}){const lang=useEvLang();var N,P,k,w,T,v;const E=bt(t,e.id,e.mode,n,r,lang);return e.state?s.jsx(Gi,{vehicleId:e.id,name:e.name||e.state.vehicleName,state:e.state,priority:e.priority,mode:e.mode,commandPending:o[e.id]??!1,onStartCharging:()=>b(e.id),onStopCharging:()=>j(e.id),onSetAmps:L=>M(e.id,L),onChangeMode:L=>S(e.id,L),solarPowerW:((P=l[e.id])==null?void 0:P.solarW)??0,batteryPowerW:((k=l[e.id])==null?void 0:k.batteryW)??0,gridPowerW:((w=l[e.id])==null?void 0:w.gridW)??0,loading:i,atHome:e.lastLocation?ke(a,e.lastLocation):null,vehicleError:c[e.id],allocationStatus:u[e.id]??null,pollingSuspended:e.pollingSuspended,pollingSuspendReason:e.pollingSuspendReason,controllerReason:((T=d[e.id])==null?void 0:T.reason)??null,controllerDetail:((v=d[e.id])==null?void 0:v.detail)??null,scheduledCharge:E,onNavigateSettings:W,onRefresh:()=>y.mutateAsync({vehicleId:e.id})},e.id):s.jsx(Ki,{vehicle:e,isWaking:g.isPending&&((N=g.variables)==null?void 0:N.vehicleId)===e.id,scheduledCharge:E,onWake:()=>g.mutate({vehicleId:e.id,command:"wake"})},e.id)}function no({vehicles:e,schedules:t,timezone:n,home:r,vehiclesLoading:a,commandPending:i,vehicleErrors:o,vehicleSolarGrid:c,allocationStatus:l,controllerStatuses:u,wakeMutation:d,refreshMutation:g,startCharging:y,stopCharging:b,setAmps:j,changeMode:M,onNavigateSettings:S,selectedVehicleId:W,onSelectVehicle:E}){const lang=useEvLang();var T;const N=new Date,P=W??((T=e[0])==null?void 0:T.id)??null,k=e.find(v=>v.id===P)??e[0],w=e.filter(v=>v.id!==(k==null?void 0:k.id));return k?s.jsxs("div",{className:x.vehicleCards,children:[s.jsx(so,{vehicle:k,schedules:t,now:N,timezone:n,home:r,vehiclesLoading:a,commandPending:i,vehicleErrors:o,vehicleSolarGrid:c,allocationStatus:l,controllerStatuses:u,wakeMutation:d,refreshMutation:g,startCharging:y,stopCharging:b,setAmps:j,changeMode:M,onNavigateSettings:S}),w.length>0&&s.jsx("div",{className:x.secondaryVehicles,children:w.map(v=>{var L;return s.jsx(Zi,{vehicle:v,scheduledCharge:bt(t,v.id,v.mode,N,n,lang),home:r,controllerReason:((L=u[v.id])==null?void 0:L.reason)??null,vehicleError:o[v.id],onSelect:()=>E(v.id)},v.id)})})]}):null}function ro({onNavigateSettings:e}){const lang=useEvLang();var Te;const[t,n]=h.useState(null),{addToast:r}=O(),{data:a}=Br(),{data:i}=ut(),{data:o}=Vr(),{data:c}=m.schedule.list.useQuery(void 0,{refetchInterval:6e4}),l=i==null?void 0:i.homeLatitude,u=i==null?void 0:i.homeLongitude,d=l!=null&&u!=null?{lat:l,lng:u}:null,g=(o==null?void 0:o.timezone)||Intl.DateTimeFormat().resolvedOptions().timeZone,{data:y}=Ee(),b=(y==null?void 0:y.realtime)??null,{vehicles:j,loading:M,error:S,commandPending:W,vehicleErrors:E,startCharging:N,stopCharging:P,setAmps:k,changeMode:w,refreshVehicles:T}=it(),v=m.vehicle.command.useMutation({onError:F=>{const cur=getEvLang();r((F.message?trBackend(F.message,cur):"")||(cur==="fr"?"Impossible de réveiller le véhicule":"Failed to wake vehicle"),"error")}}),L=m.vehicle.refreshState.useMutation({onError:F=>{const cur=getEvLang();r((F.message?trBackend(F.message,cur):"")||(cur==="fr"?"Impossible d'actualiser l'état du véhicule":"Failed to refresh vehicle state"),"error")}}),Mt=mt(b,j),Le=Ps(),Nt=to(a==null?void 0:a.priorityChargingEnabled,j,Le,lang),me=h.useMemo(()=>[...j].sort((F,Et)=>F.priority-Et.priority),[j]),Ct=me.some(F=>F.id===t)?t:((Te=me[0])==null?void 0:Te.id)??null;return M&&j.length===0?s.jsx(Xi,{}):s.jsxs("div",{className:x.list,children:[s.jsx(no,{vehicles:me,schedules:(c==null?void 0:c.schedules)??[],timezone:g,home:d,vehiclesLoading:M,commandPending:W,vehicleErrors:E,vehicleSolarGrid:Mt,allocationStatus:Nt,controllerStatuses:Le,wakeMutation:v,refreshMutation:L,startCharging:N,stopCharging:P,setAmps:k,changeMode:w,onNavigateSettings:e,selectedVehicleId:Ct,onSelectVehicle:n}),!M&&j.length===0&&S&&s.jsx(Ji,{error:S,onRetry:T}),!M&&j.length===0&&!S&&s.jsx(eo,{onNavigateSettings:e})]})}const ao="_dashboard_9803n_1",io="_lastUpdated_9803n_24",St={dashboard:ao,lastUpdated:io};function oo({onNavigateSettings:e}){const lang=useEvLang(),fr=lang==="fr",{addToast:t}=O(),{data:n}=Ee(),r=m.useUtils(),{data:a}=m.config.systemAlert.useQuery(void 0,{refetchInterval:3e4}),i=h.useMemo(()=>{if(!a)return null;try{return JSON.parse(a)}catch{return null}},[a]),o=m.config.dismissSystemAlert.useMutation({onSuccess:()=>{r.config.systemAlert.invalidate()},onError:l=>{const cur=getEvLang();t(l instanceof Error?trBackend(l.message,cur):(cur==="fr"?"Impossible de fermer l'alerte":"Failed to dismiss alert"),"error")}}),{data:c}=m.health.pluginWarnings.useQuery();return s.jsxs("div",{className:St.dashboard,children:[i&&s.jsx(D,{style:{borderLeft:"3px solid var(--red-9)"},children:s.jsxs("div",{style:{display:"flex",alignItems:"center",gap:12},children:[s.jsx(X,{size:20,style:{color:"var(--red-9)",flexShrink:0}}),s.jsxs("div",{style:{flex:1},children:[s.jsx(f,{size:"2",weight:"bold",style:{display:"block"},children:fr?"Alerte de sécurité":"Safety Alert"}),s.jsx(f,{size:"2",color:"gray",children:trBackend(i.message,lang)})]}),s.jsx($,{variant:"soft",color:"red",size:"2",onClick:()=>o.mutate(),children:fr?"Fermer":"Dismiss"})]})}),s.jsx(ro,{onNavigateSettings:e}),s.jsx(EVGateControlCard,{}),s.jsx(Gr,{pluginWarnings:c??[]}),s.jsx(co,{at:(n==null?void 0:n.lastUpdated)??null})]})}function co({at:e}){const lang=useEvLang(),fr=lang==="fr",[,t]=h.useState(0);return h.useEffect(()=>{if(!e)return;const n=setInterval(()=>t(r=>r+1),1e4);return()=>clearInterval(n)},[e]),e?s.jsxs(f,{size:"1",color:"gray",className:St.lastUpdated,children:[fr?"Mis à jour ":"Updated ",Cn(e,lang)]}):null}const lo=h.lazy(()=>R(()=>import("./Stats-Brkyx1mD.js"),__vite__mapDeps([8,1,6,3,4,5,9,10])).then(e=>({default:e.Stats}))),uo=h.lazy(()=>R(()=>import("./Schedules-R8LrB50u.js"),__vite__mapDeps([11,1,12,6,2,4,5,3,13,14,15,16])).then(e=>({default:e.Schedules}))),ho=h.lazy(()=>R(()=>import("./Settings-C2gay-IT.js"),__vite__mapDeps([17,1,12,6,2,4,5,3,13,18,9,19,14,15,20])).then(e=>({default:e.Settings}))),mo=an["vehicle-visual"],go={dashboard:{fr:"Tableau de bord",en:"Dashboard"},stats:{fr:"Statistiques",en:"Stats"},schedules:{fr:"Programmes",en:"Schedules"},settings:{fr:"Réglages",en:"Settings"},simulator:{fr:"Tableau de bord",en:"Dashboard"},vehicleVisualDev:{fr:"Aperçu véhicule",en:"Vehicle visual POC"}};function EVPageView({page:e,onNavigate:t}){const lang=useEvLang(),n=()=>s.jsx(oo,{onNavigateSettings:()=>t("settings")}),a={dashboard:n,stats:()=>s.jsx(lo,{}),schedules:()=>s.jsx(uo,{onNavigateSettings:()=>t("settings")}),settings:()=>s.jsx(ho,{}),simulator:n,vehicleVisualDev:()=>s.jsx(mo,{})}[e](),lbl=go[e]?evT(go[e].fr,go[e].en,lang):e;return s.jsx(_n,{label:lbl,children:s.jsx(h.Suspense,{fallback:null,children:a})})}function fo(e,t){return s.jsx(EVPageView,{page:e,onNavigate:t})}const po="_container_16l69_1",yo="_toast_16l69_14",_o="_message_16l69_39",xo="_dismiss_16l69_45",ce={container:po,toast:yo,message:_o,dismiss:xo},vo={error:es,success:Jt,info:Xe},jo={error:"var(--color-grid-import)",success:"var(--color-charging)",info:"var(--color-vehicle)"};function bo({toast:e,onDismiss:t}){const lang=useEvLang(),fr=lang==="fr",n=vo[e.type],r=jo[e.type];return s.jsxs("div",{className:ce.toast,"data-type":e.type,children:[s.jsx(n,{size:18,style:{color:r,flexShrink:0}}),s.jsx(f,{size:"2",className:ce.message,children:trBackend(e.message,lang)}),s.jsx("button",{type:"button",className:ce.dismiss,onClick:t,"aria-label":fr?"Fermer":"Dismiss",children:s.jsx(Qe,{size:14})})]})}function So(){const{toasts:e,removeToast:t}=O();return e.length===0?null:s.jsx("div",{className:ce.container,children:e.map(n=>s.jsx(bo,{toast:n,onDismiss:()=>t(n.id)},n.id))})}const wo=import.meta,Mo=()=>R(()=>import("./vendor-data-XEb-PM-R.js").then(e=>e.i),__vite__mapDeps([6,1])).then(e=>({default:e.ReactQueryDevtools}));var Re;const No=(Re=wo.env)!=null&&Re.DEV?h.lazy(Mo):()=>null,Co=h.lazy(()=>R(()=>import("./WizardRouter-BG7hMVUZ.js"),__vite__mapDeps([21,1,22,3,4,5,12,6,2,13,23,19])).then(e=>({default:e.WizardRouter}))),Eo=h.lazy(()=>R(()=>import("./PluginSetupRouter-B8f-OVM-.js"),__vite__mapDeps([24,1,12,6,2,4,5,3,13,22,23,18])).then(e=>({default:e.PluginSetupRouter})));function ko(){const{route:e,navigate:t}=Ce(),n=m.wizard.status.useQuery(void 0,{enabled:e.type!=="wizard",retry:!1});return h.useEffect(()=>{var r;e.type!=="wizard"&&((r=n.data)!=null&&r.firstRun)&&t({type:"wizard"})},[e,n.data,t]),null}function Wo(e,t,n){if(e.type==="pluginSetup")return s.jsx(Eo,{pluginId:e.pluginId});if(e.type==="wizard")return s.jsx(Co,{onComplete:()=>t({type:"app",page:"dashboard"})});const r=e.type==="app"?e.page:"dashboard";return s.jsx(EVAppLayout,{activePage:r,onNavigate:n.onNavigate,authMode:n.authMode,onLogout:n.onLogout,children:fo(r,n.onNavigate)})}function Lo(){const[e,t]=h.useState(()=>globalThis.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light");h.useEffect(()=>{const i=globalThis.matchMedia("(prefers-color-scheme: dark)"),o=c=>{t(c.matches?"dark":"light")};return t(i.matches?"dark":"light"),i.addEventListener("change",o),()=>{i.removeEventListener("change",o)}},[]);const{route:n,navigate:r}=Ce(),a=h.useCallback(i=>r({type:"app",page:i}),[r]);return s.jsx(Wt,{appearance:e,children:s.jsxs(jn,{children:[s.jsx(Ts,{children:({authMode:i,onLogout:o})=>s.jsxs(s.Fragment,{children:[s.jsx(Is,{}),s.jsx(ko,{}),s.jsx(h.Suspense,{fallback:null,children:Wo(n,r,{onNavigate:a,authMode:i,onLogout:o})})]})}),s.jsx(So,{})]})})}function To(){return s.jsx(m.Provider,{client:rs,queryClient:V,children:s.jsxs(Vt,{client:V,children:[s.jsx(Lo,{}),s.jsx(h.Suspense,{children:s.jsx(No,{})})]})})}const wt=document.getElementById("root");if(!wt)throw new Error("Missing root element");kt.createRoot(wt).render(s.jsx(h.StrictMode,{children:s.jsx(To,{})}));export{De as A,$o as B,q as C,_n as E,EVLangToggle,le as S,Jo as a,Zo as b,Xo as c,ut as d,Yo as e,Oo as f,Uo as g,Ee as h,Ce as i,qo as j,Bo as k,Vo as l,Do as m,it as n,Br as o,Ro as p,Ho as q,Go as r,Qo as s,m as t,Vr as u,Ko as v,Fo as w,ec as x,tc as y,O as z,evT,getEvLang,setEvLang,trBackend,useEvLang};

// Integrated into the verified deployed entry bundle using its existing React
// and tRPC bindings. No historical client source is rebuilt or substituted.
function EVExternalChargingControl({ vehicleId, lastUpdated, showAge = true }) {
  const lang = useEvLang();
  const fr = lang === "fr";
  const query = m.config.externalCharging.get.useQuery({ vehicleId }, {
    staleTime: 15000,
    refetchInterval: 30000,
    retry: 1,
  });
  const utils = m.useUtils();
  const [editing, setEditing] = h.useState(false);
  const [choice, setChoice] = h.useState("external");
  const saving = h.useRef(false);
  const mutation = m.config.externalCharging.set.useMutation({
    networkMode: "always",
    retry: false,
    onMutate: () => {
      if (!navigator.onLine) throw new Error(getEvLang() === "en" ? "Offline" : "Hors ligne");
    },
    onSuccess: async (ownership, { vehicleId: savedVehicleId }) => {
      const key = { vehicleId: savedVehicleId };
      // An older poll must not replace the ownership confirmed by this write.
      await utils.config.externalCharging.get.cancel(key);
      utils.config.externalCharging.get.setData(key, ownership);
      setEditing(false);
    },
    onSettled: () => {
      saving.current = false;
    },
  });
  const id = h.useId();
  const buttonStyle = {
    cursor: "pointer",
    padding: "10px 14px",
    minHeight: 44,
    minWidth: 44,
    borderRadius: 12,
    border: "1px solid var(--gray-7)",
    background: "var(--gray-3)",
    color: "var(--gray-12)",
    font: "inherit",
    fontSize: 14,
  };
  const external = query.data?.external;
  return s.jsxs("section", {
    "aria-label": fr ? "Contrôle de la charge" : "Charging control",
    "data-testid": "external-charging-control",
    style: {
      margin: "8px 0 12px",
      padding: 12,
      borderRadius: 12,
      border: "1px solid var(--cyan-7)",
      background: "var(--cyan-2)",
      color: "var(--gray-12)",
    },
    children: [
      showAge && s.jsx(EVDataAge, { lastUpdated }),
      s.jsxs("div", {
        style: {
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 8,
        },
        children: [
          s.jsx("strong", {
            style: { fontSize: 13 },
            children: query.isError
              ? (fr ? "Contrôle de charge indisponible" : "Charging control unavailable")
              : (query.data?.label ? trBackend(query.data.label, lang) : (fr ? "Chargement du contrôle de charge…" : "Loading charging control…")),
          }),
          !editing && query.data &&
          s.jsx("button", {
            type: "button",
            style: buttonStyle,
            onClick: () => {
              setChoice(external ? "external" : "evsolar");
              mutation.reset();
              setEditing(true);
            },
            children: fr ? "Modifier" : "Edit",
          }),
        ],
      }),
      query.data && s.jsx("p", {
        style: { fontSize: 12, margin: "6px 0 0", lineHeight: 1.5 },
        children: external
          ? (fr ? "E.V. Solar ne réveille pas et ne pilote pas ce véhicule. Les relevés peuvent dater s'il est en veille." : "E.V. Solar does not wake or control this car. Readings may be outdated while it is asleep.")
          : (fr ? "E.V. Solar pilote la charge selon le mode choisi ci-dessous." : "E.V. Solar controls charging using the mode selected below."),
      }),
      query.isError &&
      s.jsx("button", {
        type: "button",
        style: buttonStyle,
        onClick: () => query.refetch(),
        children: fr ? "Réessayer" : "Retry",
      }),
      editing && s.jsxs("form", {
        onSubmit: (event) => {
          event.preventDefault();
          if (saving.current) return;
          saving.current = true;
          mutation.mutate({ vehicleId, external: choice === "external" });
        },
        style: { marginTop: 12 },
        children: [
          s.jsx("label", {
            htmlFor: id,
            style: { display: "block", fontSize: 12, marginBottom: 6 },
            children: fr ? "Charge pilotée par" : "Charging controlled by",
          }),
          s.jsxs("select", {
            id,
            value: choice,
            disabled: mutation.isPending,
            onChange: (event) => setChoice(event.target.value),
            style: { ...buttonStyle, width: "100%", fontSize: 16 },
            children: [
              s.jsx("option", {
                value: "external",
                children: fr ? "Chargeur externe (Fronius, etc.)" : "External charger (Fronius, etc.)",
              }),
              s.jsx("option", { value: "evsolar", children: "E.V. Solar" }),
            ],
          }),
          choice === "evsolar" && external &&
          s.jsx("p", {
            style: { fontSize: 12, lineHeight: 1.5 },
            children: fr
              ? "Enregistrer autorise E.V. Solar à réveiller le véhicule et piloter la charge."
              : "Saving allows E.V. Solar to wake the car and control charging.",
          }),
          s.jsxs("div", {
            style: { display: "flex", gap: 8, marginTop: 10 },
            children: [
              s.jsx("button", {
                type: "submit",
                disabled: mutation.isPending,
                style: buttonStyle,
                children: mutation.isPending ? (fr ? "Enregistrement…" : "Saving…") : (fr ? "Enregistrer" : "Save"),
              }),
              s.jsx("button", {
                type: "button",
                disabled: mutation.isPending,
                style: buttonStyle,
                onClick: () => setEditing(false),
                children: fr ? "Annuler" : "Cancel",
              }),
            ],
          }),
          mutation.isError &&
          s.jsx("p", {
            role: "alert",
            style: { color: "var(--red-11)", fontSize: 12 },
            children: fr
              ? "Impossible de confirmer l'enregistrement du réglage. Veuillez réessayer."
              : "Could not confirm that your setting was saved. Please try again.",
          }),
        ],
      }),
    ],
  });
}

function EVDataAge({ lastUpdated, children }) {
  const lang = useEvLang();
  const fr = lang === "fr";
  const [now, setNow] = h.useState(Date.now);
  h.useEffect(() => {
    const refreshAge = () => setNow(Date.now());
    const refreshVisibleAge = () => {
      if (document.visibilityState === "visible") refreshAge();
    };
    const timer = setInterval(refreshAge, 60000);
    document.addEventListener("visibilitychange", refreshVisibleAge);
    window.addEventListener("pageshow", refreshAge);
    window.addEventListener("focus", refreshAge);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshVisibleAge);
      window.removeEventListener("pageshow", refreshAge);
      window.removeEventListener("focus", refreshAge);
    };
  }, []);
  const parsed = Date.parse(lastUpdated || "");
  const valid = Number.isFinite(parsed) && parsed <= now + 60000;
  const minutes = valid
    ? Math.max(0, Math.floor((now - parsed) / 60000))
    : null;
  const age = minutes === null
    ? (fr ? "Aucun relevé du véhicule disponible" : "No vehicle readings available")
    : minutes < 1
    ? (fr ? "Dernière mise à jour à l'instant" : "Last updated just now")
    : minutes < 60
    ? (fr ? `Dernière mise à jour il y a ${minutes} min` : `Last updated ${minutes} min ago`)
    : minutes < 1440
    ? (fr ? `Dernière mise à jour il y a ${Math.floor(minutes / 60)} h` : `Last updated ${Math.floor(minutes / 60)} h ago`)
    : (fr ? `Dernière mise à jour il y a ${Math.floor(minutes / 1440)} j` : `Last updated ${Math.floor(minutes / 1440)} d ago`);
  const isStale = minutes !== null && minutes >= 2;
  const message = age + (isStale ? (fr ? " · Données potentiellement obsolètes" : " · Data may be out of date") : "");
  if (children) {
    return children({ message, isStale, isValid: valid, timestamp: parsed });
  }
  return s.jsx("span", {
    style: {
      display: "block",
      fontSize: 12,
      color: "var(--gray-11)",
      lineHeight: 1.5,
      marginBottom: 6,
    },
    title: valid ? new Date(parsed).toLocaleString(fr ? "fr-FR" : undefined) : undefined,
    children: message,
  });
}
function EVChargingMode({ vehicleId, mode, compact = false }) {
  const lang = useEvLang();
  const fr = lang === "fr";
  const query = m.config.externalCharging.get.useQuery({ vehicleId }, {
    staleTime: 15000,
    refetchInterval: 30000,
    retry: 1,
  });
  if (!query.data) {
    return s.jsx("span", {
      style: { fontSize: 11 },
      children: query.isError
        ? (fr ? "Contrôle de charge indisponible" : "Charging control unavailable")
        : (fr ? "Chargement du contrôle de charge…" : "Loading charging control…"),
    });
  }
  if (query.data.external) {
    return s.jsx("span", {
      className: compact ? x.compactMode : undefined,
      style: {
        fontSize: 11,
        color: "var(--cyan-11)",
        whiteSpace: "normal",
        maxWidth: "100%",
      },
      children: fr ? "Contrôlé par un chargeur externe" : "Controlled by an external charger",
    });
  }
  return compact
    ? s.jsx("span", { className: x.compactMode, children: evModeLabel(mode, lang) })
    : s.jsx(qa, { mode });
}
function EVManagedModes({ vehicleId, children }) {
  const query = m.config.externalCharging.get.useQuery({ vehicleId }, {
    staleTime: 15000,
    refetchInterval: 30000,
    retry: 1,
  });
  return query.data && !query.data.external ? children : null;
}

function EVPreservedAppearance(state) {
  const [appearance, setAppearance] = h.useState(null);
  h.useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    setAppearance(null);
    fetch('/api/vehicle-appearance?vehicleId=' + encodeURIComponent(state.vehicleId), {signal:controller.signal,cache:'no-store'})
      .then(r => r.ok ? r.json() : null)
      .then(value => { if (!controller.signal.aborted && value) setAppearance({id:state.vehicleId,...value}); })
      .catch(() => {}).finally(() => clearTimeout(timeout));
    return () => {clearTimeout(timeout);controller.abort();};
  }, [state.vehicleId]);
  if (!appearance || appearance.id !== state.vehicleId) return state;
  const result = {...state};
  for (const key of ['carType','exteriorColor','wheelType']) {
    if (!result[key] && typeof appearance[key] === 'string') result[key] = appearance[key];
  }
  return result;
}

// Minimalist Apple/Tesla-inspired Gate Automation card integrated into the
// E.V. Solar home dashboard bundle using existing React (`h`), JSX (`s`),
// Radix Card (`D`), Toast (`O`), language hook (`useEvLang`), and tRPC (`m`).
function EVGateControlCard() {
  const lang = useEvLang();
  const fr = lang === "fr";
  const { addToast } = O();
  const utils = m.useUtils();
  const query = m.gate.status.useQuery(void 0, {
    staleTime: 4000,
    refetchInterval: 8000,
    retry: 1,
  });

  const [cooldownLeft, setCooldownLeft] = h.useState(0);
  const serverCooldown = query.data?.cooldownRemainingSeconds ?? 0;

  h.useEffect(() => {
    setCooldownLeft(serverCooldown);
    if (serverCooldown <= 0) return;
    const startedAt = Date.now();
    const timer = setInterval(() => {
      const elapsed = Math.floor((Date.now() - startedAt) / 1000);
      const next = Math.max(0, serverCooldown - elapsed);
      setCooldownLeft(next);
      if (next <= 0) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [serverCooldown, query.dataUpdatedAt]);

  const toggleMutation = m.gate.setEnabled.useMutation({
    onSuccess: (nextStatus) => {
      utils.gate.status.setData(void 0, nextStatus);
    },
    onError: (err) => {
      const cur = getEvLang();
      addToast(
        (err?.message ? trBackend(err.message, cur) : "") ||
          (cur === "fr"
            ? "Impossible de modifier l'automatisation du portail"
            : "Unable to update gate automation"),
        "error",
      );
    },
  });

  const openMutation = m.gate.openManual.useMutation({
    onSuccess: (res) => {
      const cur = getEvLang();
      if (typeof res?.cooldownRemainingSeconds === "number") {
        setCooldownLeft(res.cooldownRemainingSeconds);
      }
      utils.gate.status.invalidate();
      if (res?.triggered) {
        addToast(
          res.dryRun
            ? (cur === "fr"
              ? "Simulation : ouverture du portail journalisée (Dry-Run)"
              : "Dry-run: gate opening logged without relay action")
            : (cur === "fr"
              ? "Ouverture du portail déclenchée"
              : "Gate opening triggered"),
          "success",
        );
      } else if (res?.ignoredReason === "cooldown") {
        addToast(
          cur === "fr"
            ? `Sécurité anti-rebond active (${res.cooldownRemainingSeconds} s)`
            : `Safety cooldown active (${res.cooldownRemainingSeconds}s)`,
          "info",
        );
      }
    },
    onError: (err) => {
      const cur = getEvLang();
      addToast(
        (err?.message ? trBackend(err.message, cur) : "") ||
          (cur === "fr"
            ? "Échec de la commande DoorBird"
            : "DoorBird gate command failed"),
        "error",
      );
    },
  });

  if (query.isLoading && !query.data) return null;
  if (query.isError && !query.data) return null;
  const data = query.data;
  if (!data) return null;

  const enabled = Boolean(data.enabled);
  const dryRun = Boolean(data.dryRun);
  const inCooldown = cooldownLeft > 0;
  const manualDisabled = inCooldown || openMutation.isPending ||
    (!dryRun && !data.doorbirdConfigured);

  const reasonLabel = (reason) => {
    if (reason === "departure") return fr ? "Départ" : "Departure";
    if (reason === "arrival") return fr ? "Arrivée" : "Arrival";
    return fr ? "Manuel" : "Manual";
  };

  const formatTriggerTime = (iso) => {
    if (!iso) return "";
    try {
      const d = new Date(iso);
      const now = new Date();
      const sameDay = d.toDateString() === now.toDateString();
      const timeStr = d.toLocaleTimeString(fr ? "fr-FR" : "en-GB", {
        hour: "2-digit",
        minute: "2-digit",
      });
      if (sameDay) return timeStr;
      const dateStr = d.toLocaleDateString(fr ? "fr-FR" : "en-GB", {
        day: "2-digit",
        month: "2-digit",
      });
      return `${dateStr} ${timeStr}`;
    } catch {
      return "";
    }
  };

  const last = data.lastTrigger;
  const lastSummary = last
    ? `${formatTriggerTime(last.timestamp)} · ${last.vehicleName} (${
      reasonLabel(last.reason)
    })${last.dryRun ? " [Dry-Run]" : ""}`
    : (fr ? "Aucun déclenchement récent" : "No recent trigger");

  return s.jsx(D, {
    "data-testid": "gate-control-card",
    children: s.jsxs("div", {
      style: {
        display: "flex",
        flexDirection: "column",
        gap: 12,
      },
      children: [
        s.jsxs("div", {
          style: {
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            flexWrap: "wrap",
          },
          children: [
            s.jsxs("div", {
              style: {
                display: "flex",
                alignItems: "center",
                gap: 10,
                minWidth: 0,
              },
              children: [
                s.jsx("span", {
                  "aria-hidden": "true",
                  style: {
                    width: 36,
                    height: 36,
                    borderRadius: 10,
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                    background: enabled
                      ? "var(--green-a3, rgba(48, 164, 108, 0.14))"
                      : "var(--gray-a3)",
                    color: enabled ? "var(--green-11)" : "var(--gray-10)",
                    transition: "background 160ms ease, color 160ms ease",
                  },
                  children: s.jsxs("svg", {
                    width: 18,
                    height: 18,
                    viewBox: "0 0 24 24",
                    fill: "none",
                    stroke: "currentColor",
                    strokeWidth: 1.9,
                    strokeLinecap: "round",
                    strokeLinejoin: "round",
                    children: [
                      s.jsx("rect", { x: 3, y: 5, width: 8, height: 14, rx: 1.5 }),
                      s.jsx("rect", { x: 13, y: 5, width: 8, height: 14, rx: 1.5 }),
                      s.jsx("path", { d: "M7 9v6M17 9v6" }),
                    ],
                  }),
                }),
                s.jsxs("div", {
                  style: { minWidth: 0 },
                  children: [
                    s.jsxs("div", {
                      style: {
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        flexWrap: "wrap",
                      },
                      children: [
                        s.jsx("strong", {
                          style: {
                            fontSize: 15,
                            fontWeight: 600,
                            letterSpacing: "-0.01em",
                            color: "var(--gray-12)",
                          },
                          children: fr ? "Portail automatique" : "Automatic Gate",
                        }),
                        dryRun && s.jsx("span", {
                          style: {
                            fontSize: 11,
                            fontWeight: 600,
                            padding: "2px 7px",
                            borderRadius: 999,
                            background: "var(--amber-a3)",
                            color: "var(--amber-11)",
                            letterSpacing: "0.02em",
                          },
                          children: "DRY-RUN",
                        }),
                      ],
                    }),
                    s.jsx("div", {
                      style: {
                        fontSize: 12,
                        color: "var(--gray-11)",
                        marginTop: 2,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      },
                      children: lastSummary,
                    }),
                  ],
                }),
              ],
            }),
            s.jsxs("div", {
              style: {
                display: "flex",
                alignItems: "center",
                gap: 10,
                marginLeft: "auto",
              },
              children: [
                s.jsx("button", {
                  type: "button",
                  "data-testid": "gate-manual-open-button",
                  disabled: manualDisabled,
                  onClick: () => openMutation.mutate(),
                  style: {
                    cursor: manualDisabled ? "not-allowed" : "pointer",
                    opacity: manualDisabled ? 0.62 : 1,
                    minHeight: 36,
                    padding: "0 13px",
                    borderRadius: 10,
                    border: "1px solid var(--gray-a6, var(--gray-6))",
                    background: "var(--gray-a3)",
                    color: "var(--gray-12)",
                    font: "inherit",
                    fontSize: 13,
                    fontWeight: 500,
                    whiteSpace: "nowrap",
                    transition: "opacity 150ms ease, background 150ms ease",
                  },
                  children: openMutation.isPending
                    ? (fr ? "Ouverture…" : "Opening…")
                    : inCooldown
                    ? (fr ? `Sécurité · ${cooldownLeft} s` : `Cooldown · ${cooldownLeft}s`)
                    : (fr ? "Ouvrir le portail" : "Open gate"),
                }),
                s.jsx("button", {
                  type: "button",
                  role: "switch",
                  "data-testid": "gate-automation-toggle",
                  "aria-checked": enabled,
                  "aria-label": fr
                    ? "Activer l'ouverture automatique du portail"
                    : "Enable automatic gate opening",
                  disabled: toggleMutation.isPending,
                  onClick: () => toggleMutation.mutate({ enabled: !enabled }),
                  style: {
                    position: "relative",
                    width: 46,
                    height: 28,
                    padding: 2,
                    borderRadius: 999,
                    border: "none",
                    cursor: toggleMutation.isPending ? "wait" : "pointer",
                    background: enabled ? "var(--green-9)" : "var(--gray-a5, var(--gray-6))",
                    transition: "background 180ms ease",
                    flexShrink: 0,
                  },
                  children: s.jsx("span", {
                    "aria-hidden": "true",
                    style: {
                      display: "block",
                      width: 24,
                      height: 24,
                      borderRadius: "50%",
                      background: "#ffffff",
                      boxShadow: "0 1px 3px rgba(0, 0, 0, 0.25)",
                      transform: enabled ? "translateX(18px)" : "translateX(0px)",
                      transition: "transform 180ms cubic-bezier(0.2, 0.85, 0.32, 1.1)",
                    },
                  }),
                }),
              ],
            }),
          ],
        }),
        data.vehicles && data.vehicles.length > 0 && s.jsx("div", {
          style: {
            display: "flex",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 8,
            paddingTop: 10,
            borderTop: "1px solid var(--gray-a4, var(--gray-4))",
          },
          children: data.vehicles.map((veh) =>
            s.jsxs("span", {
              key: veh.vehicleId,
              style: {
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                fontSize: 12,
                padding: "4px 10px",
                borderRadius: 999,
                background: "var(--gray-a3)",
                color: "var(--gray-12)",
              },
              children: [
                s.jsx("span", {
                  "aria-hidden": "true",
                  style: {
                    width: 7,
                    height: 7,
                    borderRadius: "50%",
                    background: veh.atHome ? "var(--green-9)" : "var(--gray-9)",
                  },
                }),
                s.jsx("strong", {
                  style: { fontWeight: 500 },
                  children: veh.name,
                }),
                s.jsx("span", {
                  style: { color: "var(--gray-11)" },
                  children: `· ${
                    veh.atHome
                      ? (fr ? "Maison" : "Home")
                      : (fr ? "Extérieur" : "Away")
                  }${
                    veh.keyPaired === false
                      ? (fr ? " (clé à appairer)" : " (pair key)")
                      : ""
                  }`,
                }),
              ],
            }, veh.vehicleId)
          ),
        }),
      ],
    }),
  });
}
