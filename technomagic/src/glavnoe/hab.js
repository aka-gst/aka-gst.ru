/*
 * ХАБ — оболочка (07.12): хранилище прогресса, переход по двери деревни в место
 * и обратно, строка у двери. Мир — src/hab/hab.js, замысел — docs/ZAMYSEL-HAB.md.
 * Включается словом ?hab в адресе (вход — derevnya.html?srazu&hab, плитка хаба).
 * Хранилище молча глохнет (приватное окно): прогресс тогда живёт до перезагрузки.
 */
import { S } from './sostoyanie.js';
import { setToast, syncElementButtons, showFound, byTouch } from './ekran.js';
import { unlockBanner } from '../znamya.js';
import { pickEntry } from '../entry.js';
import { ELEMENTS } from '../vendor/khimiya@1.4.1/magic.js';
import { pulse } from '../pulse.js';
import { sposobDvora, SPOSOBY } from '../dvor-sled.js';
import { sposobSvechi, dostupnyeSvechi } from '../svecha-sled.js';
import { najdenoSposobov, nadpisDveri } from '../komnata/kollekciya.js';
import {
  MESTA, vHabe, izMesta, vDerevnyu, novyyProgress, razobrat, projdeno,
  postavitZamki, primenit, dverPodNogami, blizhnyayaDver, celHaba, vestiKDveri,
} from '../hab/hab.js';
import { zapomnitMir, vernutMir } from '../hab/mir-pamyat.js';

const KLYUCH = 'tm-hab-v1';
const adres = () => (typeof location !== 'undefined' ? location.search : '');
export const HAB_ON = vHabe(adres());
let pamyat = null;
let ushli = false;
let skazano = null;

export function chitat() {
  if (pamyat) return pamyat;
  try { pamyat = razobrat(localStorage.getItem(KLYUCH) || ''); } catch { pamyat = novyyProgress(); }
  return pamyat;
}
function zapisat(pr) {
  pamyat = pr;
  try { localStorage.setItem(KLYUCH, JSON.stringify(pr)); } catch { /* приватное окно */ }
}

/* Какое это место (по слову адреса): 'komnata', 'dvor' или null (деревня). */
export function etoMesto() {
  const e = pickEntry(adres(), typeof location !== 'undefined' ? location.hash : '');
  return e && MESTA[e] ? e : null;
}

/* Старт этажа (etazh.js, startLevel): стихии из прогресса, замки, место у двери. */
export function habStart() {
  if (!HAB_ON || !S.world) return;
  const pr = chitat();
  if (typeof document !== 'undefined') document.body.classList.add('hab');
  if (S.level && S.level.derevnya2) {
    /* Экран хаба проще кампании (style.css, «ХАБ»): одна строка цели. */
    if (typeof document !== 'undefined') document.body.classList.add('hab-derevnya');
    const iz = izMesta(adres());
    const store = typeof localStorage !== 'undefined' ? localStorage : null;
    /* Вернулся из места — деревня какой была (src/hab/mir-pamyat.js); замки и
       пролог тогда уже в снимке, класть их заново — значит вернуть сгоревшее. */
    const vernulsya = vernutMir(store, S.world, iz);
    if (!vernulsya) postavitZamki(S.world, pr);
    const rukiDo = pr.ruki;
    const n0 = S.world.events.length;
    primenit(S.world, pr, iz, vernulsya);
    if (pr.ruki !== rukiDo) {
      zapisat(pr);
      /* Плашка «ДВЕ РУКИ» (10.12): событие, положенное до первого шага, шаг
         стирает (shag.js, events.length = 0) — плашки не было видно. Показ
         сами, когда сцена уже идёт. */
      const ev = S.world.events.slice(n0).find((e) => e.type === 'unlock' && e.kind === 'stack');
      const b = ev && unlockBanner(ev, ELEMENTS, byTouch());
      if (b) setTimeout(() => showFound(b.kicker, b.name, b.note, b.colour, { big: true, seconds: Math.max(3.2, b.seconds || 0), vazhnaya: true }), 900);
    }
  } else {
    primenit(S.world, pr);
    const m = MESTA[etoMesto()];
    if (m && m.vyhod) { S.world.exitOpen = false; S.world.vyhodPo = m.vyhod; }
  }
  syncElementButtons();
}

/* Строка цели хаба для шапки (src/glavnoe/nachalo.js, nachaloCel). */
export function celHabaDlya(world) {
  if (!HAB_ON) return null;
  const cel = celHaba(world, chitat());
  /* Жар (src/hab/molva.js): настороженная стража — словом и отсчётом, как
     тревога в «Башне»; иначе «почему меня заметили» — загадка. Впереди:
     на 390 хвост шапки срезается многоточием. */
  const a = world.zhar && world.trevoga;
  return cel && a && a.state !== 'calm' ? `НАСТОРОЖЕ ${Math.max(1, Math.ceil(a.t))} С · ${cel}` : cel;
}

/*
 * Подсказка в момент нужды — словами в нижней строке (19.12, альфа Д13): свет и стрелка
 * без названия вещи не говорят, что искать, а тост «ВСЕ ПЯТЬ СТИХИЙ…» закрывал слова.
 * Шаги hab-sposob (ворота двора) и hab-bashnya (двор/башня) встают поверх события; пока
 * подсказка жива — повтор через PODSKAZKA_POVTOR с, если строку заняли.
 */
const MOMENT = new Set(['hab-sposob', 'hab-bashnya']);
export const PODSKAZKA_POVTOR = 12;
let momentId = null;
let momentT = -99;
export function podskazkaMomenta(w) {
  const h = w && w.hint;
  if (!h || !h.text || !MOMENT.has(h.step)) { momentId = null; return; }
  if (h.id === momentId && w.time - momentT < PODSKAZKA_POVTOR) return;
  momentId = h.id;
  momentT = w.time;
  const id = h.id;
  setToast(h.text, 6, 'podskazka', { srochno: true, aktualno: () => Boolean(w.hint && w.hint.id === id) });
}

/* Кадр деревни: посох запомнить, у двери — имя места, в круге — перейти. */
export function habKadr() {
  if (HAB_ON && S.world && S.scene === 'play') habRuki(S.world);
  if (!HAB_ON || !S.world || !S.level || !S.level.derevnya2 || S.scene !== 'play' || ushli) return;
  const w = S.world;
  const pr = chitat();
  vestiKDveri(w, pr);
  podskazkaMomenta(w);
  if (!pr.posoh && w.player && !w.player.bezPosoha) { pr.posoh = true; zapisat(pr); }
  /* Тариф столба (src/hab/prolog.js) — в прогресс: место дало, партия помнит. */
  const novye = (w.elements || []).filter((el) => !pr.stihii.includes(el));
  if (novye.length) {
    pr.stihii.push(...novye);
    pr.ruki = Math.max(pr.ruki || 1, Math.min(2, w.stackLimit || 1));
    zapisat(pr);
    syncElementButtons();
    pulse('hab-stolb', { stihiy: pr.stihii.length });
  }
  const blizko = blizhnyayaDver(w);
  const klyuch = blizko ? `${blizko.id}:${blizko.zaperto}` : null;
  if (blizko && klyuch !== skazano) {
    const m = MESTA[blizko.id];
    /* Имя и состояние места — не «что случится» (решение Сергея 27.10). */
    /* Пройденное место со способами — сколько найдено (src/komnata/kollekciya.js). */
    const sSposobami = pr.sdelano.includes(blizko.id) && ['komnata', 'dvor', 'svecha'].includes(blizko.id);
    const vse = blizko.id === 'svecha' ? dostupnyeSvechi(pr.stihii) : Object.keys(SPOSOBY);
    const nadpis = sSposobami
      ? nadpisDveri(m.imya, najdenoSposobov(typeof localStorage !== 'undefined' ? localStorage : null, blizko.id, vse), vse.length)
      : `${m.imya} · ШАГНИ В КРУГ`;
    setToast(blizko.zaperto ? `${m.imya} · ${(m.zamok && m.zamok.zavaleno) || m.poStolbam || 'ЗАВАЛЕНО'}` : nadpis, 2.4, 'podskazka');
  }
  skazano = klyuch;
  const id = dverPodNogami(w);
  if (id) {
    ushli = true;
    pulse('hab-vhod', { mesto: id, stihiy: pr.stihii.length });
    zapomnitMir(typeof localStorage !== 'undefined' ? localStorage : null, w, id);
    location.href = MESTA[id].url;
  }
}

/* Место пройдено (квитанция «Комнаты», зачистка Двора): банка учит стихию. */
export function habUspeh() {
  const id = etoMesto();
  if (!HAB_ON || !id) return null;
  const pr = chitat();
  const el = projdeno(pr, id);
  /* Как прошёл — для молвы деревни (src/hab/molva.js); только id способа. */
  pr.molva = { mesto: id, sposob: (S.world && ((S.world.dvorSled && sposobDvora(S.world)) || sposobSvechi(S.world))) || 'naprolom' };
  zapisat(pr);
  pulse('hab-proshel', { mesto: id, stihiy: pr.stihii.length });
  vyuchennaya = el;
  return el ? ELEMENTS[el].name : null;
}
let vyuchennaya = null;

/* Место даёт пропуск (Сторожка у моста, пролог 15.12) — строка квитанции. */
export function habPropusk() {
  const m = MESTA[etoMesto()];
  return HAB_ON && m && m.propusk ? ' В квитанции — пропуск: контролёр пустит через мост.' : '';
}

/* Что открывает выученная стихия — строкой банки в квитанции (Сергей 07.12 про
   завал сажи: «вообще не видел этого и хз как его победить»). Связь «стихия →
   какой завал» говорит банка, а не надпись у завала. */
const SNIMAET = { wind: 'Ветер сдувает сажу', earth: 'Земля дробит камень' };
export function habKlyuch() {
  const el = vyuchennaya;
  const mesto = el && Object.values(MESTA).find((m) => m.zamok && m.zamok.chem === el);
  return mesto && SNIMAET[el] ? ` ${SNIMAET[el]} — завал у двери «${mesto.imya}» теперь тебе по силам.` : '';
}

/* Карточка итога места хаба (11.12, обход: Двор и Свеча показывали «ЕЩЁ РАЗ» /
   «ПРОЙТИ ЧИЩЕ», а кнопка молча уводила в деревню и выдавала стихию). Что
   дала банка и какую дверь деревни это открывает — на самой карточке;
   остальное (способы Двора) — ниже. Сторожка свою квитанцию собирает сама. */
export function kartochkaMesta(v, { svoyTekst = true } = {}) {
  const id = etoMesto();
  if (!HAB_ON || !id) return v;
  const el = MESTA[id].uchit;
  /* Стихия уже в руках (Свеча учит воду, а воду дал столб пролога): карточка
     не обещает её заново — своя карточка места, кнопка «В ДЕРЕВНЮ»
     (docs/ALFA-PLAN.md, Д4; свод п.10 — обещание без эффекта). */
  if (!el || chitat().stihii.includes(el)) return { ...v, action: 'В ДЕРЕВНЮ', share: false };
  const dver = Object.values(MESTA).find((m) => m.zamok && m.zamok.chem === el);
  const klyuch = dver && SNIMAET[el] ? ` ${SNIMAET[el]} — завал у двери «${dver.imya}» теперь тебе по силам.` : '';
  return {
    ...v,
    kicker: `БАНКА: ${ELEMENTS[el].name}`,
    text: `Мозг мага в банке — теперь в твоих руках ${ELEMENTS[el].name}.${klyuch}${svoyTekst && v.text ? ` ${v.text}` : ''}`,
    action: 'В ДЕРЕВНЮ',
    share: false,
  };
}

/* Кнопка «В ДЕРЕВНЮ»: обратно к двери этого места. */
export function vDerevnyuIzMesta() {
  location.href = vDerevnyu(etoMesto());
}

/*
 * ПУСК — действием, а не строкой (Сергей 07.12: «не понимаю, как ПУСК работает,
 * как втягивать и отдавать»; журнал той партии: пустой ПУСК 7 раз, «руки полны»
 * 7 раз). Ответ на нажатие — вспышка того, что нажать дальше:
 *   пустой ПУСК             → мигают ячейки стихий (сперва набери);
 *   набрал стихию впервые,
 *   или руки полны          → мигает ПУСК (теперь выпусти).
 * Только в хабе; слов нет (решение Сергея 27.10 — подписи «что случится» не нужны).
 */
export function mignut(sel) {
  if (!HAB_ON || typeof document === 'undefined') return;
  for (const el of document.querySelectorAll(sel)) {
    if (el.hidden) continue;
    el.classList.remove('hab-mig');
    void el.offsetWidth;
    el.classList.add('hab-mig');
  }
}
let bylPust = true;
export function habRuki(world) {
  if (!HAB_ON || !world || !world.player) return;
  const pust = !(world.player.stack && world.player.stack.length);
  if (bylPust && !pust) mignut('#btnAttack');
  bylPust = pust;
}
