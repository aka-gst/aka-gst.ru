/*
 * МЫСЛИ — КАРТА В SVG (этап 10, 27.10). Модель — src/mysli/karta.js; здесь
 * только разметка строкой (без DOM: проверяется в node, tests/mysli.mjs).
 *
 * Слои снизу вверх: области нитей (цвет), нити к подвалу, связи улик,
 * пустые кружки «ещё не знаю», вопросы нитей и подвал, пузыри улик.
 *
 *   пузырь          <g class="mysl" data-ulika data-nit data-status>, круг в цвет
 *                   нити, знак кодом (src/mysli/znachki.js)
 *   не сбудется     тусклый, красное кольцо, косая черта, подпись «не сбудется»
 *   прошлое         кружок-знак с номером прохождения справа сверху (data-proshloe)
 *   пунктир         <line class="svyaz-punktir"> в <circle class="pusto">
 */

import { R, HOLST } from './raskladka.js';
import { znachok } from './znachki.js';
import { PODPISI } from './stroki.js';

const RIM = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX'];
const rim = (n) => RIM[n] || String(n);
const f = (v) => Math.round(v * 10) / 10;

function puzyr(u, cvet) {
  const ne = u.status === 'ne-sbudetsya';
  return `<g class="mysl" data-ulika="${u.id}" data-nit="${u.nit}" data-status="${u.status}"${u.proshloe ? ` data-proshloe="${u.prohod}"` : ''} transform="translate(${u.x} ${u.y})">`
    + `<circle class="mysl-krug" r="${R.ulika}" stroke="${ne ? '#8a8197' : cvet}"/>`
    + `<g class="mysl-znak" transform="scale(1.55)">${znachok(u.znak)}</g>`
    + (ne ? `<circle class="mysl-ne" r="${R.ulika + 4}"/><path class="mysl-ne" d="M-21 21L21-21"/>`
      + `<text class="mysl-ne-podpis" y="${R.ulika + 20}">${PODPISI.neSbudetsya}</text>` : '')
    + (u.proshloe ? `<g class="mysl-proshloe" transform="translate(${f(R.ulika * 0.75)} ${f(-R.ulika * 0.75)})"><circle r="11"/><text y="4">${rim(u.prohod)}</text></g>` : '')
    + '</g>';
}

/* Вся карта: строка <svg>. viewBox — весь холст; окно двигает его само. */
export function svgKarty(karta) {
  const out = [];
  const niti = Object.entries(karta.niti);
  for (const [nit, n] of niti) out.push(`<circle class="mysli-oblast" data-oblast="${nit}" cx="${n.x}" cy="${n.y}" r="250" fill="${n.cvet}"/>`);
  for (const [nit, n] of niti) out.push(`<line class="mysli-nit" data-nit="${nit}" x1="${n.x}" y1="${n.y}" x2="${karta.podval.x}" y2="${karta.podval.y}" stroke="${n.cvet}"/>`);
  for (const l of karta.linii) out.push(`<line class="svyaz-${l.vid}" x1="${l.x1}" y1="${l.y1}" x2="${l.x2}" y2="${l.y2}"/>`);
  /* Пустые кружки знают своё место, но не имя: id в разметку не идёт. */
  for (const p of karta.pustye) out.push(`<circle class="pusto" cx="${p.x}" cy="${p.y}" r="${R.ulika}"/>`);
  for (const [nit, n] of niti) {
    out.push(`<g class="mysli-vopros" data-vopros="${nit}" transform="translate(${n.x} ${n.y})">`
      + `<circle r="${R.nit}" stroke="${n.cvet}"/><g class="mysl-znak" transform="scale(2)" stroke="${n.cvet}">${znachok(n.znak)}</g>`
      + `<text y="${R.nit + 20}" fill="${n.cvet}">${n.vopros[0]}</text><text y="${R.nit + 38}" fill="${n.cvet}">${n.vopros[1]}</text></g>`);
  }
  const pv = karta.podval;
  out.push(`<g class="mysli-podval" transform="translate(${pv.x} ${pv.y})"><circle r="${R.podval}"/>`
    + `<g class="mysl-znak" transform="scale(1.8)">${znachok(pv.znak)}</g><text y="${R.podval + 20}">${pv.podpis}</text></g>`);
  for (const u of karta.uzly) out.push(puzyr(u, (karta.niti[u.nit] || {}).cvet || '#e8fbf6'));
  return `<svg class="mysli-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${HOLST.w} ${HOLST.h}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Карта мыслей">${out.join('')}</svg>`;
}

