/*
 * РАССКАЗЧИК — что видно на экране.
 *
 *   строка рассказчика  внизу по центру, крупно, курсивом (ответ героя
 *                       рисует мир над головой, world.marks — не здесь);
 *   финал               чёрный слой поверх итога этажа: реплики «из банки»,
 *                       затем титры и кнопки. «ДАЛЬШЕ» убирает слой — под
 *                       ним итог деревни, его делает не этот модуль.
 *
 * Стили вписываются сами (один <style>, без правки style.css): модуль
 * подключается и проверяется отдельно.
 *
 * ТОЧКА ПОДКЛЮЧЕНИЯ «ВТОРОЕ ПРОХОЖДЕНИЕ»: TOCHKA.vtoroe = () => {…}
 * (или window.technomagic.rasskazchik.podklyuchitVtoroe(fn)). Пока пусто —
 * кнопки в титрах нет; вписали — появляется и зовёт вашу функцию.
 */

import { TITRY } from './stroki.js';
import { propustitFinal, zakrytFinal } from './yadro.js';

export const TOCHKA = { vtoroe: null };
export function podklyuchitVtoroe(fn) { TOCHKA.vtoroe = typeof fn === 'function' ? fn : null; }

const CSS = `
.rasskazchik{position:fixed;left:50%;bottom:max(9vh,64px);transform:translateX(-50%);z-index:11;
  width:min(86vw,720px);text-align:center;pointer-events:none;
  font:italic 600 clamp(16px,2.5vw,24px)/1.35 Georgia,'Times New Roman',serif;color:#f4ecd8;
  text-shadow:0 1px 3px #000,0 0 14px #000;transition:opacity .35s}
.rasskazchik[hidden]{display:none}
/* Телефон: внизу полка стихий и кнопки — строка налезала на них (замечено
   13.10 на 375×812). Там она встаёт под шапку цели. */
@media (pointer:coarse){.rasskazchik{bottom:auto;top:calc(env(safe-area-inset-top) + 62px);
  width:min(92vw,720px);font-size:15px}}
.rasskazchik-final{position:fixed;inset:0;z-index:25;display:grid;place-items:center;align-content:center;gap:22px;
  padding:24px;background:#04030aeb;color:#f4ecd8;text-align:center}
.rasskazchik-final[hidden]{display:none}
.rasskazchik-final p{margin:0;max-width:min(88vw,760px);font:italic 600 clamp(18px,3vw,30px)/1.4 Georgia,'Times New Roman',serif}
.rasskazchik-final .rk-titry{font-style:normal;font-weight:800;letter-spacing:.04em}
.rasskazchik-final .rk-ryad{display:flex;gap:12px;flex-wrap:wrap;justify-content:center}
.rasskazchik-final button{min-width:44px;min-height:44px;padding:10px 18px;border:1px solid #bc70ff88;
  background:#0b0713;color:#f4ecd8;font:800 12px ui-monospace,Menlo,monospace;letter-spacing:.14em;cursor:pointer}
`;

export function sozdatVid(doc = document) {
  const stil = doc.createElement('style');
  stil.textContent = CSS;
  doc.head.appendChild(stil);

  const nizu = doc.createElement('div');
  nizu.className = 'rasskazchik';
  nizu.hidden = true;
  nizu.setAttribute('aria-live', 'polite');
  doc.body.appendChild(nizu);

  const sloy = doc.createElement('div');
  sloy.className = 'rasskazchik-final';
  sloy.hidden = true;
  doc.body.appendChild(sloy);

  let teksty = '';
  let faza = '';

  function knopka(podpis, pri) {
    const b = doc.createElement('button');
    b.type = 'button';
    b.textContent = podpis;
    b.addEventListener('click', pri);
    return b;
  }

  /* Слой финала собирается заново только при смене фазы. */
  function slojFinala(r) {
    const f = r.final;
    const nuzhnaya = f.faza === 'repliki' ? `r:${r.line ? r.line.id : ''}` : `t:${TOCHKA.vtoroe ? 1 : 0}`;
    if (nuzhnaya === faza) return;
    faza = nuzhnaya;
    sloy.replaceChildren();
    if (f.faza === 'repliki') {
      const p = doc.createElement('p');
      p.textContent = r.line ? r.line.text : '';
      const ryad = doc.createElement('div');
      ryad.className = 'rk-ryad';
      ryad.append(knopka(TITRY.knopkaPropustit, () => propustitFinal(r)));
      sloy.append(p, ryad);
    } else {
      const p = doc.createElement('p');
      p.className = 'rk-titry';
      p.textContent = TITRY.tekst;
      const ryad = doc.createElement('div');
      ryad.className = 'rk-ryad';
      if (TOCHKA.vtoroe) ryad.append(knopka(nadpisVtoroe(r), () => { zakrytFinal(r); TOCHKA.vtoroe(); }));
      ryad.append(knopka(TITRY.knopkaDalshe, () => zakrytFinal(r)));
      sloy.append(p, ryad);
    }
  }

  return {
    nizu,
    sloy,
    /* Показать состояние ядра. Зовётся каждый кадр: меняет DOM, только если что-то изменилось. */
    render(r) {
      const f = r.final;
      const stroka = f ? '' : (r.line ? r.line.text : '');
      if (stroka !== teksty) {
        teksty = stroka;
        nizu.textContent = stroka;
        nizu.hidden = !stroka;
      }
      const vidnoFinal = Boolean(f) && !f.zakryt;
      if (vidnoFinal) slojFinala(r);
      else faza = '';
      sloy.hidden = !vidnoFinal;
    },
  };
}

/* «ВТОРОЕ / ТРЕТЬЕ / N-Е ПРОХОЖДЕНИЕ» — по номеру следующего прохождения. */
const PORYADOK = ['', 'ПЕРВОЕ', 'ВТОРОЕ', 'ТРЕТЬЕ', 'ЧЕТВЁРТОЕ', 'ПЯТОЕ', 'ШЕСТОЕ', 'СЕДЬМОЕ', 'ВОСЬМОЕ', 'ДЕВЯТОЕ', 'ДЕСЯТОЕ'];
function nadpisVtoroe(r) {
  const tek = (r && r.world && r.world.level && r.world.level.prohod) || (typeof window !== 'undefined' && window.technomagic && window.technomagic.level && window.technomagic.level.prohod) || 1;
  const n = tek + 1;
  /* После 3-го деревни v2 — финал: под титрами ведомость сбыта (src/glavnoe/final.js). */
  const lv = r && r.world && r.world.level;
  if (n > 3 && lv && lv.derevnya2) return 'ВЕДОМОСТЬ СБЫТА';
  return n === 2 ? TITRY.knopkaVtoroe : `${PORYADOK[n] || `${n}-Е`} ПРОХОЖДЕНИЕ`;
}
