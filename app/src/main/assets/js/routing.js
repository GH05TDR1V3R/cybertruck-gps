/**
 * CyberTruck GPS - routing.
 *
 * Two honest options:
 *  1. OSRM public demo server, car profile (default). It does NOT know truck
 *     height, weight, length, hazmat or HGV bans. The UI says so clearly.
 *  2. OpenRouteService "driving-hgv" with the vehicle dimensions from settings.
 *     Requires the user's own free API key, entered in the app settings and
 *     stored only on the device.
 *
 * Both return the same normalised route object:
 *   { engine, truckAware, destinationName, coordinates: [[lat, lng], ...],
 *     distanceM, durationS, maxspeeds: (number|null)[] | null,
 *     steps: [{ text, name, distanceM, location: [lat, lng],
 *               type, modifier, exit, lanes, destinations, exitRef, ref }] }
 *
 * type/modifier follow OSRM v5 vocabulary for both engines, so the sign panel,
 * the arrows and the voice can be built from structured data instead of text.
 */
'use strict';

class CtRouter {
  /** via: optional [[lat, lng], ...] intermediate stops (e.g. a service area). */
  async route(from, to, destinationName, via = []) {
    const engine = CtSettings.get('routingEngine');
    if (engine === 'ors') {
      if (!CtSettings.hasOrsKey()) {
        throw new Error('Falta la clave de OpenRouteService. Añádela en Ajustes o usa OSRM.');
      }
      return this.routeOrs(from, to, destinationName, via);
    }
    return this.routeOsrm(from, to, destinationName, via);
  }

  /** Up to 3 alternative routes (OSRM; only without intermediate stops). */
  async alternatives(from, to, destinationName) {
    if (CtSettings.get('routingEngine') === 'ors') return [];
    return this.routeOsrm(from, to, destinationName, [], true);
  }

  async routeOsrm(from, to, destinationName, via, all = false) {
    const pts = [from, ...via, to].map((p) => `${p[1]},${p[0]}`).join(';');
    const base = `${CT_CONFIG.osrmRouteUrl}${pts}?overview=full&geometries=geojson&steps=true${all ? '&alternatives=3' : ''}`;
    let data;
    try {
      data = await CtUtil.fetchJson(`${base}&annotations=maxspeed`, {}, 12000);
    } catch (e) {
      // some OSRM builds reject the maxspeed annotation: retry without it
      if (e.status === 400) data = await CtUtil.fetchJson(base, {}, 12000);
      else throw e;
    }
    if (!data.routes || !data.routes.length) throw new Error('OSRM no encontró ruta');
    if (all) return data.routes.map((r) => this.normaliseOsrm(r, destinationName));
    return this.normaliseOsrm(data.routes[0], destinationName);
  }

  normaliseOsrm(r, destinationName) {
    const coordinates = r.geometry.coordinates.map((c) => [c[1], c[0]]);
    const steps = [];
    const legs = r.legs || [];
    legs.forEach((leg, li) => (leg.steps || []).forEach((s) => {
      const m = s.maneuver || {};
      // Intermediate "arrive" of a via leg = the stop itself; keep only the last arrival.
      if (m.type === 'arrive' && li < legs.length - 1) {
        m.type = 'waypoint';
      }
      if (m.type === 'depart' && li > 0) return;
      const inter = (s.intersections && s.intersections[0]) || {};
      steps.push({
        text: CtRouter.osrmInstruction(s),
        name: s.name || '',
        ref: s.ref || '',
        distanceM: s.distance,
        location: [m.location[1], m.location[0]],
        type: m.type,
        modifier: m.modifier || '',
        exit: m.exit || null,
        turnAngle: (m.bearing_before != null && m.bearing_after != null)
          ? ((m.bearing_after - m.bearing_before + 540) % 360) - 180 : null,
        exitRef: s.exits ? String(s.exits).split(';')[0] : '',
        destinations: s.destinations || '',
        rotaryName: s.rotary_name || '',
        lanes: Array.isArray(inter.lanes) ? inter.lanes.map((l) => ({ indications: l.indications || [], valid: !!l.valid })) : null,
      });
    }));
    // Per-segment speed limits from OSM (only when the server returned them).
    let maxspeeds = null;
    const ms = [];
    legs.forEach((leg) => {
      const a = leg.annotation && leg.annotation.maxspeed;
      if (Array.isArray(a)) a.forEach((v) => ms.push(v && typeof v.speed === 'number' ? (v.unit === 'mph' ? Math.round(v.speed * 1.609) : v.speed) : null));
    });
    if (ms.length === coordinates.length - 1) maxspeeds = ms;

    // OSRM car durations are too optimistic for a heavy vehicle: use the slower of
    // the OSRM estimate and distance / average truck speed from settings.
    const avg = Math.max(30, Number(CtSettings.get('avgTruckSpeedKmh')) || 75);
    return {
      engine: 'osrm',
      truckAware: false,
      destinationName,
      coordinates,
      distanceM: r.distance,
      durationS: Math.max(r.duration, r.distance / (avg / 3.6)),
      maxspeeds,
      steps,
    };
  }

  async routeOrs(from, to, destinationName, via) {
    const t = CtSettings.get('truck');
    const body = {
      coordinates: [from, ...via, to].map((p) => [p[1], p[0]]),
      instructions: true,
      language: (window.CtI18n && ['es','en','fr','de','it'].includes(CtI18n.lang)) ? CtI18n.lang : 'es',
      units: 'm',
      extra_info: ['waytype'],
      options: {
        vehicle_type: 'hgv',
        profile_params: {
          restrictions: {
            height: Number(t.height),
            weight: Number(t.weight),
            length: Number(t.length),
            width: Number(t.width),
            hazmat: !!t.hazmat,
          },
        },
      },
    };
    let data;
    try {
      data = await CtUtil.fetchJson(CT_CONFIG.orsHgvUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/geo+json, application/json',
          'Authorization': CtSettings.get('orsApiKey').trim(),
        },
        body: JSON.stringify(body),
      }, 15000);
    } catch (e) {
      if (e.status === 401 || e.status === 403) throw new Error('Clave de OpenRouteService no válida');
      throw e;
    }
    const f = data.features && data.features[0];
    if (!f) throw new Error('OpenRouteService no encontró ruta');
    const coords = f.geometry.coordinates.map((c) => [c[1], c[0]]);
    const steps = [];
    const segs = f.properties.segments || [];
    segs.forEach((seg, si) => (seg.steps || []).forEach((s) => {
      const idx = Math.min(coords.length - 1, (s.way_points && s.way_points[0]) || 0);
      const k = CtRouter.orsKind(s.type, si < segs.length - 1);
      if (k.type === 'depart' && si > 0) return;
      steps.push({
        text: s.instruction,
        name: s.name && s.name !== '-' ? s.name : '',
        ref: '',
        distanceM: s.distance,
        location: coords[idx],
        type: k.type,
        modifier: k.modifier,
        exit: s.exit_number || null,
        exitRef: '',
        destinations: '',
        rotaryName: '',
        lanes: null,
      });
    }));
    return {
      engine: 'ors',
      truckAware: true,
      destinationName,
      coordinates: coords,
      distanceM: f.properties.summary.distance,
      durationS: f.properties.summary.duration,
      maxspeeds: null,
      steps,
    };
  }

  /** ORS instruction type code -> OSRM-like { type, modifier }. */
  static orsKind(code, isViaLeg) {
    const map = {
      0: ['turn', 'left'], 1: ['turn', 'right'], 2: ['turn', 'sharp left'], 3: ['turn', 'sharp right'],
      4: ['turn', 'slight left'], 5: ['turn', 'slight right'], 6: ['continue', 'straight'],
      7: ['roundabout', ''], 8: ['exit roundabout', ''], 9: ['turn', 'uturn'],
      10: [isViaLeg ? 'waypoint' : 'arrive', ''], 11: ['depart', ''], 12: ['fork', 'slight left'], 13: ['fork', 'slight right'],
    };
    const v = map[code] || ['continue', 'straight'];
    return { type: v[0], modifier: v[1] };
  }

  /** Builds a Spanish instruction from an OSRM v5 step (OSRM returns no text itself). */
  static osrmInstruction(step) {
    const m = step.maneuver || {};
    const name = step.name || step.ref || '';
    const towards = step.destinations ? ` dirección ${String(step.destinations).replace(/^[^:]*:\s*/, '').split(',')[0].trim()}` : '';
    const onto = name ? ` hacia ${name}` : towards;
    const mods = {
      'uturn': 'haz un cambio de sentido',
      'sharp right': 'gira bruscamente a la derecha',
      'right': 'gira a la derecha',
      'slight right': 'mantente a la derecha',
      'straight': 'continúa recto',
      'slight left': 'mantente a la izquierda',
      'left': 'gira a la izquierda',
      'sharp left': 'gira bruscamente a la izquierda',
    };
    const dir = mods[m.modifier] || 'continúa';
    const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
    const exitNo = step.exits ? ` ${String(step.exits).split(';')[0]}` : '';
    switch (m.type) {
      case 'depart': return `Sal${name ? ` por ${name}` : ''}`;
      case 'arrive': return 'Has llegado a tu destino';
      case 'roundabout':
      case 'rotary': {
        const ord = ['', 'primera', 'segunda', 'tercera', 'cuarta', 'quinta', 'sexta', 'séptima', 'octava'];
        const exit = m.exit && ord[m.exit] ? `la ${ord[m.exit]} salida` : 'la salida';
        return `En la rotonda, toma ${exit}${onto}`;
      }
      case 'exit roundabout':
      case 'exit rotary': return `Sal de la rotonda${onto}`;
      case 'on ramp': return `Toma la incorporación${onto}`;
      case 'off ramp': return `Toma la salida${exitNo}${towards || onto}`;
      case 'fork': return `En la bifurcación, ${dir}${onto}`;
      case 'merge': return `Incorpórate${onto}`;
      case 'end of road': return `Al final de la vía, ${dir}${onto}`;
      case 'new name': return `Continúa por ${name || 'la vía'}`;
      default: return `${cap(dir)}${onto}`;
    }
  }
}

window.ctRouter = new CtRouter();
