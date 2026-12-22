// Creazione dei proiettili: da dove partono, a che velocità, verso chi.
import { angleDiff, dist2, lerp } from '../../math.js';
import { LAUNCH_DIST, LIFE, SPEED, cruise } from './tuning.js';
import { hasPath, nearestSeg, wallAt } from './world.js';
import { isActive, isBattle } from './state.js';
import { spawn } from './spawn.js';

/** Punto di uscita: si ferma prima dei muri, così niente nasce dall'altra parte di una parete. */
function muzzle(race, k, ang) {
  let x = k.x, y = k.y;
  for (let d = 4; d <= LAUNCH_DIST; d += 4) {
    const nx = k.x + Math.cos(ang) * d, ny = k.y + Math.sin(ang) * d;
    if (wallAt(race.track, nx, ny)) break;
    x = nx; y = ny;
  }
  return { x, y, z: Math.max(0, k.z) };
}

function shoot(race, k, type, ang, speed, extra) {
  return spawn(race, type, {
    ...muzzle(race, k, ang), vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed, ang, owner: k.idx, ...extra,
  });
}

/** Il kart subito davanti in classifica; in battaglia il più vicino, preferendo quelli di fronte. */
export function hunterTarget(race, k) {
  let best = null, score = Infinity;
  for (const o of race.karts) {
    if (o === k || !isActive(o)) continue;
    let s;
    if (isBattle(race)) {
      const off = Math.abs(angleDiff(Math.atan2(o.y - k.y, o.x - k.x), k.ang));
      s = Math.sqrt(dist2(o.x, o.y, k.x, k.y)) * (1 + off);
    } else {
      if (o.rank >= k.rank) continue;
      s = k.rank - o.rank;
    }
    if (s < score) { score = s; best = o; }
  }
  return best ? best.idx : -1;
}

/** `dir`: +1 avanti, -1 indietro. */
export function launch(race, k, id, dir) {
  const back = dir < 0, ang = back ? k.ang + Math.PI : k.ang, base = cruise(race);
  // Chi è già velocissimo (stella, peperoncino) non deve tamponare il proprio disco.
  const ahead = (mul) => (back ? base * mul * 0.9 : Math.max(base * mul, k.speed + 140));
  const lob = Math.max(0, k.speed);
  switch (id) {
    case 'buccia':
      return back
        ? shoot(race, k, 'buccia', ang, 0, { state: k.z > 0 ? 'volo' : 'terra' })
        : shoot(race, k, 'buccia', ang, lob + 280, { vz: 185, z: k.z + 12, state: 'volo' });
    case 'bomba':
      return back
        ? shoot(race, k, 'bomba', ang, 0, { state: k.z > 0 ? 'volo' : 'terra', ttl: LIFE.bombaTerra * 1.4 })
        : shoot(race, k, 'bomba', ang, lob + 290, { vz: 200, z: k.z + 12, state: 'volo' });
    case 'disco':
      return shoot(race, k, 'disco', ang, ahead(SPEED.disco), { n: 0 });
    case 'cacciatore': {
      const target = back ? -1 : hunterTarget(race, k), seeks = target >= 0;
      return shoot(race, k, 'cacciatore', ang, ahead(SPEED.cacciatore), {
        target, state: seeks ? 'via' : 'dritto', ttl: seeks ? LIFE.cacciatore : LIFE.cacciatoreDritto,
        seg: hasPath(race.track) ? nearestSeg(race.track, k.x, k.y) : 0,
      });
    }
    case 'fuoco':
      return shoot(race, k, 'fuoco', ang, ahead(SPEED.fuoco), { n: 0, z: k.z + 8, vz: 40 });
    case 'boomerang':
      return shoot(race, k, 'boomerang', ang, ahead(SPEED.boomerang), { state: 'va', mask: 0, z: k.z + 6 });
    default:
      throw new Error(`Oggetto non lanciabile: ${id}`);
  }
}

export function launchCorona(race, k) {
  const p = nearestSeg(race.track, k.x, k.y);
  return spawn(race, 'corona', {
    x: k.x, y: k.y, z: k.z + 14, ang: k.ang, owner: k.idx, state: 'volo', p,
    ox: k.x - race.track.path[p].x, oy: k.y - race.track.path[p].y,
  });
}

/** Monete sparse da chi è stato colpito: restano a terra per chi passa. */
export function scatterCoins(race, k, n) {
  for (let i = 0; i < n; i++) {
    const a = race.rng.range(-Math.PI, Math.PI), v = race.rng.range(60, 130);
    spawn(race, 'moneta', {
      x: k.x, y: k.y, z: Math.max(0, k.z) + 10, vx: Math.cos(a) * v + k.vx * 0.3, vy: Math.sin(a) * v + k.vy * 0.3,
      vz: lerp(110, 170, race.rng.next()), owner: k.idx, state: 'volo',
    });
  }
}
