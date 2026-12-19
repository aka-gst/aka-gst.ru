/*
 * ПРОШЛЫЕ «Я» — ПРИЗРАК ПРИДУМАННОГО ПРОШЛОГО И ЧТО ДЕРЕВНЯ О НЁМ ПОМНИТ
 * (этап 14, 27.10). Прохождения не было (меню v2: выбрал второе, сыграл
 * только первое — src/derevnya2/menyu.js) или оно было до того, как
 * прохождения начали записываться (старая память без записи), — призрак
 * всё равно ходит: его запись придумывается из события прошлого.
 *
 *   путь   от пристани (P.start) к месту события, дело там, потом к входу
 *          в башню тем путём, которым прошлое «вошло» (тихо — погреб,
 *          громко — окно машзала), к банке и к калитке; по проходимым
 *          клеткам (поиск в ширину), а где пути нет — сквозь двери и
 *          решётки: он прошёл, раз деревня его помнит;
 *   дело   то, что сделало событие, — тем же «легло» (огонь в сарай, вода в
 *          причал), на что мир ответит по-настоящему. Где ответ мира
 *          открыл бы закрытый прошлым способ (щиток за решёткой), — только
 *          замах (U), без вещества: придуманное прошлое не помогает.
 * Одна и та же запись при том же событии и зерне (меню пишет зерно).
 *
 * Здесь же — что из прошлого знают жители (temy): сарай, кража, банка,
 * легенда. Их читает src/derevnya2/legenda.js.
 */

import { TILE_SIZE, blocksMove, TILE } from '../level.js';
import { DEREVNYA2, DEREVNYA2_PUT as P } from './uroven.js';
import { SARAY, STRAZH_PRICHALA, STRAZH_MOSTA, YASHCHIK_KRYSHI, RESHETKA_SHCHITOVOY, SVECHA_KAPISHCHA } from './proshloe.js';
import { razobratZapis } from './prizrak-zapis.js';

const Q = TILE_SIZE / 4;
const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const SKOROST = 4;   /* клеток в секунду */
const SHAG = 0.5;

/* Где событие и что там сделано: kuda — где стоял, delo — [вид, стихия, клетка цели]. */
export const MESTA_SOBYTIY = {
  'sgorel-saray': { kuda: [SARAY.x0 - 1, SARAY.y0], delo: ['L', 'fire', [SARAY.x0, SARAY.y0]], tema: 'saray' },
  'vybito-okno-mashinnogo': { kuda: P.uOkna, delo: ['L', 'bolt', P.okno], tema: 'legenda' },
  'banka-ushla-rekoy': { kuda: STRAZH_PRICHALA, delo: ['L', 'water', STRAZH_PRICHALA], tema: 'legenda' },
  'pobit-strazh-u-mosta': { kuda: [STRAZH_MOSTA[0], STRAZH_MOSTA[1] + 1], delo: ['U', null, STRAZH_MOSTA], tema: 'legenda' },
  'razobran-yashchik': { kuda: [YASHCHIK_KRYSHI[0], YASHCHIK_KRYSHI[1] + 1], delo: ['L', 'wind', YASHCHIK_KRYSHI], tema: 'krazha' },
  'podzhog-pogreba': { kuda: P.uPogreba, delo: ['L', 'fire', [P.uPogreba[0] + 1, P.uPogreba[1]]], tema: 'saray' },
  'zamknut-shchitok': { kuda: P.uShchitovoy, delo: ['U', null, RESHETKA_SHCHITOVOY], tema: 'legenda' },
  'pogasheno-kapishche': { kuda: [SVECHA_KAPISHCHA[0], SVECHA_KAPISHCHA[1] + 1], delo: ['L', 'water', SVECHA_KAPISHCHA], tema: 'legenda' },
};
const VHOD = { tiho: P.uPogreba, gromko: P.uOkna };

/* Поиск в ширину по клеткам; skvoz — двери, решётки, окна проходимы. */
function poisk(L, from, to, skvoz) {
  const { w, h, tiles } = L;
  const mozhno = (i) => {
    const t = tiles[i];
    if (!blocksMove(t)) return true;
    return skvoz && (t === TILE.WOOD || t === TILE.METAL || t === TILE.FORCE || t === TILE.GLASS || t === TILE.WINDOW || t === TILE.DOOR || t === TILE.TABLE || t === TILE.BARREL);
  };
  const start = from[1] * w + from[0];
  const cel = to[1] * w + to[0];
  const otkuda = new Int32Array(w * h).fill(-1);
  otkuda[start] = start;
  const q = [start];
  for (let k = 0; k < q.length; k += 1) {
    const i = q[k];
    if (i === cel) break;
    const x = i % w;
    const y = (i - x) / w;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const j = ny * w + nx;
      if (otkuda[j] >= 0 || (j !== cel && !mozhno(j))) continue;
      otkuda[j] = i;
      q.push(j);
    }
  }
  if (otkuda[cel] < 0) return null;
  const put = [];
  for (let i = cel; i !== start; i = otkuda[i]) put.push([i % w, Math.floor(i / w)]);
  put.push(from);
  return put.reverse();
}

function marshrut(L, from, to) {
  return poisk(L, from, to, false) || poisk(L, from, to, true) || [from, to];
}

/* Сжатая запись по ряду (клетка | пауза | дело). */
class Pisar {
  constructor() { this.t = 0; this.p = ''; this.d = []; this.lx = null; this.ly = null; this.n = 0; this.x = 0; this.y = 0; }
  tochka() {
    const qx = Math.round(this.x / Q);
    const qy = Math.round(this.y / Q);
    if (this.lx === null || Math.abs(qx - this.lx) > 31 || Math.abs(qy - this.ly) > 31) this.p += `!${qx.toString(36)}.${qy.toString(36)}.0`;
    else this.p += `${ABC[qx - this.lx + 31]}${ABC[qy - this.ly + 31]}0`;
    this.lx = qx; this.ly = qy;
  }
  /* Время вперёд на s: точки на каждом шаге, движение — по прямой к (x, y). */
  idti(x, y, s) {
    const x0 = this.x;
    const y0 = this.y;
    const t0 = this.t;
    while (this.n * SHAG <= t0 + s) {
      const f = s > 0 ? Math.min(1, (this.n * SHAG - t0) / s) : 1;
      this.x = x0 + (x - x0) * f;
      this.y = y0 + (y - y0) * f;
      this.tochka();
      this.n += 1;
    }
    this.x = x; this.y = y; this.t = t0 + s;
  }
  poKletkam(kletki) {
    for (const [cx, cy] of kletki.slice(1)) {
      const x = (cx + 0.5) * TILE_SIZE;
      const y = (cy + 0.5) * TILE_SIZE;
      this.idti(x, y, Math.hypot(x - this.x, y - this.y) / (SKOROST * TILE_SIZE));
    }
  }
  delo(d) { this.d.push([Math.round(this.t * 10), ...d]); }
}

/*
 * Придуманная запись для события прошлого (z: запись истории { put,
 * sobytie, prohod }); seed — пауза перед делом (одно зерно — одна запись).
 * Ответ — сжатая запись (как szhatZapis), с пометкой vydumano.
 */
export function vydumatZapis(z, seed = 1, L = DEREVNYA2) {
  const pis = new Pisar();
  const start = P.start;
  pis.x = (start[0] + 0.5) * TILE_SIZE;
  pis.y = (start[1] + 0.5) * TILE_SIZE;
  pis.idti(pis.x, pis.y, 1 + (Math.abs(seed | 0) % 4));
  let gde = start;
  const m = z && MESTA_SOBYTIY[z.sobytie];
  if (m) {
    pis.poKletkam(marshrut(L, gde, m.kuda));
    gde = m.kuda;
    const [vid, stihiya, [tx, ty]] = m.delo;
    pis.delo(['V', Math.round(Math.atan2(ty - gde[1], tx - gde[0]) * 100)]);
    pis.idti(pis.x, pis.y, 0.4);
    if (vid === 'L') pis.delo(['L', stihiya, Math.round(((tx + 0.5) * TILE_SIZE) / Q), Math.round(((ty + 0.5) * TILE_SIZE) / Q), (ty * L.w + tx).toString(36)]);
    else pis.delo([vid, Math.round(((tx + 0.5) * TILE_SIZE) / Q), Math.round(((ty + 0.5) * TILE_SIZE) / Q)]);
    pis.idti(pis.x, pis.y, 1.6);
  }
  const vhod = VHOD[z && z.put] || P.uPogreba;
  pis.poKletkam(marshrut(L, gde, vhod));
  pis.poKletkam(marshrut(L, vhod, P.yadro));
  pis.delo(['B']);
  pis.poKletkam(marshrut(L, P.yadro, P.vyhod));
  return { v: 1, sh: SHAG, p: pis.p, d: pis.d, k: Math.round(pis.t * 10), vydumano: true };
}

/* О чём говорят жители: темы прошлого прохождения по его записи. */
export function temyZapisi(zap, sobytie = null) {
  const temy = new Set();
  if (sobytie && MESTA_SOBYTIY[sobytie]) temy.add(MESTA_SOBYTIY[sobytie].tema);
  if (!zap) return [...temy];
  const w = DEREVNYA2.w;
  for (const d of zap.dela) {
    if (d.vid === 'L' && d.stihii.includes('fire') && d.kletki.some((i) => {
      const x = i % w;
      const y = Math.floor(i / w);
      return x >= SARAY.x0 - 1 && x <= SARAY.x1 + 1 && y >= SARAY.y0 - 1 && y <= SARAY.y1 + 1;
    })) temy.add('saray');
    if (d.vid === 'K') temy.add('krazha');
    if (d.vid === 'B') temy.add('banka');
  }
  return [...temy];
}

/*
 * Призраки для прохождения n по истории прошлого (настоящей и придуманной):
 * две последние записи до n. Настоящая — флаг proshloe.zapis:<k> (flagi —
 * мешок «навсегда» этажа v2); нет записи (придумано, старая память) —
 * придуманная по событию. Ответ: [{ k, zapis (разобранная), temy }].
 */
export function prizrakiDlya(istoriya = [], n = 1, flagi = {}) {
  const out = [];
  const poK = new Map();
  for (const z of istoriya || []) if (z && (z.prohod | 0) >= 1) poK.set(z.prohod | 0, z);
  for (let k = Math.max(1, n - 2); k <= n - 1; k += 1) {
    const z = poK.get(k);
    if (!z) continue;
    const nastoyashchaya = !z.vydumano && flagi[`proshloe.zapis:${k}`];
    const zapis = razobratZapis(nastoyashchaya || vydumatZapis(z, k * 7919 + (z.sekund | 0)));
    if (!zapis) continue;
    out.push({ k, zapis, temy: temyZapisi(zapis, z.sobytie), banka: flagi[`proshloe.banka:${k}`] || null });
  }
  return out;
}

/* Кому можно отдать банку в конце 1-го и 2-го (src/glavnoe/banka.js). */
export const KOMU_BANKU = ['gildii', 'sbyt', 'sebe'];

/* Темы уровня (level.proshloeTemy, читает src/derevnya2/legenda.js):
   прохождение ≥ 2 — легенда и дежавю всегда; из записей прошлых — сарай,
   кража; кому отдана банка в прошлый раз. */
export function temyProshlogo(prohod, prizraki = []) {
  if ((prohod | 0) < 2) return [];
  const temy = [];
  const posl = prizraki.length ? prizraki[prizraki.length - 1] : null;
  if (posl && KOMU_BANKU.includes(posl.banka)) temy.push(`banka-${posl.banka}`);
  for (const t of ['saray', 'krazha']) if (prizraki.some((p) => (p.temy || []).includes(t))) temy.push(t);
  temy.push('legenda', 'dezhavyu');
  return temy;
}
