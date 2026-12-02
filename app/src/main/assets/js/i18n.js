/**
 * CyberTruck GPS - interface languages: es, en, fr, de, it.
 * Static texts use data-i18n / data-i18n-ph / data-i18n-title attributes;
 * dynamic texts call CtI18n.t(key, vars). Each entry: [es, en, fr, de, it].
 *
 * Spoken prompts are Spanish only for now; in other languages the on-screen
 * texts are translated and the voice keeps speaking Spanish.
 */
'use strict';

window.CtI18n = (function () {
  const LANGS = ['es', 'en', 'fr', 'de', 'it'];
  const TAGS = { es: 'es-ES', en: 'en-GB', fr: 'fr-FR', de: 'de-DE', it: 'it-IT' };
  const NAMES = { es: 'Español', en: 'English', fr: 'Français', de: 'Deutsch', it: 'Italiano' };
  const D = {
    // status
    gps_waiting: ['GPS: ESPERANDO SEÑAL…', 'GPS: WAITING FOR SIGNAL…', 'GPS : EN ATTENTE DU SIGNAL…', 'GPS: WARTE AUF SIGNAL…', 'GPS: IN ATTESA DI SEGNALE…'],
    gps_denied: ['GPS: PERMISO DENEGADO', 'GPS: PERMISSION DENIED', 'GPS : AUTORISATION REFUSÉE', 'GPS: BERECHTIGUNG VERWEIGERT', 'GPS: PERMESSO NEGATO'],
    gps_unavailable: ['GPS: NO DISPONIBLE', 'GPS: UNAVAILABLE', 'GPS : INDISPONIBLE', 'GPS: NICHT VERFÜGBAR', 'GPS: NON DISPONIBILE'],
    gps_active: ['GPS ACTIVO · PRECISIÓN {acc}', 'GPS ACTIVE · ACCURACY {acc}', 'GPS ACTIF · PRÉCISION {acc}', 'GPS AKTIV · GENAUIGKEIT {acc}', 'GPS ATTIVO · PRECISIONE {acc}'],
    gps_accuracy: ['Precisión GPS: {acc}', 'GPS accuracy: {acc}', 'Précision GPS : {acc}', 'GPS-Genauigkeit: {acc}', 'Precisione GPS: {acc}'],
    no_data: ['sin dato', 'no data', 'pas de donnée', 'keine Daten', 'nessun dato'],
    perm_toast: ['Sin permiso de ubicación. Actívalo en los ajustes de Android.', 'No location permission. Enable it in Android settings.', 'Pas d’autorisation de localisation. Activez-la dans les réglages Android.', 'Keine Standortberechtigung. In den Android-Einstellungen aktivieren.', 'Nessun permesso di posizione. Attivalo nelle impostazioni di Android.'],
    // banner
    route: ['RUTA:', 'ROUTE:', 'ITINÉRAIRE :', 'ROUTE:', 'PERCORSO:'],
    next: ['SIGUIENTE:', 'NEXT:', 'ENSUITE :', 'NÄCHSTES:', 'PROSSIMO:'],
    no_dest: ['SIN DESTINO', 'NO DESTINATION', 'AUCUNE DESTINATION', 'KEIN ZIEL', 'NESSUNA DESTINAZIONE'],
    press_search: ['Pulsa MENÚ › BUSCAR para elegir destino.', 'Tap MENU › FIND to choose a destination.', 'Touchez MENU › CHERCHER pour choisir une destination.', 'MENÜ › SUCHEN tippen, um ein Ziel zu wählen.', 'Tocca MENU › CERCA per scegliere una destinazione.'],
    ready_hint: ['{km} km hasta {dest}. Pulsa INICIAR RUTA.', '{km} km to {dest}. Tap START ROUTE.', '{km} km jusqu’à {dest}. Touchez DÉMARRER.', '{km} km bis {dest}. Tippe auf ROUTE STARTEN.', '{km} km a {dest}. Tocca AVVIA PERCORSO.'],
    ready: ['LISTO', 'READY', 'PRÊT', 'BEREIT', 'PRONTO'],
    then: ['LUEGO', 'THEN', 'PUIS', 'DANN', 'POI'],
    exit: ['SALIDA', 'EXIT', 'SORTIE', 'AUSFAHRT', 'USCITA'],
    // toolbars
    menu: ['MENÚ', 'MENU', 'MENU', 'MENÜ', 'MENU'],
    search: ['BÚSQUEDA', 'SEARCH', 'RECHERCHE', 'SUCHE', 'CERCA'],
    map3d: ['MAPA 3D', '3D MAP', 'CARTE 3D', '3D-KARTE', 'MAPPA 3D'],
    map2d: ['MAPA 2D', '2D MAP', 'CARTE 2D', '2D-KARTE', 'MAPPA 2D'],
    radars: ['RADARES', 'CAMERAS', 'RADARS', 'BLITZER', 'AUTOVELOX'],
    settings: ['AJUSTES', 'SETTINGS', 'RÉGLAGES', 'EINSTELL.', 'IMPOSTAZ.'],
    layers: ['CAPAS', 'LAYERS', 'COUCHES', 'EBENEN', 'LIVELLI'],
    sound: ['SONIDO', 'SOUND', 'SON', 'TON', 'AUDIO'],
    muted: ['MUDO', 'MUTED', 'MUET', 'STUMM', 'MUTO'],
    pois: ['POI', 'POI', 'POI', 'POI', 'POI'],
    recenter: ['RE-CENTRAR', 'RE-CENTER', 'RECENTRER', 'ZENTRIEREN', 'RICENTRA'],
    heading_up: ['MARCHA', 'HEADING', 'CAP', 'FAHRTR.', 'DIREZ.'],
    north_up: ['NORTE', 'NORTH', 'NORD', 'NORDEN', 'NORD'],
    zoom_auto: ['AUTO', 'AUTO', 'AUTO', 'AUTO', 'AUTO'],
    zoom_fixed: ['FIJO', 'FIXED', 'FIXE', 'FEST', 'FISSO'],
    compass_hint: ['Brújula: sentido de la marcha / norte arriba', 'Compass: heading up / north up', 'Boussole : cap en haut / nord en haut', 'Kompass: Fahrtrichtung / Norden oben', 'Bussola: direzione di marcia / nord in alto'],
    choose_dest: ['ELIGE UN DESTINO', 'CHOOSE A DESTINATION', 'CHOISISSEZ UNE DESTINATION', 'ZIEL WÄHLEN', 'SCEGLI UNA DESTINAZIONE'],
    start_route: ['INICIAR RUTA', 'START ROUTE', 'DÉMARRER', 'ROUTE STARTEN', 'AVVIA PERCORSO'],
    end_route: ['FINALIZAR RUTA', 'END ROUTE', 'TERMINER', 'ROUTE BEENDEN', 'TERMINA PERCORSO'],
    // cockpit
    speed: ['VELOCIDAD:', 'SPEED:', 'VITESSE :', 'TEMPO:', 'VELOCITÀ:'],
    dist_dest: ['DISTANCIA DESTINO:', 'DISTANCE TO GO:', 'DISTANCE RESTANTE :', 'RESTSTRECKE:', 'DISTANZA RESIDUA:'],
    time: ['TIEMPO:', 'TIME:', 'TEMPS :', 'ZEIT:', 'TEMPO:'],
    current_street: ['CALLE ACTUAL:', 'CURRENT ROAD:', 'RUE ACTUELLE :', 'AKTUELLE STRASSE:', 'STRADA ATTUALE:'],
    driving_time: ['Conducción:', 'Driving:', 'Conduite :', 'Fahrzeit:', 'Guida:'],
    igo_speed: ['VELOCIDAD', 'SPEED', 'VITESSE', 'TEMPO', 'VELOCITÀ'],
    igo_dist: ['DISTANCIA', 'DISTANCE', 'DISTANCE', 'DISTANZ', 'DISTANZA'],
    igo_eta: ['LLEGADA', 'ARRIVAL', 'ARRIVÉE', 'ANKUNFT', 'ARRIVO'],
    limit: ['LÍMITE', 'LIMIT', 'LIMITE', 'LIMIT', 'LIMITE'],
    // side panel
    panel_title: ['PANEL Y AJUSTES', 'PANEL & SETTINGS', 'PANNEAU ET RÉGLAGES', 'PANEL & EINSTELLUNGEN', 'PANNELLO E IMPOSTAZIONI'],
    language: ['IDIOMA', 'LANGUAGE', 'LANGUE', 'SPRACHE', 'LINGUA'],
    routing_engine: ['MOTOR DE RUTAS', 'ROUTING ENGINE', 'MOTEUR D’ITINÉRAIRE', 'ROUTING-DIENST', 'MOTORE DI PERCORSO'],
    osrm_opt: ['OSRM · perfil COCHE (sin restricciones de camión)', 'OSRM · CAR profile (no truck restrictions)', 'OSRM · profil VOITURE (sans restrictions PL)', 'OSRM · PKW-Profil (ohne LKW-Beschränkungen)', 'OSRM · profilo AUTO (senza limiti camion)'],
    ors_opt: ['OpenRouteService · CAMIÓN (driving-hgv, requiere clave)', 'OpenRouteService · TRUCK (driving-hgv, needs key)', 'OpenRouteService · POIDS LOURD (driving-hgv, clé requise)', 'OpenRouteService · LKW (driving-hgv, Schlüssel nötig)', 'OpenRouteService · CAMION (driving-hgv, serve chiave)'],
    ors_key: ['Clave API de OpenRouteService (se guarda solo en este dispositivo)', 'OpenRouteService API key (stored only on this device)', 'Clé API OpenRouteService (enregistrée uniquement sur cet appareil)', 'OpenRouteService-API-Schlüssel (nur auf diesem Gerät gespeichert)', 'Chiave API OpenRouteService (salvata solo su questo dispositivo)'],
    save: ['GUARDAR', 'SAVE', 'ENREGISTRER', 'SPEICHERN', 'SALVA'],
    avg_speed: ['Velocidad media del camión para el ETA (km/h)', 'Average truck speed for the ETA (km/h)', 'Vitesse moyenne du camion pour l’ETA (km/h)', 'Durchschnittstempo des LKW für die ETA (km/h)', 'Velocità media del camion per l’ETA (km/h)'],
    camera_alerts: ['Avisos de radares de OpenStreetMap', 'Speed camera alerts from OpenStreetMap', 'Alertes radars OpenStreetMap', 'Blitzerwarnungen aus OpenStreetMap', 'Avvisi autovelox da OpenStreetMap'],
    truck_max: ['Velocidad máxima del camión (km/h)', 'Truck maximum speed (km/h)', 'Vitesse maximale du camion (km/h)', 'LKW-Höchstgeschwindigkeit (km/h)', 'Velocità massima del camion (km/h)'],
    speed_warn: ['Aviso de exceso de velocidad', 'Speeding warning', 'Alerte de survitesse', 'Warnung bei Geschwindigkeitsüberschreitung', 'Avviso di eccesso di velocità'],
    vehicle: ['VEHÍCULO', 'VEHICLE', 'VÉHICULE', 'FAHRZEUG', 'VEICOLO'],
    vehicle_note: ['(solo se usa con OpenRouteService)', '(used only with OpenRouteService)', '(utilisé seulement avec OpenRouteService)', '(nur mit OpenRouteService)', '(usato solo con OpenRouteService)'],
    height: ['ALTURA (M)', 'HEIGHT (M)', 'HAUTEUR (M)', 'HÖHE (M)', 'ALTEZZA (M)'],
    weight: ['PESO / MMA (T)', 'WEIGHT (T)', 'POIDS / PTAC (T)', 'GEWICHT (T)', 'PESO (T)'],
    length: ['LONGITUD (M)', 'LENGTH (M)', 'LONGUEUR (M)', 'LÄNGE (M)', 'LUNGHEZZA (M)'],
    width: ['ANCHURA (M)', 'WIDTH (M)', 'LARGEUR (M)', 'BREITE (M)', 'LARGHEZZA (M)'],
    hazmat: ['Mercancías peligrosas (ADR)', 'Dangerous goods (ADR)', 'Matières dangereuses (ADR)', 'Gefahrgut (ADR)', 'Merci pericolose (ADR)'],
    timer_title: ['ASISTENTE DE TIEMPO DE CONDUCCIÓN', 'DRIVING TIME ASSISTANT', 'ASSISTANT TEMPS DE CONDUITE', 'LENKZEIT-ASSISTENT', 'ASSISTENTE TEMPO DI GUIDA'],
    state: ['Estado:', 'State:', 'État :', 'Status:', 'Stato:'],
    continuous: ['Continuo:', 'Continuous:', 'Continu :', 'Am Stück:', 'Continuo:'],
    driving: ['CONDUCIENDO', 'DRIVING', 'EN CONDUITE', 'FAHRT', 'IN GUIDA'],
    stopped: ['PARADO / PAUSA', 'STOPPED / BREAK', 'ARRÊT / PAUSE', 'STEHT / PAUSE', 'FERMO / PAUSA'],
    timer_note: ['Orientativo (referencia 4h30 del Reglamento CE 561/2006). No es un tacógrafo ni tiene validez legal.', 'Indicative only (4h30 reference of Regulation EC 561/2006). Not a tachograph, no legal value.', 'Indicatif (référence 4h30 du règlement CE 561/2006). Ce n’est pas un chronotachygraphe.', 'Nur zur Orientierung (4h30 nach VO (EG) 561/2006). Kein Fahrtenschreiber.', 'Indicativo (riferimento 4h30 Reg. CE 561/2006). Non è un tachigrafo.'],
    reset_timer: ['REINICIAR CONTADOR', 'RESET COUNTER', 'RÉINITIALISER', 'ZÄHLER ZURÜCKSETZEN', 'AZZERA CONTATORE'],
    radars_nearby: ['RADARES CERCANOS (OPENSTREETMAP)', 'NEARBY CAMERAS (OPENSTREETMAP)', 'RADARS PROCHES (OPENSTREETMAP)', 'BLITZER IN DER NÄHE (OPENSTREETMAP)', 'AUTOVELOX VICINI (OPENSTREETMAP)'],
    about: ['CyberTruck GPS · MIT · Mapas © OpenStreetMap contributors (ODbL) · Rutas: OSRM / OpenRouteService · Geocodificación: Nominatim · Radares y POI: OSM vía Overpass. Úsalo como apoyo: la señalización y la normativa vial siempre prevalecen.', 'CyberTruck GPS · MIT · Maps © OpenStreetMap contributors (ODbL) · Routing: OSRM / OpenRouteService · Geocoding: Nominatim · Cameras and POI: OSM via Overpass. Use it as an aid: road signs and traffic law always prevail.', 'CyberTruck GPS · MIT · Cartes © contributeurs OpenStreetMap (ODbL) · Itinéraires : OSRM / OpenRouteService · Géocodage : Nominatim · Radars et POI : OSM via Overpass. Aide uniquement : la signalisation et le code de la route priment.', 'CyberTruck GPS · MIT · Karten © OpenStreetMap-Mitwirkende (ODbL) · Routing: OSRM / OpenRouteService · Geocoding: Nominatim · Blitzer und POI: OSM über Overpass. Nur als Hilfe: Beschilderung und StVO haben Vorrang.', 'CyberTruck GPS · MIT · Mappe © contributori OpenStreetMap (ODbL) · Percorsi: OSRM / OpenRouteService · Geocodifica: Nominatim · Autovelox e POI: OSM via Overpass. Solo come aiuto: segnaletica e codice della strada prevalgono.'],
    voice_title: ['VOZ DE NAVEGACIÓN', 'NAVIGATION VOICE', 'VOIX DE GUIDAGE', 'NAVIGATIONSSTIMME', 'VOCE DI NAVIGAZIONE'],
    voice_male: ['HOMBRE', 'MALE', 'HOMME', 'MANN', 'UOMO'],
    voice_female: ['MUJER', 'FEMALE', 'FEMME', 'FRAU', 'DONNA'],
    voice_robot: ['ROBOT', 'ROBOT', 'ROBOT', 'ROBOTER', 'ROBOT'],
    voice_system: ['SISTEMA', 'SYSTEM', 'SYSTÈME', 'SYSTEM', 'SISTEMA'],
    volume: ['Volumen de la voz', 'Voice volume', 'Volume de la voix', 'Lautstärke der Stimme', 'Volume della voce'],
    test_voice: ['PROBAR VOZ', 'TEST VOICE', 'TESTER LA VOIX', 'STIMME TESTEN', 'PROVA VOCE'],
    street_names: ['Decir nombres de calles (voz del sistema)', 'Say street names (system voice)', 'Dire le nom des rues (voix système)', 'Straßennamen ansagen (Systemstimme)', 'Pronuncia i nomi delle strade (voce di sistema)'],
    voice_note: ['Voz del sistema (Android, texto a voz). Sale por el volumen MULTIMEDIA del teléfono.', 'System voice (Android text-to-speech). Uses the phone MEDIA volume.', 'Voix du système (synthèse vocale Android). Utilise le volume MULTIMÉDIA.', 'Systemstimme (Android-Sprachausgabe). Nutzt die MEDIEN-Lautstärke.', 'Voce di sistema (sintesi vocale Android). Usa il volume MULTIMEDIALE.'],
    map_title: ['MAPA Y CONDUCCIÓN', 'MAP & DRIVING', 'CARTE ET CONDUITE', 'KARTE & FAHRT', 'MAPPA E GUIDA'],
    heading_setting: ['Mapa en sentido de la marcha (si no, norte arriba)', 'Map rotates with heading (otherwise north up)', 'Carte orientée dans le sens de la marche (sinon nord en haut)', 'Karte in Fahrtrichtung (sonst Norden oben)', 'Mappa nella direzione di marcia (altrimenti nord in alto)'],
    eng_osrm: ['OSRM usa el perfil de COCHE: no tiene en cuenta altura, peso, longitud, ADR ni prohibiciones para camiones.', 'OSRM uses a CAR profile: no height, weight, length, ADR or truck bans.', 'OSRM utilise un profil VOITURE : ni hauteur, ni poids, ni longueur, ni ADR, ni interdictions PL.', 'OSRM nutzt ein PKW-Profil: keine Höhe, kein Gewicht, keine Länge, kein ADR, keine LKW-Verbote.', 'OSRM usa un profilo AUTO: niente altezza, peso, lunghezza, ADR o divieti camion.'],
    eng_ors_ok: ['Rutas de camión con OpenRouteService usando las medidas del vehículo. Aun así, verifica la señalización.', 'Truck routes with OpenRouteService using the vehicle dimensions. Always check road signs.', 'Itinéraires PL avec OpenRouteService selon les dimensions du véhicule. Vérifiez toujours la signalisation.', 'LKW-Routen mit OpenRouteService anhand der Fahrzeugmaße. Beschilderung trotzdem beachten.', 'Percorsi camion con OpenRouteService in base alle misure del veicolo. Controlla sempre la segnaletica.'],
    eng_ors_nokey: ['Falta la clave. Créala gratis en openrouteservice.org y pégala arriba. Sin clave no se pueden calcular rutas de camión.', 'Key missing. Create it for free at openrouteservice.org and paste it above.', 'Clé manquante. Créez-la gratuitement sur openrouteservice.org et collez-la ci-dessus.', 'Schlüssel fehlt. Kostenlos auf openrouteservice.org erstellen und oben einfügen.', 'Chiave mancante. Creala gratis su openrouteservice.org e incollala sopra.'],
    no_connection: ['sin conexión o el servidor no responde', 'no connection or the server does not answer', 'pas de connexion ou serveur muet', 'keine Verbindung oder Server antwortet nicht', 'nessuna connessione o il server non risponde'],
    gps_help: ['Sin señal GPS todavía. Activa la ubicación (alta precisión) y el permiso de la app.', 'No GPS signal yet. Turn on location (high accuracy) and the app permission.', 'Pas encore de GPS. Activez la localisation (haute précision) et l’autorisation.', 'Noch kein GPS. Standort (hohe Genauigkeit) und App-Berechtigung einschalten.', 'Ancora nessun GPS. Attiva la posizione (alta precisione) e il permesso.'],
    gps_retry: ['ACTIVAR GPS', 'ENABLE GPS', 'ACTIVER GPS', 'GPS AKTIVIEREN', 'ATTIVA GPS'],
    recents: ['RECIENTES', 'RECENT', 'RÉCENTS', 'ZULETZT', 'RECENTI'],
    view: ['VISTA', 'VIEW', 'AFFICHAGE', 'ANSICHT', 'VISTA'],
    hud_mode: ['HUD parabrisas', 'Windscreen HUD', 'HUD pare-brise', 'HUD Windschutz', 'HUD parabrezza'],
    m_search: ['BUSCAR DIRECCIÓN', 'FIND ADDRESS', 'CHERCHER ADRESSE', 'ADRESSE SUCHEN', 'CERCA INDIRIZZO'],
    m_search_sub: ['Escribe o dicta 🎤', 'Type or dictate 🎤', 'Tapez ou dictez 🎤', 'Tippen oder diktieren 🎤', 'Scrivi o detta 🎤'],
    m_places: ['LUGARES', 'PLACES', 'LIEUX', 'ORTE', 'LUOGHI'],
    m_places_sub: ['Áreas, parkings, logística', 'Services, parking, logistics', 'Aires, parkings, logistique', 'Rastplätze, Parken, Logistik', 'Aree, parcheggi, logistica'],
    m_recents_sub: ['Últimos destinos', 'Last destinations', 'Dernières destinations', 'Letzte Ziele', 'Ultime destinazioni'],
    m_route: ['RUTA', 'ROUTE', 'ITINÉRAIRE', 'ROUTE', 'PERCORSO'],
    m_settings: ['AJUSTES Y VISTA', 'SETTINGS & VIEW', 'RÉGLAGES ET AFFICHAGE', 'EINSTELLUNGEN & ANSICHT', 'IMPOSTAZIONI E VISTA'],
    m_settings_sub: ['Camión, voz, idioma, 2D/3D', 'Truck, voice, language, 2D/3D', 'Camion, voix, langue, 2D/3D', 'LKW, Stimme, Sprache, 2D/3D', 'Camion, voce, lingua, 2D/3D'],
    m_back: ['VOLVER AL MAPA', 'BACK TO MAP', 'RETOUR À LA CARTE', 'ZURÜCK ZUR KARTE', 'TORNA ALLA MAPPA'],
    m_overview: ['VER RUTA ENTERA', 'SHOW WHOLE ROUTE', 'VOIR TOUT L’ITINÉRAIRE', 'GANZE ROUTE', 'VEDI PERCORSO'],
    m_addstop: ['AÑADIR PARADA', 'ADD STOP', 'AJOUTER ÉTAPE', 'STOPP HINZUFÜGEN', 'AGGIUNGI TAPPA'],
    m_cancel: ['BORRAR RUTA', 'DELETE ROUTE', 'SUPPRIMER', 'ROUTE LÖSCHEN', 'CANCELLA PERCORSO'],
    m_where: ['¿DÓNDE ESTOY?', 'WHERE AM I?', 'OÙ SUIS-JE ?', 'WO BIN ICH?', 'DOVE SONO?'],
    m_where_sub: ['Coordenadas, dirección, ayuda', 'Coordinates, address, help', 'Coordonnées, adresse, aide', 'Koordinaten, Adresse, Hilfe', 'Coordinate, indirizzo, aiuto'],
    m_heading: ['RUMBO', 'HEADING', 'CAP', 'KURS', 'DIREZIONE'],
    m_help_near: ['AYUDA CERCA', 'HELP NEARBY', 'AIDE À PROXIMITÉ', 'HILFE IN DER NÄHE', 'AIUTO VICINO'],
    m_alts: ['ALTERNATIVAS', 'ALTERNATIVES', 'ALTERNATIVES', 'ALTERNATIVEN', 'ALTERNATIVE'],
    m_alt_n: ['Ruta {n}', 'Route {n}', 'Itinéraire {n}', 'Route {n}', 'Percorso {n}'],
    m_alt_none: ['No hay rutas alternativas para este trayecto.', 'No alternative routes for this trip.', 'Pas d’itinéraire alternatif.', 'Keine Alternativrouten.', 'Nessun percorso alternativo.'],
    m_alt_current: ['ACTUAL', 'CURRENT', 'ACTUEL', 'AKTUELL', 'ATTUALE'],
    clock: ['HORA', 'TIME', 'HEURE', 'UHRZEIT', 'ORA'],
    poi_police: ['Policía', 'Police', 'Police', 'Polizei', 'Polizia'],
    poi_hospital: ['Urgencias', 'Hospitals', 'Urgences', 'Notaufnahme', 'Pronto soccorso'],
    far_straight: ['Sigue recto', 'Continue straight', 'Continuez tout droit', 'Geradeaus weiter', 'Prosegui dritto'],
    far_next: ['Próximo: {txt}', 'Next: {txt}', 'Ensuite : {txt}', 'Danach: {txt}', 'Poi: {txt}'],
    zoom_title: ['ZOOM DEL MAPA', 'MAP ZOOM', 'ZOOM DE LA CARTE', 'KARTENZOOM', 'ZOOM MAPPA'],
    zoom_city: ['Ciudad (menos de 40 km/h)', 'City (under 40 km/h)', 'Ville (moins de 40 km/h)', 'Stadt (unter 40 km/h)', 'Città (sotto 40 km/h)'],
    zoom_road: ['Carretera (40 a 75 km/h)', 'Road (40 to 75 km/h)', 'Route (40 à 75 km/h)', 'Landstraße (40 bis 75 km/h)', 'Strada (40-75 km/h)'],
    zoom_highway: ['Autovía (más de 75 km/h)', 'Motorway (over 75 km/h)', 'Autoroute (plus de 75 km/h)', 'Autobahn (über 75 km/h)', 'Autostrada (oltre 75 km/h)'],
    zoom_near: ['CERCA', 'CLOSE', 'PRÈS', 'NAH', 'VICINO'],
    zoom_far: ['LEJOS', 'FAR', 'LOIN', 'WEIT', 'LONTANO'],
    zoom_turns: ['Acercar el mapa antes de cada giro', 'Zoom in before each turn', 'Zoomer avant chaque virage', 'Vor Abbiegungen heranzoomen', 'Avvicina prima di ogni svolta'],
    zoom_test: ['PROBAR', 'TRY', 'ESSAYER', 'TESTEN', 'PROVA'],
    zoom_reset: ['VALORES DE FÁBRICA', 'FACTORY VALUES', 'VALEURS D’ORIGINE', 'WERKSEINSTELLUNG', 'VALORI DI FABBRICA'],
    sign_dist: ['Mostrar el próximo desvío desde', 'Show the next exit from', 'Afficher la prochaine sortie à partir de', 'Nächste Ausfahrt anzeigen ab', 'Mostra la prossima uscita da'],
    tr_jam: ['ATASCO', 'TRAFFIC JAM', 'BOUCHON', 'STAU', 'CODA'],
    tr_slow: ['CIRCULACIÓN LENTA', 'SLOW TRAFFIC', 'CIRCULATION RALENTIE', 'STOCKENDER VERKEHR', 'TRAFFICO RALLENTATO'],
    tr_incident: ['INCIDENCIA', 'INCIDENT', 'INCIDENT', 'STÖRUNG', 'INCIDENTE'],
    tr_closure: ['CORTE DE VÍA', 'ROAD CLOSED', 'ROUTE FERMÉE', 'STRASSE GESPERRT', 'STRADA CHIUSA'],
    tr_in: ['a {d}', 'in {d}', 'dans {d}', 'in {d}', 'tra {d}'],
    tr_inside: ['estás dentro', 'you are in it', 'vous y êtes', 'Sie stehen darin', 'ci sei dentro'],
    tr_len: ['· {d} de cola', '· {d} long', '· {d} de file', '· {d} lang', '· {d} di coda'],
    c_works: ['Motivo: obras', 'Cause: roadworks', 'Cause : travaux', 'Ursache: Baustelle', 'Causa: lavori'],
    c_accident: ['Motivo: accidente', 'Cause: accident', 'Cause : accident', 'Ursache: Unfall', 'Causa: incidente'],
    c_breakdown: ['Motivo: vehículo averiado', 'Cause: broken-down vehicle', 'Cause : véhicule en panne', 'Ursache: Pannenfahrzeug', 'Causa: veicolo in panne'],
    c_weather: ['Motivo: meteorología', 'Cause: weather', 'Cause : météo', 'Ursache: Wetter', 'Causa: meteo'],
    c_closure: ['Motivo: corte de carretera', 'Cause: road closure', 'Cause : fermeture', 'Ursache: Sperrung', 'Causa: chiusura'],
    c_event: ['Motivo: evento', 'Cause: event', 'Cause : événement', 'Ursache: Veranstaltung', 'Causa: evento'],
    c_obstruction: ['Motivo: obstáculo en la vía', 'Cause: obstruction', 'Cause : obstacle', 'Ursache: Hindernis', 'Causa: ostacolo'],
    c_other: ['Motivo: tráfico denso', 'Cause: heavy traffic', 'Cause : trafic dense', 'Ursache: hohes Verkehrsaufkommen', 'Causa: traffico intenso'],
    tr_source: ['Fuente: DGT', 'Source: DGT', 'Source : DGT', 'Quelle: DGT', 'Fonte: DGT'],
    sec_title: ['TRAMO VIGILADO · MEDIA', 'SECTION CONTROL · AVERAGE', 'TRONÇON CONTRÔLÉ · MOYENNE', 'ABSCHNITTSKONTROLLE · SCHNITT', 'TUTOR · MEDIA'],
    radar_dgt: ['RADAR (DGT)', 'CAMERA (DGT)', 'RADAR (DGT)', 'BLITZER (DGT)', 'AUTOVELOX (DGT)'],
    radar_section: ['RADAR DE TRAMO', 'SECTION CAMERA', 'RADAR DE TRONÇON', 'ABSCHNITTSKONTROLLE', 'TUTOR'],
    traffic_setting: ['Avisos de atascos e incidencias (DGT, España)', 'Traffic jam and incident alerts (DGT, Spain)', 'Alertes bouchons et incidents (DGT, Espagne)', 'Stau- und Störungswarnungen (DGT, Spanien)', 'Avvisi code e incidenti (DGT, Spagna)'],
    m_no_route: ['Sin ruta', 'No route', 'Aucun itinéraire', 'Keine Route', 'Nessun percorso'],
    m_stop: ['Parada', 'Stop', 'Étape', 'Stopp', 'Tappa'],
    m_remove: ['QUITAR', 'REMOVE', 'RETIRER', 'ENTFERNEN', 'RIMUOVI'],
    mic_hint: ['Pulsa el 🎤 del teclado y di la dirección.', 'Tap 🎤 on the keyboard and say the address.', 'Touchez 🎤 sur le clavier et dites l’adresse.', 'Tippe auf 🎤 der Tastatur und sprich die Adresse.', 'Tocca 🎤 sulla tastiera e di’ l’indirizzo.'],
    mic_listening: ['Escuchando… di la dirección', 'Listening… say the address', 'J’écoute… dites l’adresse', 'Höre zu… Adresse sagen', 'In ascolto… di’ l’indirizzo'],
    // search
    search_title: ['BUSCAR DESTINO', 'SEARCH DESTINATION', 'RECHERCHER UNE DESTINATION', 'ZIEL SUCHEN', 'CERCA DESTINAZIONE'],
    origin: ['📍 Origen:', '📍 Origin:', '📍 Départ :', '📍 Start:', '📍 Partenza:'],
    search_ph: ['Ciudad, polígono, calle o dirección…', 'City, industrial estate, street or address…', 'Ville, zone industrielle, rue ou adresse…', 'Stadt, Gewerbegebiet, Straße oder Adresse…', 'Città, zona industriale, via o indirizzo…'],
    do_search: ['🔎 BUSCAR', '🔎 SEARCH', '🔎 RECHERCHER', '🔎 SUCHEN', '🔎 CERCA'],
    quick: ['Destinos rápidos (ejemplos):', 'Quick destinations (examples):', 'Destinations rapides (exemples) :', 'Schnellziele (Beispiele):', 'Destinazioni rapide (esempi):'],
    searching: ['Buscando…', 'Searching…', 'Recherche…', 'Suche…', 'Ricerca…'],
    no_results: ['Sin resultados.', 'No results.', 'Aucun résultat.', 'Keine Ergebnisse.', 'Nessun risultato.'],
    search_error: ['Error de búsqueda: {e}', 'Search error: {e}', 'Erreur de recherche : {e}', 'Suchfehler: {e}', 'Errore di ricerca: {e}'],
    // toasts
    waiting_gps_route: ['Esperando señal GPS para calcular la ruta…', 'Waiting for GPS to calculate the route…', 'En attente du GPS pour calculer l’itinéraire…', 'Warte auf GPS für die Routenberechnung…', 'In attesa del GPS per calcolare il percorso…'],
    waiting_gps: ['Esperando señal GPS…', 'Waiting for GPS…', 'En attente du GPS…', 'Warte auf GPS…', 'In attesa del GPS…'],
    calculating: ['Calculando ruta…', 'Calculating route…', 'Calcul de l’itinéraire…', 'Route wird berechnet…', 'Calcolo del percorso…'],
    route_failed: ['No se pudo calcular la ruta: {e}', 'Could not calculate the route: {e}', 'Impossible de calculer l’itinéraire : {e}', 'Route konnte nicht berechnet werden: {e}', 'Impossibile calcolare il percorso: {e}'],
    offroute_toast: ['Fuera de ruta: recalculando…', 'Off route: recalculating…', 'Hors itinéraire : recalcul…', 'Route verlassen: Neuberechnung…', 'Fuori percorso: ricalcolo…'],
    key_saved: ['Clave guardada en este dispositivo', 'Key saved on this device', 'Clé enregistrée sur cet appareil', 'Schlüssel auf diesem Gerät gespeichert', 'Chiave salvata su questo dispositivo'],
    key_deleted: ['Clave borrada', 'Key deleted', 'Clé supprimée', 'Schlüssel gelöscht', 'Chiave eliminata'],
    cams_on: ['Avisos de radares (OSM) activados', 'Speed camera alerts (OSM) on', 'Alertes radars (OSM) activées', 'Blitzerwarnungen (OSM) an', 'Avvisi autovelox (OSM) attivi'],
    cams_off: ['Avisos de radares desactivados', 'Speed camera alerts off', 'Alertes radars désactivées', 'Blitzerwarnungen aus', 'Avvisi autovelox disattivati'],
    stop_added: ['Parada añadida: {name}', 'Stop added: {name}', 'Étape ajoutée : {name}', 'Zwischenstopp: {name}', 'Tappa aggiunta: {name}'],
    zoom_fixed_toast: ['Zoom fijo: {z}', 'Fixed zoom: {z}', 'Zoom fixe : {z}', 'Fester Zoom: {z}', 'Zoom fisso: {z}'],
    zoom_auto_toast: ['Zoom automático según velocidad', 'Automatic zoom by speed', 'Zoom automatique selon la vitesse', 'Automatischer Zoom nach Tempo', 'Zoom automatico in base alla velocità'],
    heading_toast: ['Mapa en sentido de la marcha', 'Map: heading up', 'Carte : sens de la marche', 'Karte: Fahrtrichtung oben', 'Mappa: direzione di marcia'],
    north_toast: ['Mapa con el norte arriba', 'Map: north up', 'Carte : nord en haut', 'Karte: Norden oben', 'Mappa: nord in alto'],
    // radar card
    radar_osm: ['RADAR (OSM)', 'CAMERA (OSM)', 'RADAR (OSM)', 'BLITZER (OSM)', 'AUTOVELOX (OSM)'],
    silence: ['🔇 SILENCIAR', '🔇 SILENCE', '🔇 SILENCE', '🔇 STUMM', '🔇 SILENZIA'],
    osm_outdated: ['Dato de OpenStreetMap, puede no estar actualizado', 'OpenStreetMap data, may be outdated', 'Donnée OpenStreetMap, peut être obsolète', 'OpenStreetMap-Daten, evtl. veraltet', 'Dato OpenStreetMap, potrebbe non essere aggiornato'],
    honesty: ['⚠️ Ruta de COCHE (OSRM): no tiene en cuenta altura, peso ni restricciones para camiones. Comprueba la señalización.', '⚠️ CAR route (OSRM): ignores height, weight and truck restrictions. Check road signs.', '⚠️ Itinéraire VOITURE (OSRM) : ignore hauteur, poids et restrictions PL. Vérifiez la signalisation.', '⚠️ PKW-Route (OSRM): ohne Höhe, Gewicht und LKW-Verbote. Beschilderung beachten.', '⚠️ Percorso AUTO (OSRM): ignora altezza, peso e divieti camion. Controlla la segnaletica.'],
    cams_waiting: ['Esperando GPS…', 'Waiting for GPS…', 'En attente du GPS…', 'Warte auf GPS…', 'In attesa del GPS…'],
    cams_disabled: ['Avisos de radares desactivados', 'Speed camera alerts off', 'Alertes radars désactivées', 'Blitzerwarnungen aus', 'Avvisi autovelox disattivati'],
    cams_error: ['No se pudieron cargar los radares ({e}).', 'Could not load cameras ({e}).', 'Impossible de charger les radars ({e}).', 'Blitzer konnten nicht geladen werden ({e}).', 'Impossibile caricare gli autovelox ({e}).'],
    cams_none: ['No hay radares mapeados en OSM cerca.', 'No cameras mapped in OSM nearby.', 'Aucun radar cartographié à proximité.', 'Keine Blitzer in OSM in der Nähe.', 'Nessun autovelox mappato vicino.'],
    cams_count: ['{n} en {km} km', '{n} within {km} km', '{n} dans {km} km', '{n} im Umkreis {km} km', '{n} entro {km} km'],
    limit_unknown: ['límite desconocido', 'unknown limit', 'limite inconnue', 'Limit unbekannt', 'limite sconosciuto'],
    // POI panel
    poi_title: ['PUNTOS DE INTERÉS · TRANSPORTE', 'POINTS OF INTEREST · TRANSPORT', 'POINTS D’INTÉRÊT · TRANSPORT', 'POI · TRANSPORT', 'PUNTI DI INTERESSE · TRASPORTO'],
    poi_note: ['Datos de OpenStreetMap: la cobertura varía y puede no estar al día.', 'OpenStreetMap data: coverage varies and may be outdated.', 'Données OpenStreetMap : couverture variable, parfois obsolète.', 'OpenStreetMap-Daten: Abdeckung schwankt, evtl. veraltet.', 'Dati OpenStreetMap: copertura variabile, possono essere datati.'],
    poi_loading: ['Cargando…', 'Loading…', 'Chargement…', 'Lädt…', 'Caricamento…'],
    poi_none: ['No hay resultados en OSM en esta zona.', 'No OSM results in this area.', 'Aucun résultat OSM dans cette zone.', 'Keine OSM-Ergebnisse in diesem Gebiet.', 'Nessun risultato OSM in questa zona.'],
    poi_error: ['No se pudo cargar ({e}). Toca la categoría para reintentar.', 'Could not load ({e}). Tap the category to retry.', 'Échec du chargement ({e}). Touchez la catégorie pour réessayer.', 'Laden fehlgeschlagen ({e}). Kategorie erneut antippen.', 'Caricamento fallito ({e}). Tocca la categoria per riprovare.'],
    poi_on_route: ['EN RUTA', 'ON ROUTE', 'SUR L’ITINÉRAIRE', 'AUF DER ROUTE', 'SUL PERCORSO'],
    poi_side_left: ['a la izquierda', 'on the left', 'à gauche', 'links', 'a sinistra'],
    poi_side_right: ['a la derecha', 'on the right', 'à droite', 'rechts', 'a destra'],
    poi_go: ['IR', 'GO', 'Y ALLER', 'HIN', 'VAI'],
    poi_stop: ['+ PARADA', '+ STOP', '+ ÉTAPE', '+ STOPP', '+ TAPPA'],
    poi_unnamed: ['(sin nombre)', '(unnamed)', '(sans nom)', '(ohne Namen)', '(senza nome)'],
    poi_need_gps: ['Esperando GPS para buscar alrededor…', 'Waiting for GPS to search around…', 'En attente du GPS pour chercher autour…', 'Warte auf GPS für die Umkreissuche…', 'In attesa del GPS per cercare intorno…'],
    poi_next_services: ['PRÓXIMOS SERVICIOS', 'NEXT SERVICES', 'PROCHAINS SERVICES', 'NÄCHSTE RASTANLAGEN', 'PROSSIMI SERVIZI'],
    f_24h: ['24H', '24H', '24H', '24H', '24H'],
    f_hgv: ['CAMIONES', 'TRUCKS', 'PL', 'LKW', 'CAMION'],
    f_diesel: ['DIÉSEL', 'DIESEL', 'GAZOLE', 'DIESEL', 'GASOLIO'],
    f_adblue: ['ADBLUE', 'ADBLUE', 'ADBLUE', 'ADBLUE', 'ADBLUE'],
    f_shower: ['DUCHAS', 'SHOWERS', 'DOUCHES', 'DUSCHEN', 'DOCCE'],
    f_food: ['COMIDA', 'FOOD', 'RESTAURATION', 'ESSEN', 'RISTORO'],
    f_secure: ['VIGILADO', 'GUARDED', 'SURVEILLÉ', 'BEWACHT', 'SORVEGLIATO'],
    f_fee: ['DE PAGO', 'PAID', 'PAYANT', 'GEBÜHR', 'A PAGAMENTO'],
    f_places: ['{n} PLAZAS', '{n} SPACES', '{n} PLACES', '{n} PLÄTZE', '{n} POSTI'],
    // POI categories
    poi_truckfuel: ['Gasolineras camión', 'Truck fuel', 'Carburant PL', 'LKW-Tankstellen', 'Carburante camion'],
    poi_services: ['Áreas de servicio / Autohof', 'Service areas / Autohof', 'Aires de service / Autohof', 'Rastanlagen / Autohof', 'Aree di servizio / Autohof'],
    poi_rest: ['Áreas de descanso', 'Rest areas', 'Aires de repos', 'Parkplätze (Rast)', 'Aree di sosta'],
    poi_truckpark: ['Parking camiones', 'Truck parking', 'Parking PL', 'LKW-Parkplätze', 'Parcheggi camion'],
    poi_secured: ['Parkings vigilados', 'Secure parking', 'Parkings sécurisés', 'Bewachte Parkplätze', 'Parcheggi sorvegliati'],
    poi_fuel: ['Todas las gasolineras', 'All fuel stations', 'Toutes les stations', 'Alle Tankstellen', 'Tutti i distributori'],
    poi_shower: ['Duchas', 'Showers', 'Douches', 'Duschen', 'Docce'],
    poi_truckwash: ['Lavaderos camión', 'Truck wash', 'Lavage PL', 'LKW-Wäsche', 'Autolavaggi camion'],
    poi_repair: ['Talleres camión', 'Truck repair', 'Garages PL', 'LKW-Werkstätten', 'Officine camion'],
    poi_tyres: ['Neumáticos', 'Tyres', 'Pneus', 'Reifen', 'Pneumatici'],
    poi_weigh: ['Básculas', 'Weighbridges', 'Ponts-bascules', 'Fahrzeugwaagen', 'Pese a ponte'],
    poi_itv: ['ITV', 'Vehicle inspection', 'Contrôle technique', 'TÜV / Prüfstellen', 'Revisione'],
    poi_motel: ['Moteles / hoteles', 'Motels / hotels', 'Motels / hôtels', 'Motels / Hotels', 'Motel / hotel'],
    poi_winery: ['Bodegas', 'Wineries', 'Caves / domaines', 'Weingüter / Kellereien', 'Cantine'],
    poi_bottling: ['Embotelladoras de bebidas', 'Beverage bottling plants', 'Embouteilleurs de boissons', 'Getränkeabfüller', 'Imbottigliatori di bevande'],
    poi_merca: ['Mercas / mayoristas', 'Wholesale markets (Merca…)', 'Marchés de gros (MIN)', 'Großmärkte', 'Mercati all’ingrosso'],
    poi_distribution: ['Centros de distribución', 'Distribution centres', 'Centres de distribution', 'Verteilzentren', 'Centri di distribuzione'],
    poi_logistics: ['Almacenes y centros logísticos', 'Warehouses & logistics centres', 'Entrepôts et plateformes', 'Lager & Logistikzentren', 'Magazzini e centri logistici'],
    poi_transport: ['Empresas de transporte', 'Transport companies', 'Transporteurs', 'Speditionen / Transporte', 'Aziende di trasporto'],
    poi_forwarder: ['Transitarios', 'Freight forwarders', 'Transitaires', 'Spediteure', 'Spedizionieri'],
    poi_port: ['Puertos y terminales', 'Ports & terminals', 'Ports et terminaux', 'Häfen & Terminals', 'Porti e terminal'],
    poi_customs: ['Aduanas / fronteras', 'Customs / borders', 'Douanes / frontières', 'Zoll / Grenzen', 'Dogane / frontiere'],
    poi_intermodal: ['Terminales intermodales / ZAL', 'Intermodal terminals', 'Terminaux multimodaux', 'Güterverkehrszentren', 'Interporti'],
    // instructions (screen text)
    in_depart: ['Sal por {name}', 'Head out on {name}', 'Partez par {name}', 'Losfahren auf {name}', 'Parti su {name}'],
    in_depart0: ['Inicia la ruta', 'Start the route', 'Démarrez', 'Route beginnen', 'Inizia il percorso'],
    in_arrive: ['Has llegado a tu destino', 'You have arrived', 'Vous êtes arrivé', 'Sie haben Ihr Ziel erreicht', 'Sei arrivato'],
    in_waypoint: ['Llegas a tu parada', 'You reach your stop', 'Vous arrivez à l’étape', 'Zwischenstopp erreicht', 'Arrivi alla tappa'],
    in_rb: ['En la rotonda, toma la {ord} salida', 'At the roundabout, take the {ord} exit', 'Au rond-point, prenez la {ord} sortie', 'Im Kreisverkehr die {ord} Ausfahrt nehmen', 'Alla rotonda prendi la {ord} uscita'],
    in_rb0: ['En la rotonda, toma la salida', 'At the roundabout, take the exit', 'Au rond-point, prenez la sortie', 'Im Kreisverkehr ausfahren', 'Alla rotonda prendi l’uscita'],
    in_rbexit: ['Sal de la rotonda', 'Exit the roundabout', 'Sortez du rond-point', 'Kreisverkehr verlassen', 'Esci dalla rotonda'],
    in_offramp: ['Toma la salida', 'Take the exit', 'Prenez la sortie', 'Ausfahrt nehmen', 'Prendi l’uscita'],
    in_offramp_n: ['Toma la salida {n}', 'Take exit {n}', 'Prenez la sortie {n}', 'Ausfahrt {n} nehmen', 'Prendi l’uscita {n}'],
    in_onramp: ['Toma la incorporación', 'Take the ramp', 'Prenez la bretelle', 'Auffahrt nehmen', 'Prendi la rampa'],
    in_merge: ['Incorpórate', 'Merge', 'Insérez-vous', 'Einfädeln', 'Immettiti'],
    in_fork: ['En la bifurcación, {dir}', 'At the fork, {dir}', 'À la bifurcation, {dir}', 'An der Gabelung {dir}', 'Al bivio, {dir}'],
    in_end: ['Al final de la vía, {dir}', 'At the end of the road, {dir}', 'Au bout de la route, {dir}', 'Am Straßenende {dir}', 'A fine strada, {dir}'],
    in_newname: ['Continúa por {name}', 'Continue on {name}', 'Continuez sur {name}', 'Weiter auf {name}', 'Continua su {name}'],
    in_towards: [' hacia {x}', ' onto {x}', ' vers {x}', ' auf {x}', ' verso {x}'],
    in_direction: [' dirección {x}', ' towards {x}', ' direction {x}', ' Richtung {x}', ' direzione {x}'],
    d_uturn: ['haz un cambio de sentido', 'make a U-turn', 'faites demi-tour', 'wenden', 'fai inversione'],
    d_sharp_right: ['gira bruscamente a la derecha', 'turn sharp right', 'tournez fortement à droite', 'scharf rechts abbiegen', 'svolta decisamente a destra'],
    d_right: ['gira a la derecha', 'turn right', 'tournez à droite', 'rechts abbiegen', 'svolta a destra'],
    d_slight_right: ['mantente a la derecha', 'keep right', 'serrez à droite', 'rechts halten', 'tieniti a destra'],
    d_straight: ['continúa recto', 'continue straight', 'continuez tout droit', 'geradeaus weiter', 'prosegui dritto'],
    d_slight_left: ['mantente a la izquierda', 'keep left', 'serrez à gauche', 'links halten', 'tieniti a sinistra'],
    d_left: ['gira a la izquierda', 'turn left', 'tournez à gauche', 'links abbiegen', 'svolta a sinistra'],
    d_sharp_left: ['gira bruscamente a la izquierda', 'turn sharp left', 'tournez fortement à gauche', 'scharf links abbiegen', 'svolta decisamente a sinistra'],
    d_continue: ['continúa', 'continue', 'continuez', 'weiterfahren', 'continua'],
    ord: [['', 'primera', 'segunda', 'tercera', 'cuarta', 'quinta', 'sexta', 'séptima', 'octava'], ['', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'], ['', '1re', '2e', '3e', '4e', '5e', '6e', '7e', '8e'], ['', '1.', '2.', '3.', '4.', '5.', '6.', '7.', '8.'], ['', 'prima', 'seconda', 'terza', 'quarta', 'quinta', 'sesta', 'settima', 'ottava']],
  };

  let lang = 'es';
  try {
    const saved = (window.CtSettings && CtSettings.get('lang')) || '';
    const nav = (navigator.language || 'es').slice(0, 2).toLowerCase();
    lang = LANGS.includes(saved) ? saved : (LANGS.includes(nav) ? nav : 'es');
  } catch (e) { /* keep es */ }

  function t(key, vars) {
    const row = D[key];
    if (!row) return key;
    let s = row[LANGS.indexOf(lang)];
    if (s == null) s = row[0];
    if (vars && typeof s === 'string') Object.keys(vars).forEach((k) => { s = s.split(`{${k}}`).join(String(vars[k])); });
    return s;
  }

  function apply(root = document) {
    document.documentElement.lang = lang;
    root.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
    root.querySelectorAll('[data-i18n-ph]').forEach((el) => { el.placeholder = t(el.dataset.i18nPh); });
    root.querySelectorAll('[data-i18n-title]').forEach((el) => { el.title = t(el.dataset.i18nTitle); });
  }

  function setLang(l) {
    if (!LANGS.includes(l)) return;
    lang = l;
    CtSettings.set('lang', l);
    api.lang = l;
    apply();
    if (window.CtNative) CtNative.setTtsLanguage(TAGS[l]);
  }

  const api = { LANGS, NAMES, TAGS, t, apply, setLang, lang };
  return api;
})();
