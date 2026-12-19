/*
 * ХИМИЯ МИРА — шаг химии предметов на клетках за кадр (v1.1.0; из
 * technomagic src/mir/himiya.js — мир приходит интерфейсом, src/mir.js).
 *
 * Правила (pravila-ogon.js, pravila-sreda.js) видят только запись
 * предмета. Здесь — то, что из их ответов следует в мире: событие, искры,
 * облако, жар соседям, обрушение. Хранение записей — kletki.js.
 *
 * За кадр:
 *   горящее стоя тратит топливо, обугливается, греет соседей, рушится;
 *   мокрое горящее гаснет (влага — от воды, пара, лужи);
 *   негорящее остывает; заряд гаснет;
 *   пар: всё под плотным облаком мокнет, греется и гаснет.
 */

import { FLARE, burningIndex, GROUND } from './pole.js';
import { goryuchee } from './pravila-slabosti.js';
import { CHISLA } from './sostoyaniya.js';
import {
  zapis, sohranit, sosedi, centr, vKruge,
} from './kletki.js';
import { goret, ostyt } from './pravila-ogon.js';
import { parom, razryadit } from './pravila-sreda.js';
import { progret, razrushit } from './razrushenie.js';

/* Облако прячет, пока не поредело (у игры: life < 0.5 уже не прячет), и
   пар действует на предметы ровно там же, где прячет. */
const PAR_GUSTOY = 0.5;

function sobytie(mir, at, type, extra = {}) {
  mir.sobytie({ type, ...centr(mir, at), ...extra });
}

export function shagHimii(mir, dt) {
  const k = mir.khim;
  if (!k || dt <= 0) return;

  /* Пар — первым: облако, накрывшее горящее, гасит его в этом же кадре. */
  for (const cloud of mir.oblaka()) {
    if (cloud.kind !== 'steam' || cloud.life < PAR_GUSTOY) continue;
    for (const at of vKruge(mir, cloud.x, cloud.y, cloud.r * 0.8)) {
      const p = zapis(mir, at);
      if (!p.material) continue;
      const potushen = parom(p, dt);
      sohranit(mir, at, p);
      if (potushen) sobytie(mir, at, 'potushen', { stepen: Math.floor(p.obuglen + 1e-6), par: true });
    }
  }

  const zhar = [];
  for (let at = 0; at < k.gorit.length; at += 1) {
    if (!k.gorit[at] && !(k.teplo[at] > 0) && !(k.zaryad[at] > 0)) continue;
    const p = zapis(mir, at);
    if (!p.material) {
      /* Предмета больше нет (клетку подменили мимо химии): тепло и заряд
         пола ничего не значат — гасим, чтобы не висели вечно. */
      k.teplo[at] = 0; k.zaryad[at] = 0; k.gorit[at] = 0;
      continue;
    }
    razryadit(p, dt);
    if (!p.gorit) {
      ostyt(p, dt);
      sohranit(mir, at, p);
      continue;
    }
    const r = goret(p, dt);
    sohranit(mir, at, p);
    if (r.zhar > 0) zhar.push([at, r.zhar]);
    if (r.chto === 'potushen') sobytie(mir, at, 'potushen', { stepen: Math.floor(p.obuglen + 1e-6) });
    if (r.chto === 'stepen') sobytie(mir, at, 'obuglen', { stepen: Math.floor(p.obuglen + 1e-6) });
    if (r.chto === 'ruhnul') {
      /* Прогорело насквозь — оседает углями (posledstviya.js, ugli): не
         грохот удара, а треск — горевшее рушится тише, чем выбитое. */
      razrushit(mir, at, FLARE, 'ugli', 0);
    } else if (Math.random() < dt * 6) {
      const c = centr(mir, at);
      mir.iskry(c.x, c.y, -Math.PI / 2, 1.2, 2, '#ffb347', 90);
    }
  }

  /* Жар соседям — после обхода: загоревшийся в этом кадре сосед начнёт
     греть своих со следующего, а не цепью за один кадр. */
  for (const [at, skolko] of zhar) {
    for (const sosed of sosedi(mir, at)) progret(mir, sosed, skolko);
  }

  pozharGreet(mir, dt);
}

/*
 * ГОРЯЩИЙ ПОЛ ГРЕЕТ ТО, ЧТО В НЁМ И РЯДОМ (26.10, матрица взаимодействий).
 * До этого пожар на полу был стеной только для тел: стол, дверь, копна,
 * плетень стояли в огне и не занимались — мир отвечал «огонь не жжёт
 * дерево», если огонь лежал, а не летел. Теперь горящая клетка даёт
 * горючему предмету на себе и по четырём сторонам CHISLA.TEPLO_POZHARA в
 * секунду — тем же нагревом (progret), что пламя соседа: порог, мокрое,
 * масло решает материал. Выше CHISLA.TEPLO_POZHARA_DO не греет: стол,
 * плетень, дерево занимаются; бревенчатую стену (порог 3) не трогает —
 * её дом и задачки двора держатся на «трёх огнях или масле». Без пара
 * и шипения на каждый кадр (tiho): мокрое просто сохнет. Негорючее
 * (камень, железо) не трогается.
 * Поломка для проверки: POZHAR_GREET.on = false.
 */
export const POZHAR_GREET = { on: true };
function pozharGreet(mir, dt) {
  if (!POZHAR_GREET.on) return;
  const g = mir.pole.vid;
  const k = mir.khim;
  const q = CHISLA.TEPLO_POZHARA * dt;
  for (let i = 0; i < g.length; i += 1) {
    if (g[i] !== GROUND.FIRE || !burningIndex(mir, i)) continue;
    for (const n of [i, ...sosedi(mir, i)]) {
      const pr = mir.predmet(mir.vidKletki(n));
      if (!pr || !goryuchee(pr.material) || k.gorit[n]) continue;
      /* Что пожар рядом поджечь не может (порог выше), он и не греет. */
      if (pr.material.vozgoranie > CHISLA.TEPLO_POZHARA_DO && !(k.maslo && k.maslo[n] > 0)) continue;
      const do_ = CHISLA.TEPLO_POZHARA_DO - k.teplo[n];
      if (!(do_ > 0) && !(k.vlaga[n] > 0)) continue;
      progret(mir, n, Math.max(Math.min(q, do_), k.vlaga[n] > 0 ? q : 0), FLARE, { tiho: true });
    }
  }
}
