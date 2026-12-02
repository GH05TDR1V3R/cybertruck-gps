/**
 * CyberTruck GPS - maneuver arrows, lane guidance, motorway signpost and the
 * voice phrase (clip keys) for every route step. Pure helpers, no state.
 *
 * Only data received from the routing engine is shown: lanes and signpost
 * texts appear when OSRM returns them (OSM "turn:lanes", "destination" and
 * "junction:ref" tags); nothing is invented when they are missing.
 */
'use strict';

window.CtSigns = (function () {
  const NS = 'http://www.w3.org/2000/svg';

  /** Turn angle in degrees (-180..180, right positive) for a step. */
  function angleOf(step) {
    const m = step.modifier || '';
    const byMod = { 'straight': 0, 'slight right': 40, 'right': 90, 'sharp right': 135, 'slight left': -40, 'left': -90, 'sharp left': -135, 'uturn': 180 };
    if (step.type === 'off ramp' || step.type === 'fork' || step.type === 'on ramp' || step.type === 'merge') {
      if (/right/.test(m)) return 35;
      if (/left/.test(m)) return -35;
      return 0;
    }
    if (m in byMod) return byMod[m];
    if (step.turnAngle != null) return step.turnAngle;
    return 0;
  }

  function el(name, attrs) {
    const e = document.createElementNS(NS, name);
    Object.keys(attrs).forEach((k) => e.setAttribute(k, attrs[k]));
    return e;
  }

  /** Thick arrow along a polyline with a head at the end. */
  function arrow(svg, pts, color, width) {
    const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
    svg.append(el('path', { d, fill: 'none', stroke: color, 'stroke-width': width, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
    const [x1, y1] = pts[pts.length - 2];
    const [x2, y2] = pts[pts.length - 1];
    const a = Math.atan2(y2 - y1, x2 - x1);
    const L = width * 1.45, W = width * 1.25;
    const tip = [x2 + Math.cos(a) * L * 0.55, y2 + Math.sin(a) * L * 0.55];
    const b1 = [x2 + Math.cos(a + Math.PI / 2) * W, y2 + Math.sin(a + Math.PI / 2) * W];
    const b2 = [x2 + Math.cos(a - Math.PI / 2) * W, y2 + Math.sin(a - Math.PI / 2) * W];
    svg.append(el('polygon', { points: `${tip.join(',')} ${b1.join(',')} ${b2.join(',')}`, fill: color }));
  }

  /** Big maneuver pictogram (SVG element, 100x100). */
  function maneuverSvg(step, color = '#00f5ff') {
    const svg = el('svg', { viewBox: '0 0 100 100', class: 'mnv-svg' });
    if (!step) return svg;
    const t = step.type;
    if (t === 'arrive' || t === 'waypoint') {
      svg.append(el('path', { d: 'M50 92 C50 92 22 60 22 40 a28 28 0 0 1 56 0 C78 60 50 92 50 92z', fill: 'none', stroke: color, 'stroke-width': 7 }));
      svg.append(el('circle', { cx: 50, cy: 40, r: 10, fill: t === 'waypoint' ? '#ffaa00' : '#ff00ff' }));
      return svg;
    }
    if (t === 'roundabout' || t === 'rotary' || t === 'exit roundabout' || t === 'exit rotary') {
      const cx = 50, cy = 46, r = 17;
      svg.append(el('circle', { cx, cy, r, fill: 'none', stroke: 'rgba(255,255,255,0.35)', 'stroke-width': 7 }));
      const ang = (step.turnAngle != null ? step.turnAngle : angleOf(step)) || 0;
      // entry from the bottom, exit at the turn angle measured clockwise from "up"
      const rad = (ang - 90) * Math.PI / 180;
      const pts = [[50, 95], [50, cy + r]];
      // go round counter-clockwise (right-hand traffic) from bottom to exit point
      const start = 90, end = (ang - 90 + 360) % 360;
      let sweep = (start - end + 360) % 360;
      if (sweep < 20) sweep += 360;
      for (let s = 10; s <= sweep; s += 10) {
        const th = (start - s) * Math.PI / 180;
        pts.push([cx + Math.cos(th) * r, cy + Math.sin(th) * r]);
      }
      pts.push([cx + Math.cos(rad) * (r + 26), cy + Math.sin(rad) * (r + 26)]);
      arrow(svg, pts, color, 8);
      if (step.exit) {
        const txt = el('text', { x: cx, y: cy + 8, 'text-anchor': 'middle', 'font-size': 22, 'font-weight': 900, fill: '#fff', 'font-family': 'Orbitron, sans-serif' });
        txt.textContent = String(step.exit);
        svg.append(txt);
      }
      return svg;
    }
    const ang = angleOf(step);
    if (Math.abs(ang) >= 170) {
      arrow(svg, [[62, 92], [62, 40], [62, 28], [50, 18], [38, 28], [38, 40], [38, 62]], color, 10);
      return svg;
    }
    const pivot = [50, 56];
    const rad = (ang - 90) * Math.PI / 180;
    const len = Math.abs(ang) > 100 ? 30 : 36;
    // faint "other road" for context
    if (ang !== 0) svg.append(el('path', { d: 'M50 56 L50 10', stroke: 'rgba(255,255,255,0.22)', 'stroke-width': 9, 'stroke-linecap': 'round' }));
    arrow(svg, [[50, 94], pivot, [pivot[0] + Math.cos(rad) * len, pivot[1] + Math.sin(rad) * len]], color, 10);
    return svg;
  }

  const laneAng = { 'straight': 0, 'none': 0, 'slight right': 35, 'right': 75, 'sharp right': 120, 'slight left': -35, 'left': -75, 'sharp left': -120, 'uturn': 180, 'merge to left': -25, 'merge to right': 25 };

  /** One lane pictogram (several arrows when the lane has several directions). */
  function laneSvg(lane, chosenAngle) {
    const svg = el('svg', { viewBox: '0 0 40 60', class: 'lane-svg' + (lane.valid ? ' lane-valid' : '') });
    const inds = lane.indications.length ? lane.indications : ['straight'];
    inds.forEach((ind) => {
      const a = laneAng[ind] != null ? laneAng[ind] : 0;
      const on = lane.valid && (chosenAngle == null || Math.abs(a - chosenAngle) < 60 || inds.length === 1);
      const col = on ? '#00ff88' : 'rgba(200,215,230,0.38)';
      if (Math.abs(a) >= 170) { arrow(svg, [[24, 56], [24, 24], [16, 14], [10, 26], [10, 36]], col, 4.5); return; }
      const r = (a - 90) * Math.PI / 180;
      arrow(svg, [[20, 58], [20, 32], [20 + Math.cos(r) * 15, 32 + Math.sin(r) * 15]], col, 4.5);
    });
    return svg;
  }

  function lanesRow(lanes, step) {
    const box = document.createElement('div');
    box.className = 'lanes-row';
    if (!lanes || lanes.length < 2 || !lanes.some((l) => l.valid) || lanes.every((l) => l.valid)) return null;
    const chosen = angleOf(step);
    lanes.forEach((l, i) => {
      if (i) { const sep = document.createElement('span'); sep.className = 'lane-sep'; box.append(sep); }
      box.append(laneSvg(l, chosen));
    });
    return box;
  }

  /** "A-4,E-5: Madrid, Córdoba" -> { refs: ['A-4','E-5'], names: ['Madrid','Córdoba'] } */
  function parseDestinations(s) {
    if (!s) return { refs: [], names: [] };
    let refs = [], rest = s;
    const i = s.indexOf(':');
    if (i > 0) { refs = s.slice(0, i).split(/[,;]/).map((x) => x.trim()).filter(Boolean); rest = s.slice(i + 1); }
    const names = rest.split(/[,;]/).map((x) => x.trim()).filter(Boolean);
    return { refs, names };
  }

  /** Road ref badge class (Spanish colours). */
  function refClass(ref) {
    const r = ref.toUpperCase();
    if (/^AP-?\d/.test(r) || /^R-?\d/.test(r)) return 'ref-ap';
    if (/^A-?\d/.test(r) || /^(M|B|V|SE|Z|MU|MA|CA|GR)-\d{2}$/.test(r)) return 'ref-a';
    if (/^E-?\d/.test(r)) return 'ref-e';
    if (/^N-?\d/.test(r)) return 'ref-n';
    return 'ref-other';
  }

  /** Signpost box for motorway exits / forks (null when the step has no sign data). */
  function signpost(step) {
    const dest = parseDestinations(step.destinations);
    const refs = dest.refs.length ? dest.refs : (step.ref ? step.ref.split(/[;,]/).map((x) => x.trim()) : []);
    if (!dest.names.length && !refs.length && !step.exitRef) return null;
    const box = document.createElement('div');
    const isMotorway = step.type === 'off ramp' || step.type === 'fork' || step.type === 'on ramp' || refs.some((r) => /^(A|AP|E|R)-?\d/i.test(r));
    box.className = 'signpost ' + (isMotorway ? 'signpost-motorway' : 'signpost-road') + (/left/.test(step.modifier) ? ' sign-left' : ' sign-right');
    const top = document.createElement('div');
    top.className = 'signpost-top';
    if (step.exitRef) {
      const ex = document.createElement('span');
      ex.className = 'sign-exit';
      ex.textContent = `SALIDA ${step.exitRef}`;
      top.append(ex);
    }
    refs.slice(0, 3).forEach((r) => {
      const b = document.createElement('span');
      b.className = 'sign-ref ' + refClass(r);
      b.textContent = r;
      top.append(b);
    });
    const arrowWrap = document.createElement('span');
    arrowWrap.className = 'sign-arrow';
    arrowWrap.append(maneuverSvg(Object.assign({}, step, { type: 'turn' }), '#ffffff'));
    top.append(arrowWrap);
    box.append(top);
    dest.names.slice(0, 3).forEach((n) => {
      const d = document.createElement('div');
      d.className = 'sign-dest';
      d.textContent = n;
      box.append(d);
    });
    if (!dest.names.length && step.name) {
      const d = document.createElement('div');
      d.className = 'sign-dest';
      d.textContent = step.name;
      box.append(d);
    }
    return box;
  }

  /** Steps that do not need a prompt or a sign (road just changes name...). */
  function isSilent(step) {
    if (!step) return true;
    if (step.type === 'depart' || step.type === 'new name' || step.type === 'notification') return true;
    if (step.type === 'continue' && (!step.modifier || step.modifier === 'straight')) return true;
    return false;
  }

  /** Clip key for the action of a step. */
  function actionKey(step) {
    const m = step.modifier || '';
    const side = /right/.test(m) ? 'right' : /left/.test(m) ? 'left' : '';
    const turnKey = { 'right': 'right', 'left': 'left', 'sharp right': 'sharp_right', 'sharp left': 'sharp_left', 'slight right': 'slight_right', 'slight left': 'slight_left', 'straight': 'straight', 'uturn': 'uturn' }[m] || 'straight';
    switch (step.type) {
      case 'arrive': return 'arrive';
      case 'waypoint': return 'services';
      case 'roundabout': case 'rotary': return step.exit >= 1 && step.exit <= 6 ? `rb${step.exit}` : 'rb';
      case 'exit roundabout': case 'exit rotary': return 'rb_exit';
      case 'off ramp': return side ? `exit_${side}` : 'exit';
      case 'on ramp': return 'onramp';
      case 'merge': return 'merge';
      case 'fork': return side ? `fork_${side}` : turnKey;
      case 'end of road': return side ? `end_${side}` : turnKey;
      default: return turnKey;
    }
  }

  /** Lane hint clip when the valid lanes are clearly on one side. */
  function laneKey(lanes) {
    if (!lanes || lanes.length < 2) return null;
    const valid = lanes.map((l, i) => (l.valid ? i : -1)).filter((i) => i >= 0);
    if (!valid.length || valid.length === lanes.length) return null;
    const n = lanes.length;
    if (valid[0] === 0 && valid[valid.length - 1] < n - 1) return 'lane_left';
    if (valid[valid.length - 1] === n - 1 && valid[0] > 0) return 'lane_right';
    if (valid[0] > 0 && valid[valid.length - 1] < n - 1) return 'lane_center';
    return null;
  }

  /** On-screen instruction in the interface language, built from structured data. */
  function instruction(step) {
    const t = CtI18n.t;
    const m = step.modifier || '';
    const dirKey = { 'uturn': 'd_uturn', 'sharp right': 'd_sharp_right', 'right': 'd_right', 'slight right': 'd_slight_right', 'straight': 'd_straight', 'slight left': 'd_slight_left', 'left': 'd_left', 'sharp left': 'd_sharp_left' }[m] || 'd_continue';
    const dir = t(dirKey);
    const dest = parseDestinations(step.destinations).names[0] || '';
    const onto = step.name ? t('in_towards', { x: step.name }) : (dest ? t('in_direction', { x: dest }) : '');
    const toward = dest ? t('in_direction', { x: dest }) : onto;
    const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
    switch (step.type) {
      case 'depart': return step.name ? t('in_depart', { name: step.name }) : t('in_depart0');
      case 'arrive': return t('in_arrive');
      case 'waypoint': return t('in_waypoint');
      case 'roundabout': case 'rotary': {
        const ords = t('ord');
        return (step.exit && ords[step.exit] ? t('in_rb', { ord: ords[step.exit] }) : t('in_rb0')) + onto;
      }
      case 'exit roundabout': case 'exit rotary': return t('in_rbexit') + onto;
      case 'off ramp': return (step.exitRef ? t('in_offramp_n', { n: step.exitRef }) : t('in_offramp')) + toward;
      case 'on ramp': return t('in_onramp') + onto;
      case 'merge': return t('in_merge') + onto;
      case 'fork': return t('in_fork', { dir }) + onto;
      case 'end of road': return t('in_end', { dir }) + onto;
      case 'new name': return t('in_newname', { name: step.name || '…' });
      default: return cap(dir) + onto;
    }
  }

  return { instruction, angleOf, maneuverSvg, lanesRow, signpost, parseDestinations, isSilent, actionKey, laneKey };
})();
