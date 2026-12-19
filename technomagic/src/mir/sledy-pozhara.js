/*
 * ПОСЛЕДСТВИЯ ОСТАЮТСЯ (замысел, docs/ZAMYSEL.md; Рот 29.11: «если мир
 * забывает, что ты сделал, твоё решение ничего не стоит»).
 *
 * До 29.11 сгоревшая копна, дверь, ящик становились чистым полом, а пол после
 * пожара — тем же, что до: через ~30 с сцену было не отличить от нетронутой
 * (замер: копна 9 клеток → FLOOR, obuglen/sgorelo 0, огонь на полу ушёл к 30 с).
 *
 * world.pepel — по клетке, навсегда на партию:
 *   0.5 — копоть: здесь горел пол;
 *   1   — зола: здесь сгорел предмет (клетка была горючей, огонь её снёс).
 * world.pepelT — когда клетка стала золой (угли тлеют SLEDY.tleyut с).
 * Вид — src/view3d/igra/khimiya.js (sledyPozhara). Стража помнит пожар —
 * dozorPepelishcha ниже.
 * Поломка для проверки: SLEDY.on = false (tests/posledstviya.mjs).
 */
import { GROUND } from '../field.js';
import { weakTo } from '../level.js';

export const SLEDY = { on: true, dozor: true, kopot: 0.5, zola: 1, tleyut: 40, stoyanka: 6, zaderzhka: 15 };

const gorit = (tile) => { const w = weakTo(tile); return Boolean(w && w.includes('burn')); };

export function shagSledov(world) {
  if (!SLEDY.on) return;
  const n = world.tiles.length;
  if (!world.pepel || world.pepel.length !== n) {
    world.pepel = new Float32Array(n);
    world.pepelT = new Float32Array(n);
    world.pepelBylo = Uint16Array.from(world.tiles);
  }
  const { pepel, pepelBylo, ground, tiles } = world;
  for (let i = 0; i < n; i += 1) {
    const ogon = ground[i] === GROUND.FIRE;
    if (tiles[i] !== pepelBylo[i]) {
      /* Клетка сменилась: была горючей и снесена в огне — зола. */
      if ((ogon || pepel[i] > 0) && gorit(pepelBylo[i])) {
        pepel[i] = SLEDY.zola;
        world.pepelT[i] = world.time;
      }
      pepelBylo[i] = tiles[i];
    }
    if (ogon && pepel[i] < SLEDY.kopot) pepel[i] = SLEDY.kopot;
  }
}

/*
 * Стража помнит пожар: когда у золы огонь погас, ближайший живой страж
 * переносит свой пост к пепелищу (дежурит там до конца партии) — пожар
 * поменял расстановку, и следующий ход игрока считается с ней. Раньше через
 * ~30 с оба стража стояли на прежних точках (замер 29.11).
 * Поломка для проверки: SLEDY.dozor = false.
 */
export function dozorPepelishcha(world, T, blocksMove) {
  /* Пока только там, где мерено (level.dozorPepla — «Комната»); в деревне много
     стражи и квестов, перенос поста там — отдельной проверкой. */
  if (!SLEDY.on || !SLEDY.dozor || world.pepelDozor || !world.pepel || !world.enemies.length) return;
  if (!world.level || !world.level.dozorPepla) return;
  const { pepel, ground } = world;
  let sx = 0, sy = 0, n = 0, ogon = false;
  for (let i = 0; i < pepel.length; i += 1) {
    if (pepel[i] < 1) continue;
    const x = i % world.w, y = (i / world.w) | 0;
    sx += x; sy += y; n += 1;
    for (let dy = -1; dy <= 1 && !ogon; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
      const j = (y + dy) * world.w + (x + dx);
      if (j >= 0 && j < ground.length && ground[j] === GROUND.FIRE) { ogon = true; break; }
    }
  }
  if (!n || ogon) { world.pepelGas = null; return; }
  /* Новые посты — через SLEDY.zaderzhka с после того, как пожар погас, и когда
     стража в покое: пока она разбирается с пожаром, это прежнее окно способа
     «огонь» (уносят банку к ~30-й с) — новые посты в него не врезаются. */
  if (world.pepelGas == null) world.pepelGas = world.time;
  if (world.time - world.pepelGas < SLEDY.zaderzhka) return;
  if (world.enemies.some((e) => e.alive && e.state !== 'idle')) return;
  const cx = sx / n, cy = sy / n;
  /* Ближайшая к середине пепелища проходимая клетка. */
  let best = null;
  for (let r = 0; r <= 6 && !best; r += 1) {
    for (let dy = -r; dy <= r && !best; dy += 1) for (let dx = -r; dx <= r; dx += 1) {
      const x = Math.round(cx) + dx, y = Math.round(cy) + dy;
      if (x < 0 || y < 0 || x >= world.w || y >= world.h) continue;
      if (blocksMove(world.tiles[y * world.w + x])) continue;
      best = { x: (x + 0.5) * T, y: (y + 0.5) * T };
      break;
    }
  }
  if (!best) return;
  const zhivye = world.enemies.filter((e) => e.alive && e.home);
  if (!zhivye.length) return;
  const strazh = zhivye.reduce((a, b) => (Math.hypot(b.home.x - best.x, b.home.y - best.y) < Math.hypot(a.home.x - best.x, a.home.y - best.y) ? b : a));
  strazh.home = best;
  strazh.post = { x: best.x, y: best.y };
  strazh.patrolWalk = true;
  strazh.homeField = null;
  strazh.dozorPepla = true;
  /* Второй становится обходчиком: дверь ↔ пепелище со стоянкой у каждого
     (Fable 29.11: «пепел забирает стража, но не открывает дверь» — второй
     вставал ровно в проём). Пока обходчик у пепла, дверь пуста — окно,
     которого без пожара нет. */
  const tochkaUPepla = { x: best.x + T, y: best.y + T };
  for (const e of zhivye) {
    if (e === strazh) continue;
    e.obkhod = { tochki: [{ x: e.home.x, y: e.home.y }, tochkaUPepla], k: 0, t: SLEDY.stoyanka };
  }
  world.pepelDozor = true;
  world.events.push({ type: 'strazha-pepelishche', x: best.x, y: best.y });
}

/* Обходчик: дошёл до точки и отстоял SLEDY.stoyanka с — идёт к следующей. */
export function shagObkhoda(world, dt, T) {
  if (!SLEDY.on || !SLEDY.dozor) return;
  for (const e of world.enemies) {
    const o = e.obkhod;
    if (!o || !e.alive) continue;
    const cel = o.tochki[o.k];
    /* Пост и дом — той же дверью, что распорядок (src/rasporyadok.js): дозорный
       в покое идёт к посту спокойно, только если patrolWalk. */
    if (e.home.x !== cel.x || e.home.y !== cel.y) { e.home = { x: cel.x, y: cel.y }; e.post = { x: cel.x, y: cel.y }; e.homeField = null; e.patrolWalk = true; }
    if (Math.hypot(e.x - cel.x, e.y - cel.y) > T * 0.75) continue;
    o.t -= dt;
    if (o.t > 0) continue;
    o.k = (o.k + 1) % o.tochki.length;
    o.t = SLEDY.stoyanka;
  }
}
