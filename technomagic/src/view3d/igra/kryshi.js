/*
 * Изометрия игры: слой КРЫШ ДОМОВ (27.10; дома и скаты —
 * src/view3d/scena/kryshi.js, решение — docs/KRYSHI-BG3.md).
 *
 * Каждый дом — свой запечённый буфер (gl.setStatic, ключ krysha@dN) с
 * рамкой: кадр не рисует крыши за экраном, а прозрачность — у каждого
 * дома своя (s.alpha, dvizhok/kadr.js рисует такой буфер после
 * непрозрачного, глубиной своей ближней грани, как призраки стен).
 *
 * Цель прозрачности дома, по герою (или телу, которым он ходит):
 *   0     — герой в доме, в его проёме (дверь, окно), в шаге от проёма
 *           снаружи (BLIZKO) или над ним (полёт, навес);
 *   PRIZRAK — дом стоит между героем и камерой (луч от ступней или
 *           головы к камере проходит через крышу) — как стена-призрак;
 *   1     — иначе: издалека крыша, внутрь не видно.
 * К цели — плавно (SKOROST в секунду); первый кадр этажа — сразу, без
 * гаснущей крыши на входе. Стена дома сгорела или сломана — крыша
 * уходит насовсем: висящая над пепелищем кровля врала бы.
 *
 * Мир не трогается; правила зрения стражи — свои (src/vospriyatie/),
 * крыш они не знают.
 */

import { TILE } from '../../level.js';
import { Node } from '../engine.js';
import { T } from './konstanty.js';
import { KRYSHI, etazhDoma, naytiDoma, oblastKrysh, osnovanieKryshi, pechKryshi, ramkaKryshi, razmeryKryshi, vysotaKrovli } from '../scena/kryshi.js';
import { VID_MIRA, izbyVidimye } from '../scena/vid-mira.js';

export const KRYSHA = { PRIZRAK: 0.3, SKOROST: 3.2, BLIZKO: 1.6 };

/* Луч из точки p по направлению d (к камере) — пересекает ли рамку. */
function luchVRamku(p, d, b) {
  let t0 = 0, t1 = 1e4;
  for (let a = 0; a < 3; a += 1) {
    if (Math.abs(d[a]) < 1e-9) { if (p[a] < b[a] || p[a] > b[a + 3]) return false; continue; }
    let u = (b[a] - p[a]) / d[a], v = (b[a + 3] - p[a]) / d[a];
    if (u > v) [u, v] = [v, u];
    t0 = Math.max(t0, u); t1 = Math.min(t1, v);
    if (t0 > t1) return false;
  }
  return true;
}

/*
 * Закрывает ли кровля дома точку p от камеры: луч к камере шагами по
 * 0,08 — хоть одна точка под скатом (выше основания, ниже кровли над ней).
 * Рамкой дома — только отбор: в рамке ещё свес и воздух над карнизом, и по
 * одной рамке крыша гасла, когда герой просто стоял за углом.
 */
function zakryvaet(d, p, dir) {
  if (!luchVRamku(p, dir, d.luch)) return false;
  const verh = d.luch[4];
  const tMax = dir[1] > 1e-3 ? (verh - p[1]) / dir[1] : 30;
  for (let t = 0.04; t <= tMax; t += 0.08) {
    const x = p[0] + dir[0] * t, y = p[1] + dir[1] * t, z = p[2] + dir[2] * t;
    for (const r of d.razmery) if (y >= r.y0 - 0.05 && y <= vysotaKrovli(r, x, z)) return true;
  }
  return false;
}

export function createKryshi(gl) {
  let world = null;
  let pep = null;
  let doma = [];
  let statics = null;
  let pervyy = true;
  let izbaBylo = false;
  let byloOn = KRYSHI.on;
  /* Избы Глаз (?izba) — со своей крышей: пока модель не пришла, дом
     под крышей тёсом, пришла — наша снимается (перестройка). */
  const izbaEst = () => Boolean(gl.models && gl.models.has && gl.models.has('mir/izba'));
  const stats = { domov: 0, vidno: 0, prozrachnyh: 0, vnutri: -1 };

  function snyat() {
    gl.statics = gl.statics.filter((s) => !s.key.startsWith('krysha@'));
    doma = [];
  }

  function postroit(w) {
    snyat();
    world = w; pep = w.level && w.level.pepelishche; byloOn = KRYSHI.on;
    const oblast = oblastKrysh(w.level);
    if (!oblast) return;
    izbaBylo = izbaEst();
    const izby = izbaBylo && w.level.vidMira ? izbyVidimye(w.level.vidMira) : [];
    const tileAt = (x, y) => (x < 0 || y < 0 || x >= w.w || y >= w.h ? TILE.WALL : w.tiles[y * w.w + x]);
    /* Дома ищутся и без крыш (?kryshi=0): маска интерьера меряет кадр «до». */
    doma = naytiDoma(w, { oblast, pepelishche: pep, izby }).map((d0) => {
      const d = { ...d0, et: etazhDoma(d0, Boolean(w.level && w.level.lodki)) };
      const key = `krysha@d${d.id}`;
      const bounds = ramkaKryshi(d);
      const luch = [bounds[0], osnovanieKryshi() - 0.1, bounds[2], bounds[3], bounds[4], bounds[5]];
      let s = null;
      if (KRYSHI.on) {
        gl.setStatic(key, pechKryshi(d, tileAt), { bounds });
        s = gl.statics.find((x) => x.key === key);
        s.alpha = 1;
      }
      const razmery = d.kryshi.map((k) => razmeryKryshi(k, tileAt, d.et));
      return { ...d, key, s, bounds, luch, razmery, alpha: 1, cel: 1, ruhnul: false };
    });
    statics = gl.statics;
    pervyy = true;
  }

  /*
   * Каждый кадр, до gl.render. fokus — тело в кадре (герой или сосуд
   * Шептуна), spec — кадр камеры, dt — секунды.
   */
  function sloy(w, fokus, spec, dt) {
    if (w !== world || (w.level && w.level.pepelishche) !== pep || izbaEst() !== izbaBylo || KRYSHI.on !== byloOn) postroit(w);
    stats.domov = doma.length;
    if (!doma.length || !KRYSHI.on) return;
    /* Печь кусками пересобирает список буферов — свои кладутся обратно. */
    if (gl.statics !== statics) {
      for (const d of doma) if (!gl.statics.includes(d.s)) gl.statics.push(d.s);
      statics = gl.statics;
    }
    const hx = fokus.x / T, hz = fokus.y / T;
    const tx = Math.floor(hx), ty = Math.floor(hz);
    const i = ty * w.w + tx;
    const hy = Math.max(0, fokus.z || 0) * 0.78;
    const dir = spec && spec.viewDir;
    stats.vnutri = -1; stats.prozrachnyh = 0;
    for (const d of doma) {
      if (!d.ruhnul) for (const [j, t] of d.steny) if ((t === TILE.LOG || t === TILE.WALL) && w.tiles[j] !== t) { d.ruhnul = true; break; }
      let cel = 1;
      const r = d.ramka;
      const nad = hy > 0.3 && hx >= r.x0 && hx <= r.x1 + 1 && hz >= r.y0 && hz <= r.y1 + 1;
      if (d.ruhnul || d.vnutri.has(i) || nad) cel = 0;
      else {
        for (const [px, py] of d.proyomy) {
          if (Math.hypot(px + 0.5 - hx, py + 0.5 - hz) <= KRYSHA.BLIZKO) { cel = 0; break; }
        }
      }
      if (cel && dir && (zakryvaet(d, [hx, hy + 0.1, hz], dir) || zakryvaet(d, [hx, hy + 1.05, hz], dir))) cel = KRYSHA.PRIZRAK;
      if (d.vnutri.has(i)) stats.vnutri = d.id;
      d.cel = cel;
      const shag = KRYSHA.SKOROST * dt;
      d.alpha = pervyy ? cel : (d.alpha < cel ? Math.min(cel, d.alpha + shag) : Math.max(cel, d.alpha - shag));
      d.s.alpha = d.alpha;
      if (d.alpha < 0.999) stats.prozrachnyh += 1;
    }
    pervyy = false;
    stats.vidno = doma.filter((d) => d.alpha > 0.004 && d.s.vis !== false).length;
  }

  return { sloy, stats, doma: () => doma, postroit: (w) => postroit(w) };
}

/*
 * МАСКА ИНТЕРЬЕРА — щуп замера (tools/kadr-krysh.mjs), кадра игры не
 * трогает, пока не включён. Пол комнат каждого дома — плоский квадрат без
 * света: пурпур у чужих домов, зелень у дома, где стоит герой. Что
 * закрыто крышей, стеной, мебелью — того в кадре нет; доля пурпура в кадре
 * = доля кадра, где виден интерьер чужих домов.
 */
export const MASKA = { chuzhoy: [1, 0, 1], svoy: [0, 1, 0] };
export function maskaInteriera(root, w, doma, fokus) {
  const i = Math.floor(fokus.y / T) * w.w + Math.floor(fokus.x / T);
  for (const d of doma) {
    const color = d.vnutri.has(i) ? MASKA.svoy : MASKA.chuzhoy;
    for (const j of d.vnutri) {
      const n = new Node('quad', { color, unlit: 1 });
      n.position = [(j % w.w) + 0.5, 0.03, Math.floor(j / w.w) + 0.5];
      root.add(n);
    }
  }
}
