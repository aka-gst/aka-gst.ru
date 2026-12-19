/*
 * ТЕХНОМАГИЯ — начало деревни v2 на экране (27.10): шкала, перезарядка у
 * иконок, строки обучения. Мир — src/derevnya2/nachalo.js.
 *
 *   ВКЛЮЧЕНИЕ  startLevel (etazh.js) зовёт nachaloVStarte(): первое
 *              прохождение v2 начинается без посоха и с одним огнём.
 *              `?nachalo=0` — без начала, как было до 27.10 (проверки
 *              чужих частей и ручная проверка деревни).
 *   ШКАЛА      одна полоса в шапке цели: уровень, деления, стихии k/5.
 *              Окна статов нет (слово Сергея).
 *   ИКОНКИ     перезарядка по договору — затемнение открытых стихий
 *              снизу вверх; полоса заряда посоха (#zaryad) в это время
 *              спрятана: на экране одна шкала.
 *
 * Стили вписываются сами (один <style>), как у рассказчика: модуль не
 * правит style.css и не мешает соседям.
 */

import { celHabaDlya } from './hab.js';
import { ELEMENT_ORDER } from '../vendor/khimiya@1.4.1/magic.js';
import { nachatNachalo, shkala, dolyaDogovora, SLOVA_NACHALA, blizhaysheeDelo } from '../derevnya2/nachalo.js';
import { pulse } from '../pulse.js';
import { ui, audio } from './osnova.js';
import { S } from './sostoyanie.js';
import { setToast, byTouch, showFound } from './ekran.js';
import { strokaSvobodna } from './kanaly.js';

const CSS = `
.nachalo-shkala{display:grid;grid-template-columns:auto 1fr auto;align-items:center;gap:8px;margin-top:2px}
.nachalo-shkala[hidden]{display:none}
.nachalo-shkala b{color:#ffe14d;font-size:11px}
.nachalo-shkala em{font-style:normal;color:#d9ffff}
.nachalo-polosa{position:relative;height:8px;border:1px solid #ffe14d88;background:#0b1416}
.nachalo-polosa i{position:absolute;left:0;top:0;bottom:0;width:var(--d,0%);background:linear-gradient(90deg,#c9a227,#ffe14d);transition:width .35s}
.nachalo-polosa s{position:absolute;top:0;bottom:0;width:1px;background:#061013}
.nachalo-shkala[data-vspyshka="1"] .nachalo-polosa{box-shadow:0 0 10px #ffe14d}
.daemon-key{position:relative}
.daemon-key[data-kd]::after{content:'';position:absolute;left:0;right:0;top:0;height:var(--kd,0%);background:#000b;pointer-events:none}
@media (max-width:700px){.nachalo-shkala{gap:6px}.nachalo-shkala b{font-size:10px}.nachalo-polosa{height:7px}}
`;

let dom = null;
function sobratDom() {
  if (dom || typeof document === 'undefined' || !ui.operationHud) return dom;
  const stil = document.createElement('style');
  stil.textContent = CSS;
  document.head.appendChild(stil);
  const box = document.createElement('div');
  box.className = 'nachalo-shkala';
  box.id = 'nachaloShkala';
  box.hidden = true;
  const ur = document.createElement('b');
  const polosa = document.createElement('span');
  polosa.className = 'nachalo-polosa';
  const fill = document.createElement('i');
  polosa.appendChild(fill);
  const st = document.createElement('em');
  box.append(ur, polosa, st);
  ui.operationHud.appendChild(box);
  dom = { box, ur, polosa, fill, st, metki: -1, key: '' };
  return dom;
}

/* Нужно ли начало этому запуску: первое прохождение v2, без `nachalo=0`. */
export function nachaloNuzhno(level) {
  if (!level || !level.derevnya2 || (level.prohod || 1) !== 1) return false;
  try {
    const q = `${globalThis.location ? globalThis.location.search + globalThis.location.hash : ''}`;
    if (/[?&#]nachalo=0\b/.test(q)) return false;
  } catch { /* без адреса — начало есть */ }
  return true;
}

export function nachaloVStarte() {
  if (!S.world || !nachaloNuzhno(S.level)) return;
  nachatNachalo(S.world);
  setToast(byTouch() ? SLOVA_NACHALA.idi.palec : SLOVA_NACHALA.idi.pc, 4, 'podskazka', { aktualno: () => faza('idi') });
}

/* Цель в шапке, пока идёт начало; null — шапка как была (банка). */
export function nachaloCel(world) {
  const n = world && world.nachalo;
  if (!n || n.faza === 'glavnoe' || n.faza === 'konec') return null;
  if (n.faza === 'idi' || n.faza === 'k-fedoru') return SLOVA_NACHALA.cel.posoh;
  if (world.hab && n.faza !== 'idi' && n.faza !== 'k-fedoru') { const c = celHabaDlya(world); if (c) return c; }
  const delo = blizhaysheeDelo(world);
  return delo ? SLOVA_NACHALA.cel.delo(delo.imya, delo.d) : SLOVA_NACHALA.cel.stihii(n.otkryto.length);
}

/* Правда ли ещё подсказка фазы (src/glavnoe/kanaly.js, aktualno): «ИДИ» —
   пока идёт, «ПОДОЖГИ КУСТ» — пока не выпустил ни разу. Иначе строка,
   ждавшая рассказчика, договаривала о сделанном (кадр 27.10: «подожги
   куст» под «ПЕРВАЯ ИСКРА»). */
const faza = (...f) => Boolean(S.world && S.world.nachalo && f.includes(S.world.nachalo.faza));
const vypustili = new WeakSet();
const ogonNuzhen = () => faza('ogon') && !S.world.nachalo.pervoeDelo && !vypustili.has(S.world);

/* Событие мира → тост. true — событие разобрано здесь. */
export function nachaloSobytie(event) {
  const w = S.world;
  if (!w || !w.nachalo) return false;
  if (event.type === 'daemon') vypustili.add(w);
  switch (event.type) {
    case 'nachalo':
      if (event.what === 'shag') setToast(SLOVA_NACHALA.kFedoru, 4, 'podskazka', { aktualno: () => faza('idi', 'k-fedoru') });
      else if (event.what === 'posoh') {
        /* Сценой, кто отдал и откуда посох (прогон новичков 15.12, 3/3: «посох
           сам оказался в руках»): плашка от Фёдора его же репликой. */
        showFound('ЛОДОЧНИК ФЁДОР', 'ПОСОХ В РУКАХ', `«${SLOVA_NACHALA.fedor[0]}»`.toUpperCase(), '#ffe14d', { big: true, seconds: 3.2, vazhnaya: true });
        audio.sfx('pickup');
        setTimeout(() => setToast(byTouch() ? SLOVA_NACHALA.ogon.palec : SLOVA_NACHALA.ogon.pc, 5, 'podskazka', { aktualno: ogonNuzhen }), 3300);
        pulse('nachalo-posoh', { sek: Math.round(w.nachalo.vremya) });
      } else if (event.what === 'pervoe-delo') {
        /* Хаб: стихии — из банок, не из уровней (приёмка 07.12: строка про уровни
           звала качаться ради стихии, которую уровень не даст). */
        setToast(S.world && S.world.hab ? SLOVA_NACHALA.shkalaHab : SLOVA_NACHALA.shkala, 5, 'podskazka');
      }
      else if (event.what === 'glavnoe') {
        showFound('ГЛАВНЫЙ КВЕСТ', 'ВЫНЕСИ БАНКУ', 'ИЗ ХРАНИЛИЩА ПОД БАШНЕЙ ПОДСТАНЦИИ', '#7ffcff', { big: true, seconds: 2.6, vazhnaya: true });
        setTimeout(() => setToast(SLOVA_NACHALA.glavnoe, 4.5, 'podskazka'), 2700);
        pulse('nachalo-glavnoe', { sek: Math.round(w.nachalo.vremya), uroven: w.nachalo.uroven });
      }
      return true;
    case 'uroven':
      if (dom) { dom.box.dataset.vspyshka = '1'; setTimeout(() => { if (dom) dom.box.dataset.vspyshka = '0'; }, 900); }
      /* Стихию объявляет знамя unlock (sobytiya.js); здесь — уровень и договор. */
      setTimeout(() => setToast(event.stihiya ? SLOVA_NACHALA.stihiya(event.stihiya) : SLOVA_NACHALA.uroven(event.uroven, event.perezaryad), 3.2), event.stihiya ? 1900 : 0);
      pulse('nachalo-uroven', { uroven: event.uroven, stihiya: event.stihiya || '', sek: Math.round(w.nachalo.vremya) });
      return true;
    case 'dogovor':
      setToast(SLOVA_NACHALA.dogovor(event.zhdat, event.perezaryad), 1.6, 'otvet');
      return true;
    case 'bez-posoha':
      if (w.nachalo.faza === 'idi' || w.nachalo.faza === 'k-fedoru') {
        setToast('ПОСОХА ЕЩЁ НЕТ — ОН У ЛОДОЧНИКА ФЁДОРА НА ПРИЧАЛЕ', 2, 'otvet', { aktualno: () => faza('idi', 'k-fedoru') });
        return true;
      }
      return false;
    default:
      return false;
  }
}

/*
 * Подсказка фазы — пока нужна и пока экран свободен: на старте тост
 * «ИДИ» перебивают находка кольца и «СОХРАНЕНО» (кадр 27.10), и без
 * повтора человек его не видит. Повтор — только когда тоста нет, не чаще
 * раза в POVTOR секунд.
 */
const POVTOR = 2.5;
let poslednyayaPodskazka = -Infinity;
function podskazkaFazy(n) {
  if (n.faza === 'idi') return byTouch() ? SLOVA_NACHALA.idi.palec : SLOVA_NACHALA.idi.pc;
  if (n.faza === 'k-fedoru') return SLOVA_NACHALA.kFedoru;
  if (n.faza === 'ogon' && !n.pervoeDelo && n.vremya > 0) return byTouch() ? SLOVA_NACHALA.ogon.palec : SLOVA_NACHALA.ogon.pc;
  return null;
}

/* Кадр HUD: шкала, перезарядка у иконок, строка прохождения. */
export function syncNachalo() {
  const w = S.world;
  const sh = w ? shkala(w) : null;
  if (w && w.nachalo && ui.toast && strokaSvobodna() && S.scene === 'play') {
    const text = podskazkaFazy(w.nachalo);
    const t = w.nachalo.vremya;
    if (text && t - poslednyayaPodskazka > POVTOR) {
      poslednyayaPodskazka = t;
      const f = w.nachalo.faza;
      setToast(text, 3.2, 'podskazka', { aktualno: f === 'ogon' ? ogonNuzhen : () => faza(f) });
    }
    if (t < poslednyayaPodskazka) poslednyayaPodskazka = -Infinity;
  }
  const d = sobratDom();
  if (d) {
    const vidno = Boolean(sh && sh.vidna);
    if (d.box.hidden === vidno) d.box.hidden = !vidno;
    /* Строка «ПРОХОЖДЕНИЕ 1 · РУКИ 1» уступает место шкале — шапка не растёт
       и не наезжает на задания слева (кадр 1280×720). Если в строке есть
       что-то сверх (в руках, камни, сумка) — она остаётся. */
    /* С 27.10 — и до посоха: «ПРОХОЖДЕНИЕ 1 · РУКИ 1» новичку ничего не
       говорит, а в левом верхнем блоке это третья строка. */
    const opt = ui.operationOptional;
    const idyot = Boolean(w && w.nachalo && w.nachalo.faza !== 'konec');
    if (opt) {
      const skryt = (vidno || idyot) && /^ПРОХОЖДЕНИЕ \d+ · РУКИ \d+$/.test(opt.textContent || '');
      if (opt.hidden !== skryt && (skryt || d.optSkryt)) { opt.hidden = skryt; d.optSkryt = skryt; }
    }
    /* Цель «ДЕЛАЙ ДЕЛА: ШКАЛА ДАСТ СТИХИИ» при видимой шкале — та же шкала
       словами: блок слева сверху — одна строка шкалы и задание (27.10).
       Объясняет шкалу строка в момент первого дела (SLOVA_NACHALA.shkala). */
    const cel = ui.operationGoal;
    if (cel) {
      const skrytCel = vidno && cel.textContent === SLOVA_NACHALA.cel.stihii();
      if (cel.hidden !== skrytCel) cel.hidden = skrytCel;
    }
    if (vidno) {
      if (d.metki !== sh.deleniy) {
        d.metki = sh.deleniy;
        d.polosa.querySelectorAll('s').forEach((s) => s.remove());
        for (let k = 1; k < sh.deleniy; k += 1) {
          const s = document.createElement('s');
          s.style.left = `${(k / sh.deleniy) * 100}%`;
          d.polosa.appendChild(s);
        }
      }
      const key = `${sh.uroven}|${Math.round(sh.dolya * 100)}|${sh.stihiy}`;
      if (key !== d.key) {
        d.key = key;
        d.ur.textContent = `УР ${sh.uroven}`;
        d.fill.style.setProperty('--d', `${(sh.dolya * 100).toFixed(1)}%`);
        d.st.textContent = `СТИХИИ ${sh.stihiy}/5`;
        d.box.title = `УРОВЕНЬ ${sh.uroven}: ДЕЛА С ПОСЛЕДСТВИЕМ И ЗАДАНИЯ РАСТЯТ ШКАЛУ`;
      }
    }
  }
  /* Перезарядка договора у открытых стихий. */
  const dolya = w ? dolyaDogovora(w) : null;
  const zakryto = dolya === null ? null : `${Math.round((1 - dolya) * 100)}%`;
  for (const id of ELEMENT_ORDER) {
    const b = typeof document !== 'undefined' ? document.getElementById(`btn-${id}`) : null;
    if (!b) continue;
    const nado = zakryto !== null && dolya < 1 && b.dataset.locked !== '1';
    if (nado) {
      if (b.dataset.kd !== zakryto) { b.dataset.kd = zakryto; b.style.setProperty('--kd', zakryto); }
    } else if (b.dataset.kd !== undefined) {
      delete b.dataset.kd;
      b.style.removeProperty('--kd');
    }
  }
}
