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
 *     distanceM, durationS, steps: [{ text, name, distanceM, location: [lat, lng] }] }
 */
'use strict';

class CtRouter {
  async route(from, to, destinationName) {
    const engine = CtSettings.get('routingEngine');
    if (engine === 'ors') {
      if (!CtSettings.hasOrsKey()) {
        throw new Error('Falta la clave de OpenRouteService. Añádela en Ajustes o usa OSRM.');
      }
      return this.routeOrs(from, to, destinationName);
    }
    return this.routeOsrm(from, to, destinationName);
  }

  async routeOsrm(from, to, destinationName) {
    const url = `${CT_CONFIG.osrmRouteUrl}${from[1]},${from[0]};${to[1]},${to[0]}` +
      '?overview=full&geometries=geojson&steps=true';
    const data = await CtUtil.fetchJson(url, {}, 12000);
    if (!data.routes || !data.routes.length) throw new Error('OSRM no encontró ruta');
    const r = data.routes[0];
    const steps = [];
    (r.legs || []).forEach((leg) => (leg.steps || []).forEach((s) => {
      steps.push({
        text: CtRouter.osrmInstruction(s),
        name: s.name || s.ref || '',
        distanceM: s.distance,
        location: [s.maneuver.location[1], s.maneuver.location[0]],
      });
    }));
    // OSRM car durations are too optimistic for a heavy vehicle: use the slower of
    // the OSRM estimate and distance / average truck speed from settings.
    const avg = Math.max(30, Number(CtSettings.get('avgTruckSpeedKmh')) || 75);
    return {
      engine: 'osrm',
      truckAware: false,
      destinationName,
      coordinates: r.geometry.coordinates.map((c) => [c[1], c[0]]),
      distanceM: r.distance,
      durationS: Math.max(r.duration, r.distance / (avg / 3.6)),
      steps,
    };
  }

  async routeOrs(from, to, destinationName) {
    const t = CtSettings.get('truck');
    const body = {
      coordinates: [[from[1], from[0]], [to[1], to[0]]],
      instructions: true,
      language: 'es',
      units: 'm',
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
    (f.properties.segments || []).forEach((seg) => (seg.steps || []).forEach((s) => {
      const idx = Math.min(coords.length - 1, (s.way_points && s.way_points[0]) || 0);
      steps.push({ text: s.instruction, name: s.name && s.name !== '-' ? s.name : '', distanceM: s.distance, location: coords[idx] });
    }));
    return {
      engine: 'ors',
      truckAware: true,
      destinationName,
      coordinates: coords,
      distanceM: f.properties.summary.distance,
      durationS: f.properties.summary.duration,
      steps,
    };
  }

  /** Builds a Spanish instruction from an OSRM v5 step (OSRM returns no text itself). */
  static osrmInstruction(step) {
    const m = step.maneuver || {};
    const name = step.name || step.ref || '';
    const onto = name ? ` hacia ${name}` : '';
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
      case 'off ramp': return `Toma la salida${onto}`;
      case 'fork': return `En la bifurcación, ${dir}${onto}`;
      case 'merge': return `Incorpórate${onto}`;
      case 'end of road': return `Al final de la vía, ${dir}${onto}`;
      case 'new name': return `Continúa por ${name || 'la vía'}`;
      default: return `${cap(dir)}${onto}`;
    }
  }
}

window.ctRouter = new CtRouter();
