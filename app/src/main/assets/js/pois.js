/**
 * CyberTruck GPS - points of interest for freight transport, from
 * OpenStreetMap through the public Overpass API.
 *
 * Every category is queried only when the driver opens it (and cached), so the
 * public server is not flooded. With an active route the results are ordered
 * by the distance still to drive (only places close to the route and ahead);
 * otherwise by straight-line distance, preferring places in front.
 *
 * OSM data is made by volunteers: coverage varies by country and may be
 * outdated. The UI says so.
 */
'use strict';

(function () {
  /** q: Overpass statements (the "(around:...)" filter is appended). r: radius in metres. */
  const CATS = [
    { id: 'truckfuel', icon: '⛽', r: 40000, nom: ['fuel'], q: ['nwr["amenity"="fuel"]["hgv"~"yes|designated"]', 'nwr["amenity"="fuel"]["fuel:HGV_diesel"="yes"]', 'nwr["amenity"="fuel"]["fuel:adblue"="yes"]'] },
    { id: 'services', icon: '🍴', r: 60000, q: ['nwr["highway"="services"]', 'nwr["amenity"="fuel"]["name"~"Autohof|Truck ?Stop|Truckstop",i]'], nom: ['services', 'truck stop'] },
    { id: 'rest', icon: '🅿', r: 60000, nom: ['rest area'], q: ['nwr["highway"="rest_area"]'] },
    { id: 'truckpark', icon: '🚛', r: 50000, nom: ['truck parking', 'parking'], q: ['nwr["amenity"="parking"]["hgv"~"yes|designated"]', 'nwr["amenity"="parking"]["parking"~"hgv|truck"]', 'nwr["amenity"="parking"]["capacity:hgv"]'] },
    { id: 'secured', icon: '🛡', r: 90000, q: ['nwr["amenity"="parking"]["hgv"~"yes|designated"]["supervised"="yes"]', 'nwr["amenity"="parking"]["capacity:hgv"]["supervised"="yes"]', 'nwr["amenity"="parking"]["name"~"secur|vigilad|bewacht|s[eé]curis|sorvegliat|TAPA|Truck ?Parking|Parking (de )?cami",i]'] },
    { id: 'fuel', icon: '⛽', r: 15000, nom: ['fuel'], q: ['nwr["amenity"="fuel"]'] },
    { id: 'shower', icon: '🚿', r: 60000, nom: ['shower'], q: ['nwr["amenity"="shower"]', 'nwr["highway"~"services|rest_area"]["shower"="yes"]', 'nwr["amenity"="fuel"]["shower"="yes"]'] },
    { id: 'truckwash', icon: '🧽', r: 60000, nom: ['car wash'], q: ['nwr["amenity"="car_wash"]["hgv"~"yes|designated"]', 'nwr["amenity"="car_wash"]["name"~"cami[oó]n|truck|LKW|poids lourds|industrial|camion",i]'] },
    { id: 'repair', icon: '🔧', r: 50000, nom: ['car repair'], q: ['nwr["shop"="truck_repair"]', 'nwr["shop"="truck"]', 'nwr["craft"="truck_repair"]', 'nwr["shop"~"car_repair|tyres"]["hgv"~"yes|designated"]', 'nwr["shop"="car_repair"]["name"~"cami[oó]n|truck|LKW|veh[ií]culos industriales|poids lourds",i]'] },
    { id: 'police', icon: '🚓', r: 30000, nom: ['police'], q: ['nwr["amenity"="police"]'] },
    { id: 'hospital', icon: '🏥', r: 40000, nom: ['hospital'], q: ['nwr["amenity"="hospital"]["emergency"!="no"]', 'nwr["healthcare"="hospital"]'] },
    { id: 'tyres', icon: '🛞', r: 30000, nom: ['tyres'], q: ['nwr["shop"="tyres"]'] },
    { id: 'weigh', icon: '⚖', r: 80000, q: ['nwr["amenity"="weighbridge"]'] },
    { id: 'itv', icon: '✅', r: 50000, nom: ['vehicle inspection'], q: ['nwr["amenity"="vehicle_inspection"]'] },
    { id: 'motel', icon: '🏨', r: 40000, nom: ['motel'], q: ['nwr["tourism"="motel"]', 'nwr["tourism"~"hotel|guest_house"]["hgv"~"yes|designated"]'] },
    { id: 'winery', icon: '🍷', r: 50000, nomText: ['bodega', 'bodegas', 'cooperativa vino'], q: ['nwr["craft"="winery"]', 'nwr["industrial"="winery"]', 'nwr["man_made"="works"]["product"~"wine|vino",i]', 'nwr[!"shop"][!"amenity"]["name"~"^(bodegas?|cooperativa .*(vin|vit)|vinícola|vinicola|wine ?cellar|cave coop|weingut|cantina)",i]'] },
    { id: 'bottling', icon: '🥤', r: 120000, q: ['nwr["man_made"="works"]["product"~"beverage|bebida|juice|zumo|water|agua|beer|cerveza|wine|soft|drink",i]', 'nwr["industrial"~"bottling|brewery|beverage"]', 'nwr["craft"="brewery"]["industrial"]', `nwr[!"shop"][!"amenity"]["name"~"(embotelladora|envasadora|bottling|Abf[uü]llung|brewery|cervecera)",i]`] },
    { id: 'merca', icon: '🥬', r: 120000, nomText: ['Mercamadrid', 'Mercabarna', 'Mercavalencia', 'Mercasevilla', 'mercado mayorista'], q: ['nwr["name"~"^Merca(madrid|barna|valencia|sevilla|bilbao|zaragoza|m[aá]laga|murcia|granada|c[oó]rdoba|alicante|asturias|irun|jerez|le[oó]n|palma|salamanca|santander|tenerife|gran canaria|badajoz|algeciras|galicia|ourense|lugo|cantabria|córdoba|jaén|almer[ií]a)",i]', 'nwr[!"shop"]["name"~"Mercado Central de Abastos|Centro Agroalimentario|Mercado Mayorista|March[eé] d.int[eé]r[eê]t national|Rungis|Gro[ßs]markt|Mercato (all.ingrosso|ortofrutticolo|agroalimentare)|Mercabarna|Mercamadrid",i]', 'nwr["shop"="wholesale"]["wholesale"~"food|fruit|vegetable|produce",i]'] },
    { id: 'distribution', icon: '🏭', r: 50000, nomText: ['centro de distribución', 'centro logístico', 'plataforma logística'], q: ['nwr[!"shop"][!"amenity"]["name"~"(bloque|centro|plataforma|nave) (log[ií]stic|de distribuci)",i]', 'nwr[!"shop"][!"amenity"]["name"~"(distribution|logistics|Logistik|Verteil)[ -]?(centre|center|zentrum|hub)",i]', 'nwr[!"shop"][!"amenity"]["building"~"warehouse|industrial"]["name"~"distribuci|logistic|logístic",i]'] },
    { id: 'logistics', icon: '📦', r: 30000, q: ['nwr["industrial"~"warehouse|logistics|distribution|depot"]["name"]', 'nwr["building"="warehouse"]["name"]', 'nwr["landuse"="industrial"]["name"~"log[ií]stic|distribuci|almac[eé]n|logistik|entrep[oô]t|magazzin",i]'] },
    { id: 'transport', icon: '🚚', r: 30000, q: ['nwr["office"~"logistics|moving_company|courier|transport"]', 'nwr["office"="company"]["name"~"transport|log[ií]stic|camion|spedition|trasporti|freight|cargo",i]', 'nwr["industrial"="logistics"]', 'nwr["amenity"="post_depot"]'] },
    { id: 'forwarder', icon: '🧾', r: 60000, q: ['nwr["office"~"freight_forwarder|forwarder"]', 'nwr["office"]["name"~"tr[aá]nsit|forwarding|spedition|freight|aduan|customs|cargo",i]', 'nwr["company"="freight_forwarder"]'] },
    { id: 'port', icon: '⚓', r: 120000, nomText: ['puerto', 'terminal de contenedores'], q: ['nwr["landuse"="port"]', 'nwr["industrial"~"port|container_terminal"]', 'nwr["harbour"="yes"]["harbour:category"~"container|ro-ro|ferry",i]', 'nwr["name"~"Terminal de Contenedores|Container Terminal|Terminal Ro-?Ro|TCB|APM Terminals|Noatum|CSP Iberian|MSC Terminal",i]'] },
    { id: 'customs', icon: '🛃', r: 100000, q: ['nwr["amenity"="customs"]', 'nwr["office"="customs"]', 'nwr["government"="customs"]', 'nwr["barrier"="border_control"]'] },
    { id: 'intermodal', icon: '🚆', r: 100000, q: ['nwr["industrial"~"intermodal|rail_freight"]', 'nwr["landuse"="railway"]["name"~"mercanc|intermodal|terminal|güter|fret|merci|freight",i]', 'nwr["name"~"terminal intermodal|terminal ferroviari|Güterverkehrszentrum|GVZ|Interporto|plateforme multimodale|puerto seco|dry port|ZAL|Zona de Actividades Log",i][!"shop"]'] },
  ];

  const yes = (v) => v === 'yes' || v === 'designated' || v === '24/7';

  class CtPois {
    constructor() {
      this.cats = CATS;
      this.cache = {};          // catId -> { center, time, items, error, loading }
      this.routeKeys = {};
    }

    cat(id) { return CATS.find((c) => c.id === id); }

    needsRefresh(id, pos) {
      const c = this.cache[id];
      if (!c) return true;
      if (c.loading) return false;
      if (c.error) return Date.now() - c.time > 30000;
      return CtUtil.distance(pos[0], pos[1], c.center[0], c.center[1]) > this.cat(id).r / 3;
    }

    async load(id, pos, force = false) {
      const cat = this.cat(id);
      if (!cat || !pos) return [];
      if (!force && !this.needsRefresh(id, pos)) return (this.cache[id] && this.cache[id].items) || [];
      const prev = this.cache[id];
      this.cache[id] = { center: pos.slice(), time: Date.now(), items: prev ? prev.items : [], error: null, loading: true };
      if (cat.nominatim) return this.loadNominatim(cat, pos);
      const a = `(around:${cat.r},${pos[0].toFixed(5)},${pos[1].toFixed(5)})`;
      const q = `[out:json][timeout:20][maxsize:67108864];(${cat.q.map((s) => `${s}${a};`).join('')});out center tags 200;`;
      try {
        const data = await CtOverpass.query(q, 22000);
        this.cache[id].items = CtPois.normalise(data.elements || [], id);
        this.cache[id].error = null;
      } catch (e) {
        // Plan B: Nominatim (fast) when the public Overpass server is busy or slow.
        const fb = await this.nominatimFallback(cat, pos).catch(() => null);
        if (fb && fb.length) { this.cache[id].items = fb; this.cache[id].error = null; this.cache[id].fallback = true; }
        else this.cache[id].error = e.name === 'AbortError' ? 'timeout' : (e.message || String(e));
      } finally {
        this.cache[id].loading = false;
        this.routeKeys[id] = null;
      }
      return this.cache[id].items;
    }

    /** Bounded Nominatim search around pos: structured "amenity" phrases or free text. */
    async nominatimFallback(cat, pos) {
      const terms = cat.nom ? cat.nom.map((t) => ({ amenity: t })) : (cat.nomText || []).map((t) => ({ q: t }));
      if (!terms.length) return [];
      const d = Math.min(1.2, cat.r / 111000);
      const box = `${(pos[1] - d).toFixed(4)},${(pos[0] + d).toFixed(4)},${(pos[1] + d).toFixed(4)},${(pos[0] - d).toFixed(4)}`;
      const out = new Map();
      for (const t of terms.slice(0, 3)) {
        const params = new URLSearchParams(Object.assign({ format: 'jsonv2', limit: '40', viewbox: box, bounded: '1', 'accept-language': CtI18n.lang }, t));
        const data = await CtUtil.fetchJson(`${CT_CONFIG.nominatimUrl}/search?${params}`, {}, 10000);
        (data || []).forEach((r) => {
          const key = `${r.osm_type}${r.osm_id}`;
          if (out.has(key)) return;
          out.set(key, {
            id: `nom/${r.osm_type}/${r.osm_id}`, lat: parseFloat(r.lat), lng: parseFloat(r.lon), cat: cat.id,
            name: r.name || (r.display_name || '').split(',')[0], brand: '',
            address: (r.display_name || '').split(',').slice(1, 3).join(',').trim(),
            hgv: false, diesel: false, adblue: false, h24: false, shower: false, toilets: false, food: false,
            supervised: false, fee: false, capacityHgv: '', hours: '', phone: '', ref: '',
          });
        });
        await new Promise((res) => setTimeout(res, 1100));
      }
      return Array.from(out.values());
    }

    /** Name search with Nominatim (1 request per second, usage policy). */
    async loadNominatim(cat, pos) {
      const id = cat.id;
      const out = new Map();
      try {
        for (const term of cat.nominatim) {
          const params = new URLSearchParams({ format: 'jsonv2', q: term, limit: '20', 'accept-language': CtI18n.lang });
          const data = await CtUtil.fetchJson(`${CT_CONFIG.nominatimUrl}/search?${params}`, {}, 12000);
          (data || []).forEach((r) => {
            if (r.class === 'shop' || r.type === 'supermarket') return;
            const key = `${Math.round(r.lat * 1000)}|${Math.round(r.lon * 1000)}`;
            if (out.has(key)) return;
            out.set(key, {
              id: `nom/${r.osm_type}/${r.osm_id}`, lat: parseFloat(r.lat), lng: parseFloat(r.lon), cat: id,
              name: r.name || (r.display_name || '').split(',')[0], brand: '',
              address: (r.display_name || '').split(',').slice(1, 4).join(',').trim(),
              hgv: false, diesel: false, adblue: false, h24: false, shower: false, toilets: false, food: false,
              supervised: false, fee: false, capacityHgv: '', hours: '', phone: '', ref: '',
            });
          });
          await new Promise((res) => setTimeout(res, 1100));
        }
        this.cache[id].items = Array.from(out.values());
        this.cache[id].error = null;
      } catch (e) {
        this.cache[id].error = e.message || String(e);
      } finally {
        this.cache[id].loading = false;
        this.routeKeys[id] = null;
      }
      return this.cache[id].items;
    }

    static normalise(elements, catId) {
      const seen = new Map();
      elements.forEach((e) => {
        const t = e.tags || {};
        const lat = e.lat != null ? e.lat : e.center && e.center.lat;
        const lng = e.lon != null ? e.lon : e.center && e.center.lon;
        if (lat == null || lng == null) return;
        const it = {
          id: `${e.type}/${e.id}`, lat, lng, cat: catId,
          name: t.name || t.brand || t.operator || '',
          brand: t.brand || t.operator || '',
          hgv: yes(t.hgv) || yes(t['fuel:HGV_diesel']) || !!t['capacity:hgv'],
          diesel: yes(t['fuel:diesel']) || yes(t['fuel:HGV_diesel']),
          adblue: yes(t['fuel:adblue']),
          h24: t.opening_hours === '24/7',
          shower: yes(t.shower) || t.amenity === 'shower',
          toilets: yes(t.toilets),
          food: !!(t.restaurant || t.food || t.cuisine) || t.highway === 'services',
          supervised: yes(t.supervised) || yes(t.surveillance) || !!t['surveillance:type'],
          fee: t.fee === 'yes',
          capacityHgv: t['capacity:hgv'] || '',
          hours: t.opening_hours && t.opening_hours !== '24/7' ? t.opening_hours : '',
          phone: t.phone || t['contact:phone'] || '',
          ref: t.ref || '',
          address: [t['addr:street'], t['addr:city'] || t['addr:place']].filter(Boolean).join(', '),
        };
        // the same place often comes as node + building: keep one per ~60 m with the same name
        const key = `${(it.name || '').toLowerCase()}|${Math.round(lat * 1500)}|${Math.round(lng * 1500)}`;
        if (!seen.has(key)) seen.set(key, it);
      });
      return Array.from(seen.values());
    }

    projectOnRoute(id, route) {
      const items = (this.cache[id] && this.cache[id].items) || [];
      const key = route ? `${route.coordinates.length}:${route.lengthM}:${items.length}:${this.cache[id] && this.cache[id].time}` : 'none';
      if (this.routeKeys[id] === key) return;
      this.routeKeys[id] = key;
      const maxOff = CT_CONFIG.servicesMaxFromRouteM * (['distribution', 'logistics', 'transport', 'forwarder', 'port', 'customs', 'intermodal', 'winery', 'bottling', 'merca'].includes(id) ? 4 : 1);
      items.forEach((it) => {
        it.routeAlong = null; it.side = null;
        if (!route) return;
        const c = route.coordinates;
        let best = Infinity, bestI = -1;
        for (let i = 0; i < c.length - 1; i++) {
          if (Math.abs(c[i][0] - it.lat) > 0.05 && Math.abs(c[i + 1][0] - it.lat) > 0.05) continue;
          if (Math.abs(c[i][1] - it.lng) > 0.07 && Math.abs(c[i + 1][1] - it.lng) > 0.07) continue;
          const d = CtUtil.distanceToSegment([it.lat, it.lng], c[i], c[i + 1]);
          if (d < best) { best = d; bestI = i; }
        }
        if (bestI < 0 || best > maxOff) return;
        it.routeAlong = route.cum[bestI] + CtUtil.distance(c[bestI][0], c[bestI][1], it.lat, it.lng);
        const a = c[bestI], b = c[bestI + 1];
        const cross = (b[1] - a[1]) * (it.lat - a[0]) - (b[0] - a[0]) * (it.lng - a[1]);
        it.side = best < 15 ? null : (cross > 0 ? 'left' : 'right');
      });
    }

    /**
     * ctx = { pos, heading, route, along, onlyRoute }
     * Returns rows with distanceM and onRoute.
     */
    list(id, ctx, limit = 30) {
      const items = (this.cache[id] && this.cache[id].items) || [];
      const { pos, heading, route, along } = ctx;
      if (!pos) return [];
      this.projectOnRoute(id, route || null);
      const rows = items.map((it) => {
        const straight = CtUtil.distance(pos[0], pos[1], it.lat, it.lng);
        if (route && it.routeAlong != null && it.routeAlong - along > -60) {
          return Object.assign({}, it, { distanceM: Math.max(0, it.routeAlong - along), onRoute: true, ahead: true });
        }
        let ahead = true;
        if (heading != null && straight > 200) ahead = CtUtil.angleDiff(CtUtil.bearing(pos[0], pos[1], it.lat, it.lng), heading) < 75;
        return Object.assign({}, it, { distanceM: straight, onRoute: false, ahead });
      });
      rows.sort((x, y) => (x.onRoute !== y.onRoute ? (x.onRoute ? -1 : 1) : 0) ||
        (x.ahead !== y.ahead ? (x.ahead ? -1 : 1) : 0) || x.distanceM - y.distanceM);
      return rows.slice(0, limit);
    }

    state(id) { return this.cache[id] || null; }
  }

  window.ctPois = new CtPois();
})();
