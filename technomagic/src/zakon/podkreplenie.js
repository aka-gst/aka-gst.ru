/*
 * «УБИЛ СТРАЖНИКА — ПРИШЛИ ТРОЕ» (27.10, этап 3; разбор —
 * docs/RAZBOR-ULTIMA-ONLINE.md §3.2, «Стража UO»: убил стражника — через
 * 2,5 с ещё трое).
 *
 * У нас не телепорт и не мгновенное убийство: подкрепление ПРИХОДИТ ногами
 * от ближайшей караулки (level.podkreplenie.iz — клетки, откуда выходят),
 * которую герой не видит, и обыскивает место убийства (как обыск по
 * доносу, src/vospriyatie/svideteli.js, startSearch), а потом стоят там
 * оцеплением (пост у тела). Увидят героя — погоня
 * (в розыске без «проходи», src/zakon/rozysk.js).
 *
 * Кто не видел — тот не знает: подкрепление зовёт не смерть, а ЗНАНИЕ о ней.
 * Убийство стража стало известно, когда:
 *   * страж видел его в миг убийства (погоня 'crime-kill', tolchok.js);
 *   * житель видел и закричал («Убили! Стража!», событие scream);
 *   * свидетель добежал и донёс (report kind 'kill');
 *   * страж нашёл труп (corpse-found).
 * Одно убийство — одна волна; волн не больше PODKREPLENIE.voln за
 * прохождение. Убийство, о котором узнали, — ещё и розыск.
 *
 * Поломка для проверки: PODKREPLENIE.on = false — никто не приходит.
 */

import { TILE_SIZE } from '../level.js';
import { hasSight } from '../mir/telo.js';
import { ALARM } from '../vendor/stels-ii@1.0.0/tuning.js';
import { speak } from '../vospriyatie/tolchok.js';
import { noteAlarm } from '../mir/pitanie.js';
import { zakonVkl, nachatRozysk } from './rozysk.js';

export const PODKREPLENIE = { on: true, cherez: 2.5, skolko: 3, voln: 2, vidnoKletok: 10 };
export const SLOVA_PODKREPLENIYA = { prishli: ['Где тут нашего положили? Разойдись!'] };
export const vseSlovaPodkrepleniya = () => Object.values(SLOVA_PODKREPLENIYA).flat();

const T = TILE_SIZE;

const sost = (world) => {
  if (!world.podkreplenie) world.podkreplenie = { ubitye: [], zhdut: [], voln: 0, prishlo: 0 };
  return world.podkreplenie;
};

/* Новый стражник — того же устройства, что у этажа (src/mir/sozdanie.js). */
function novyyStrazh(x, y, angle) {
  return {
    kind: 'thug', weapon: 'bat', element: null, resist: null, ammo: 99,
    x, y, vx: 0, vy: 0,
    home: { x, y },
    post: { x, y, angle },
    angle,
    alive: true, downed: 0, stagger: 0,
    state: 'idle', think: 0, heard: null, suspicion: 0,
    windup: 0, cooldown: 0.3, step: 0,
    podkreplenie: true,
  };
}

/* Откуда выйти: из клеток этажа — та, которую герой не видит, ближайшая к месту. */
function otkuda(world, mesto) {
  const iz = (world.level.podkreplenie && world.level.podkreplenie.iz) || [];
  const p = world.player;
  const kandidaty = iz.map(([cx, cy]) => {
    const x = (cx + 0.5) * T;
    const y = (cy + 0.5) * T;
    const vidno = Math.hypot(p.x - x, p.y - y) < PODKREPLENIE.vidnoKletok * T && hasSight(world, p.x, p.y, x, y);
    return { x, y, vidno, d: Math.hypot(mesto.x - x, mesto.y - y) };
  }).sort((a, b) => (a.vidno - b.vidno) || (a.d - b.d));
  return kandidaty[0] || null;
}

/* Шаг мира (src/mir/shag.js, после закона). */
export function shagPodkrepleniya(world) {
  if (!PODKREPLENIE.on || !zakonVkl(world)) return;
  const s = sost(world);
  const now = world.clock || 0;
  /* Убийства стражи этого кадра — не от стражи. */
  for (const e of world.events) {
    if (e.type === 'kill' && e.by !== 'enemy') s.ubitye.push({ x: e.x, y: e.y, t: now, izvestno: false });
  }
  /* Узнали? — по событию, у которого есть место. */
  for (const e of world.events) {
    const pro = (e.type === 'spot' && e.cause === 'crime-kill')
      || (e.type === 'scream' && e.kind === 'kill')
      || (e.type === 'report' && e.kind === 'kill')
      || e.type === 'corpse-found';
    if (!pro) continue;
    const x = e.type === 'spot' ? world.player.x : e.x;
    const y = e.type === 'spot' ? world.player.y : e.y;
    /* Какое убийство: ближайшее неизвестное (крик и донос — с места
       преступления, труп — с места тела). */
    let best = null;
    for (const u of s.ubitye) {
      if (u.izvestno) continue;
      const d = Math.hypot(u.x - x, u.y - y);
      if (!best || d < best.d) best = { u, d };
    }
    if (!best) continue;
    best.u.izvestno = true;
    nachatRozysk(world, 'kill');
    if (s.voln >= PODKREPLENIE.voln) continue;
    s.voln += 1;
    s.zhdut.push({ t: now + PODKREPLENIE.cherez, mesto: { x: best.u.x, y: best.u.y } });
    world.events.push({ type: 'podkreplenie-zov', x: best.u.x, y: best.u.y, cherez: PODKREPLENIE.cherez });
  }
  /* Пришли. */
  for (const z of s.zhdut.splice(0).filter((q) => { if (q.t > now) { s.zhdut.push(q); return false; } return true; })) {
    const o = otkuda(world, z.mesto);
    if (!o) continue;
    const ugol = Math.atan2(z.mesto.y - o.y, z.mesto.x - o.x);
    const novye = [];
    for (let i = 0; i < PODKREPLENIE.skolko; i += 1) {
      /* Гуськом: второй и третий — на полклетки сзади, чтобы не стоять в одной точке. */
      const g = novyyStrazh(o.x - Math.cos(ugol) * i * 0.5 * T + Math.sin(ugol) * (i - 1) * 0.3 * T, o.y - Math.sin(ugol) * i * 0.5 * T - Math.cos(ugol) * (i - 1) * 0.3 * T, ugol);
      /* Пост — место убийства: оцепление. Обыск ПОИСКА этажа гаснет за
         20 с, а шум и чужие окрики сбивают его раньше (проверено прогоном:
         обыск из караулки возвращал троих домой с полпути); пост
         держит — сбитый страж возвращается не в караулку, а к телу. */
      g.home = { x: z.mesto.x + (i - 1) * 0.6 * T, y: z.mesto.y + 0.6 * T };
      g.post = { x: g.home.x, y: g.home.y, angle: ugol };
      g.state = 'search';
      g.searchPoint = { x: z.mesto.x, y: z.mesto.y };
      g.searchUntil = world.time + ALARM.searchTime;
      world.enemies.push(g);
      world.total = (world.total || 0) + 1;
      novye.push(g);
    }
    s.prishlo += novye.length;
    /* Пришли с обыском — этаж в ПОИСКЕ у места убийства (иначе обыск
       тихого этажа кончается, не начавшись: src/ii/dumat.js, 'search'). */
    if (world.trevoga) noteAlarm(world, 'report', z.mesto.x, z.mesto.y);
    speak(world, novye[0], SLOVA_PODKREPLENIYA.prishli[0], 'guard', 'podkreplenie');
    world.events.push({ type: 'podkreplenie', skolko: novye.length, x: o.x, y: o.y, k: z.mesto });
  }
}
