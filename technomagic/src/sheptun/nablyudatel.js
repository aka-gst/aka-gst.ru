/*
 * ШЕПТУН: НАБЛЮДАТЕЛЬ ПОРУЧЕНИЯ (этап 7, 27.10). Житель, давший поручение
 * «сделай чужими руками», хочет видеть дело сам: пока поручение взято, он
 * стоит в своей точке лицом туда, где оно будет (level.sheptun.nablyudateli,
 * src/derevnya2/sheptun.js). Поручение закрыто (сделано, провалено) — идёт
 * домой (поручение «назад», src/zhiteli/hodba.js) и там уже пересказывает.
 *
 * Он и есть свидетель вины (src/sheptun/vina.js): видит тело, которое
 * открыло ворота, — и не видит героя, если тот встал вне его взгляда.
 */

import { TILE_SIZE } from '../level.js';
import { residentOf, walkCivilian } from '../zhiteli.js';
import { questState, STATE } from '../zadaniya.js';
import { speak } from '../vospriyatie/tolchok.js';
import { slovoSh } from './slova.js';

const T = TILE_SIZE;
const NA_MESTE = 0.3 * T;

/* Наблюдатель стоит на месте и смотрит (для ботов и проверок). */
export function nablyudatelNaMeste(world, kto) {
  const civ = residentOf(world, kto);
  return Boolean(civ && civ.errand && civ.errand.what === 'smotret' && civ.errand.phase === 'smotrit');
}

export function shagNablyudateley(world, dt) {
  const spisok = world.level && world.level.sheptun && world.level.sheptun.nablyudateli;
  if (!spisok || !world.zhiteli) return;
  for (const n of spisok) {
    const civ = residentOf(world, n.kto);
    if (!civ || !civ.alive || civ.downed > 0 || civ.zahvachen) continue;
    const vzyato = questState(world.zhiteli.log, n.zadanie) === STATE.taken;
    const e = civ.errand;
    if (vzyato) {
      if (e && e.what !== 'smotret') continue;
      if (!e) {
        civ.errand = { what: 'smotret', to: n.tochka, back: civ.resident.home, phase: 'tuda' };
        speak(world, civ, slovoSh('rech.nablyudatel'), 'resident', 'nablyudatel');
        world.events.push({ type: 'nablyudatel', chto: 'poshyol', kto: n.kto, x: civ.x, y: civ.y });
      }
      if (civ.errand.phase === 'back') civ.errand.phase = 'tuda';
      /* Дошёл — стоит и смотрит; сдвинули меньше чем на треть клетки — не
         поправляется (иначе смотрел бы туда, куда шагнул). */
      const d = Math.hypot(civ.x - (n.tochka[0] + 0.5) * T, civ.y - (n.tochka[1] + 0.5) * T);
      if (d > (civ.errand.phase === 'smotrit' ? NA_MESTE * 2 : NA_MESTE)) {
        walkCivilian(world, civ, n.tochka, dt);
        continue;
      }
      civ.vx = 0;
      civ.vy = 0;
      civ.angle = (n.vzglyad * Math.PI) / 4;
      if (civ.errand.phase !== 'smotrit') {
        civ.errand.phase = 'smotrit';
        world.events.push({ type: 'nablyudatel', chto: 'na-meste', kto: n.kto, x: civ.x, y: civ.y });
      }
    } else if (e && e.what === 'smotret' && e.phase !== 'back') {
      e.phase = 'back';
    }
  }
}
