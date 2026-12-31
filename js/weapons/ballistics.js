// БАЛЛИСТИКА: полёт пули лучом, пробитие тонких преград с потерей энергии, рикошетные эффекты, зоны попаданий.
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { rayCapsule } from '../physics.js';
import { roomAt } from '../level/layout.js';
const M = CONFIG.materials, FLOOR = { f_parquet: 'wood', f_lino: 'wood' };
const V = () => new THREE.Vector3();
// shooter: 'player' | враг. targets: [{zones(), onHit(zone, dmg, point, dir, info)}]
export function fireBullet(game, o, dir, weapon, shooter, targets) {
  let energy = weapon.penetration, dmgK = 1, start = 0; const p = V(), n = V(), res = { hits: 0, victim: null }, done = new Set(); let hops = 0, inside = null; const back = .55, rear = V().copy(o).addScaledVector(dir, -back); // в упор ствол уже за телом цели, поэтому тела проверяются по всей длине ствола
  while (hops++ < 7 && start < 70) {
    const hit = game.physics.ray(o.x + dir.x * start, o.y + dir.y * start, o.z + dir.z * start, dir.x, dir.y, dir.z, 70 - start, c => c === inside || c.body); const wall = hit ? start + hit.t : 70;
    // тела до преграды
    let best = wall, vic = null, zone = null; for (const t of targets) { if (done.has(t)) continue; for (const z of t.hitZones()) { const d = rayCapsule(rear, dir, z.a, z.b, z.r) - back; if (d > (hops === 1 ? -back - .01 : start - .02) && d < best) { best = d; vic = t; zone = z.zone; } } }
    if (vic) { done.add(vic); p.copy(o).addScaledVector(dir, best); const base = weapon.damage[zone]; vic.onHit(zone, weapon.cap && dmgK < .99 ? Math.min(weapon.cap, base * dmgK) : Math.max(CONFIG.weapons.minPenDamage, base * dmgK), p.clone(), dir.clone(), { shooter, pen: dmgK < .99 }); res.hits++; res.victim ??= vic; res.zone ??= zone; n.copy(dir).negate(); game.particles.impact('blood', p, n); game.particles.impact('blood', p, dir); game.audio.play('flesh', p, .8); energy -= .28 * M.flesh.pen; dmgK *= .55; start = best + .05; const back = game.physics.ray(p.x, p.y, p.z, dir.x, dir.y, dir.z, 2.4, c => c.mat === 'glass'); if (back) game.decals.blood(V().set(back.x, back.y, back.z), V().set(back.nx, back.ny, back.nz), .16 + Math.random() * .22); if (energy <= 0) return res; continue; }
    if (!hit) return res;
    p.set(hit.x, hit.y, hit.z); n.set(hit.nx, hit.ny, hit.nz); const c = hit.c; let mat = c.mat; if (c.slab && n.y > .5) { const r = roomAt(p.x, p.y + .1, p.z); mat = game.range ? 'concrete' : r ? FLOOR[r.floor] ?? 'concrete' : 'dirt'; } const m = M[mat] ?? M.concrete, th = Math.max(.002, hit.exit - Math.max(0, hit.t));
    game.onImpact(p.clone(), n.clone(), mat, m.fx, c, shooter, dir);
    if (weapon.cap && c.structure && !c.door && mat !== 'glass') return res;   // пули врагов стены не пробивают
    const loss = m.pen * (mat === 'metal' && c.door ? .02 : th); if (energy - loss <= 0 || m.pen === Infinity) return res;
    energy -= loss; dmgK = Math.max(.3, dmgK * (1 - loss * .55)); start = start + hit.exit + .004; inside = c;
    p.copy(o).addScaledVector(dir, start); if (mat !== 'glass') { game.particles.impact(m.fx, p, dir, 1.2); if (c.door || c.structure) game.decals.hole(m.fx, p, dir.clone(), c.door); }
  } return res;
}
