/*
 * ТЕХНОМАГИЯ — ЭКРАН ФИНАЛА (этапы 12 и 17, 27.10): конец 3-го прохождения
 * деревни v2 → ведомость сбыта числами → сон Верховного (бой с Хозяйкой) →
 * «Мемория» (признание и четыре конца) → квитанция с номером договора.
 *
 * Правила — src/final/ (без DOM); здесь экран и проводка. Подключается к
 * игре крючками S.* (как S.pervoeMenyu): S.itogTretyego (итог деревни),
 * S.voytiVSon (кнопка дальше), S.finalKadr (кадр мира), S.itogSna (выход
 * сна), S.poslOtrisovki (кадр квитанции после отрисовки).
 *
 * В счётчик — только номер прохождения, сила числом, id конца и кому отдал
 * (свод п.30). Номер договора и кадры не уходят никуда.
 */

import { pulse } from '../pulse.js';
import { hranilishche } from '../derevnya/prohody.js';
import { chitatNavsegda } from '../pamyat/navsegda.js';
import { chitatVedomost, silaBossa } from '../final/vedomost.js';
import { sobratSon, sonShag } from '../final/son.js';
import { vybratKonec, sledFinala } from '../final/memoriya.js';
import { otdatKlyuch } from '../final/klyuch.js';
import { snyatKadr, poslOtrisovki, kadryProhoda, narisovat, vPng, zabytKadry } from '../final/kvitanciya.js';
import { CITATY } from '../pamyat/znakomye-stroki.js';
import * as T from '../final/stroki.js';
import { SMENA_RASSKAZCHIKA } from '../rasskazchik/stroki-smena.js';
import { canvas, audio } from './osnova.js';
import { S } from './sostoyanie.js';
import { showVeil, hideVeil, setToast } from './ekran.js';
import { startLevel } from './etazh.js';
import { vybrat as vybratProhod, vMenyu } from './menyu.js';

const store = hranilishche();
const ETAZH = 'derevnya2';

/* Рассказчик-герой после «Смены» — по флагу final.smena (src/rasskazchik/stroki-smena.js). */
SMENA_RASSKAZCHIKA.chitat = (world) => Boolean(world && world.level && world.level.derevnya2 && sledFinala(store).smena);

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/* =========================================================
   ВЕДОМОСТЬ ДО БОЯ (итог 3-го прохождения)
   ========================================================= */

export function tablicaVedomosti(sila) {
  const ryady = sila.stroki.map((r) => `<span class="ved-ryad" data-ved="${r.id}" style="display:block"><b>${esc(r.chto)}: ${r.skolko}</b> — ${esc(r.chem)}</span>`).join('');
  const itog = `<span class="ved-itog" data-sila="${sila.ochki}" style="display:block;margin-top:6px;color:#ffd27a">СИЛА ХОЗЯЙКИ ${sila.ochki}: ОПОР ${sila.opor} · КОНТРОЛЁРОВ ${sila.kontrolyorov} · ПЕРЕРАСЧЁТ ${sila.otkat ? `${sila.otkat} С РАЗ В ${sila.kazhdye} С` : 'НЕТ'}</span>`;
  const pusto = sila.opor === 1 && !sila.kontrolyorov && !sila.otkat ? `<span>${esc(T.VEDOMOST.pusto)}</span>` : '';
  return `<div class="vedomost" style="flex-basis:100%;display:grid;gap:3px;text-align:left">${ryady}${itog}${pusto}</div>`;
}

S.itogTretyego = ({ vremya }) => {
  const sila = silaBossa(chitatVedomost(store));
  pulse('final-vedomost', { sila: sila.ochki, opor: sila.opor });
  showVeil({
    tone: 'clear',
    kicker: T.VEDOMOST.kicker,
    title: T.VEDOMOST.title,
    text: T.VEDOMOST.text,
    stats: `<span>ВРЕМЯ ${esc(vremya)}</span>${tablicaVedomosti(sila)}`,
    action: T.VEDOMOST.knopka,
    second: 'НОВАЯ ИГРА С НУЛЯ',
  });
};

/* =========================================================
   СОН ВЕРХОВНОГО
   ========================================================= */

let sonMir = null;
let gotovo = { vhod: false, boy: false };
let nasledstvo = null;
function unasledovat(w) {
  if (!nasledstvo || !w) return;
  if (nasledstvo.zv) { if (!w.zhiteli) w.zhiteli = { flags: {} }; w.zhiteli.flags.zvanie = nasledstvo.zv; }
  if (nasledstvo.navyki && w.navyki) w.navyki = JSON.parse(JSON.stringify(nasledstvo.navyki));
}

S.voytiVSon = () => {
  const prezhniy = S.world;
  const sila = silaBossa(chitatVedomost(store));
  const level = sobratSon(sila);
  /* Звание и навыки — те же руки, что в деревне (вор крадёт как вор);
     держатся и после «ЗАНОВО» на экране смерти (finalKadr, новый мир сна). */
  nasledstvo = {
    zv: prezhniy && prezhniy.zhiteli && prezhniy.zhiteli.flags && prezhniy.zhiteli.flags.zvanie,
    navyki: prezhniy && prezhniy.navyki ? JSON.parse(JSON.stringify(prezhniy.navyki)) : null,
  };
  startLevel(level, { silent: true });
  unasledovat(S.world);
  sonMir = S.world;
  gotovo = { vhod: false, boy: false };
  pulse('final-son', { sila: sila.ochki, opor: sila.opor });
};

function nadHozyaikoy(text, life = 4.5) {
  const s = S.level.son;
  if (!s || !S.world) return;
  for (const [i, kusok] of String(text).split('\n').entries()) {
    S.world.marks.push({ x: (s.hozyaika[0] + 0.5) * 32, y: (s.hozyaika[1] + 0.5) * 32 - 40 + i * 30, text: kusok, big: false, life, max: life });
  }
}

let kadrMir = null;
let ognyaBylo = false;

/* Кадр мира: сон — перерасчёт и слова Хозяйки; деревня v2 — кадры квитанции. */
S.finalKadr = (dt) => {
  const w = S.world;
  if (!w) return;
  if (w !== kadrMir) {
    kadrMir = w;
    if (S.level.son && w !== sonMir) { unasledovat(w); sonMir = w; gotovo = { vhod: false, boy: false }; }
    /* Новое 3-е прохождение с начала — кадры квитанции с нуля. */
    if (S.level.derevnya2 && (S.level.prohod || 1) >= 3 && (w.time || 0) < 1) { zabytKadry(); ognyaBylo = false; }
  }
  if (S.level.son) {
    sonShag(w, dt);
    if (!gotovo.vhod && (w.time || 0) > 0.6) {
      gotovo.vhod = true;
      nadHozyaikoy(T.HOZYAIKA.vhod[0]);
      setToast(T.SON_RASSKAZCHIK[0], 3.4);
    }
    if (!gotovo.boy && (w.time || 0) > 2.5) { gotovo.boy = true; snyatKadr('boy'); }
    if (!gotovo.kolyaska && (w.time || 0) > 5.5) { gotovo.kolyaska = true; nadHozyaikoy(T.HOZYAIKA.vhod[1], 7); }
    for (const e of w.events) {
      if (e.type === 'son-pereraschet') {
        setToast(`${T.HOZYAIKA.pereraschet[e.n % 2]} · НАЗАД НА ${e.nazad} С`, 2.4, 'otvet');
        audio.sfx('beamup');
      } else if (e.type === 'power' && e.on === false && String(e.circuit || '').startsWith('opora-')) {
        nadHozyaikoy(T.HOZYAIKA.opora[(w.son && w.son.t | 0) % 2], 3);
      } else if (e.type === 'son-sila-konchilas') {
        nadHozyaikoy(T.HOZYAIKA.konchilas[0], 6);
        setToast(T.HOZYAIKA.konchilas[1], 3.6);
        snyatKadr('sila-konchilas');
      }
    }
    return;
  }
  if (!S.level.derevnya2) return;
  for (const e of w.events) {
    if (e.type === 'daemon' && !ognyaBylo) { ognyaBylo = true; snyatKadr('pervyy-ogon'); }
    else if (e.type === 'vspyhnul' || e.type === 'obekt-podzhog' || e.type === 'obekt-zagorelsya' || e.type === 'maslo-vspyhnul') snyatKadr('podzhog');
    else if (e.type === 'alarm') snyatKadr('trevoga');
    else if (e.type === 'core-taken') snyatKadr('banka-vzyata');
  }
};

S.poslOtrisovki = () => poslOtrisovki([document.getElementById('screen3d'), canvas].filter(Boolean));

/* =========================================================
   «МЕМОРИЯ»
   ========================================================= */

const CSS = `
.memoriya{position:fixed;inset:0;z-index:30;overflow:auto;background:#f7f6f2;color:#1b1720;
  display:grid;place-items:start center;padding:calc(env(safe-area-inset-top) + 64px) 16px 32px}
.memoriya[hidden]{display:none}
.memoriya .mm{width:min(720px,100%);display:grid;gap:12px}
.memoriya .mm-k{font:800 11px ui-monospace,Menlo,monospace;letter-spacing:.18em;color:#8a8090}
.memoriya h1{margin:0;font:900 clamp(22px,4vw,34px)/1.15 Georgia,serif}
.memoriya p{margin:0;font:clamp(15px,2.2vw,19px)/1.45 Georgia,serif}
.memoriya .mm-ekran{border:1px solid #d8d4cc;background:#fff;padding:14px;display:grid;gap:8px}
.memoriya .mm-dok{font-style:italic;white-space:pre-line}
.memoriya .mm-ryad{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}
.memoriya button{min-height:44px;padding:10px 12px;border:1px solid #1b1720;background:#fff;color:#1b1720;
  font:800 13px ui-monospace,Menlo,monospace;letter-spacing:.1em;cursor:pointer;display:grid;gap:4px;text-align:center}
.memoriya button small{font:400 12px Georgia,serif;letter-spacing:0;color:#6d6672}
.memoriya button:hover{background:#1b1720;color:#fff}
.memoriya button:hover small{color:#ddd}
.memoriya .mm-kv img{width:100%;max-height:46vh;object-fit:contain;border:1px solid #d8d4cc;background:#fff}
.memoriya .mm-nomer{font:900 clamp(13px,3.9vw,26px) ui-monospace,Menlo,monospace;letter-spacing:.02em;white-space:nowrap;user-select:all}
.memoriya .mm-titry{min-height:60vh;place-content:center;text-align:center}
`;

let sloy = null;
const ui = {};

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}
function knopka(text, pod, pri, data = {}) {
  const b = el('button');
  b.type = 'button';
  b.append(el('b', '', text));
  if (pod) b.append(el('small', '', pod));
  Object.assign(b.dataset, data);
  b.addEventListener('click', (e) => { audio.unlock(); audio.sfx('ui'); pri(); if (e && e.currentTarget && e.currentTarget.blur) e.currentTarget.blur(); });
  return b;
}

function sozdatSloy() {
  if (sloy) return sloy;
  const st = document.createElement('style');
  st.textContent = CSS;
  document.head.appendChild(st);
  sloy = el('section', 'memoriya');
  sloy.hidden = true;
  sloy.setAttribute('aria-live', 'polite');
  ui.box = el('div', 'mm');
  sloy.append(ui.box);
  document.body.appendChild(sloy);
  return sloy;
}

/* Доказательство личности: первая фраза из книжки, которую он «где-то читал»; нет — код. */
function dokazatelstvo() {
  const f = store ? chitatNavsegda(store, ETAZH) : {};
  const frazy = Object.entries(f).filter(([k]) => k.startsWith('znanie:fraza.')).sort((a, b) => (((a[1] && a[1].prohod) || 1) - ((b[1] && b[1].prohod) || 1)) || (((a[1] && a[1].t) || 0) - ((b[1] && b[1].t) || 0)));
  for (const [k] of frazy) {
    const t = CITATY[k.slice('znanie:fraza.'.length)];
    if (t) return `«${t}»`;
  }
  return T.MEMORIYA.dokazatelstvoNet;
}

/* Состояние экрана — для проверки (tests/final-koncy.mjs). */
export const MEMORIYA_SOST = { faza: null, konec: null, komu: null, nomer: null, png: null, knopki: [] };

function poKnopkam(knopki) {
  MEMORIYA_SOST.knopki = knopki;
  const ryad = el('div', 'mm-ryad');
  ryad.append(...knopki);
  return ryad;
}

function pokazatMemoriyu() {
  sozdatSloy();
  S.scene = 'memoriya';
  hideVeil();
  MEMORIYA_SOST.faza = 'vybor';
  const m = T.MEMORIYA;
  const ekran = el('div', 'mm-ekran');
  for (const s of m.ekran) ekran.append(el('p', '', s));
  ekran.append(el('p', 'mm-dok', dokazatelstvo()));
  ui.box.replaceChildren(
    el('span', 'mm-k', m.kicker),
    el('h1', '', m.title),
    ekran,
    el('p', '', m.vyveska),
    el('p', '', m.vopros),
    poKnopkam(['seans', 'smena', 'otklyuchit', 'otdat'].map((id) => knopka(T.KONCY[id].knopka, T.KONCY[id].pod, () => konec(id), { konec: id }))),
  );
  sloy.hidden = false;
  pulse('final-memoriya', {});
}

S.itogSna = () => {
  S.scene = 'clear';
  pokazatMemoriyu();
};

function konec(id) {
  if (id === 'otdat') {
    MEMORIYA_SOST.faza = 'komu';
    ui.box.replaceChildren(
      el('span', 'mm-k', T.MEMORIYA.kicker),
      el('h1', '', T.KONCY.otdat.knopka),
      el('p', '', T.KONCY.otdat.pod),
      poKnopkam(Object.entries(T.OTDAT).map(([komu, o]) => knopka(o.knopka, '', () => zavershit('otdat', komu), { komu }))),
    );
    return;
  }
  zavershit(id, null);
}

async function zavershit(id, komu) {
  const r = vybratKonec(store, id, { komu });
  MEMORIYA_SOST.konec = id;
  MEMORIYA_SOST.komu = komu;
  MEMORIYA_SOST.faza = 'kvitanciya';
  /* Только id конца и кому — ничего о человеке и ни знака номера (свод п.30). */
  pulse('final-konec', komu ? { konec: id, komu } : { konec: id });
  const nomer = otdatKlyuch(store);
  MEMORIYA_SOST.nomer = nomer;
  const scena = id === 'otdat' ? [T.OTDAT[komu].scena] : T.KONCY[id].scena;
  const sled = id === 'seans' ? `${T.KONCY.seans.sled} ${sledFinala(store).seansov}` : T.KONCY[id].sled;
  const kv = el('div', 'mm-kv');
  const nomerEl = el('p', 'mm-nomer', nomer);
  ui.box.replaceChildren(
    el('span', 'mm-k', T.KVITANCIYA.podshapka),
    ...scena.map((s) => el('p', '', s)),
    el('p', 'mm-dok', r.zapisano ? sled : `${sled}. Этот браузер память не хранит.`),
    kv,
    el('span', 'mm-k', T.KVITANCIYA.nomer),
    nomerEl,
    poKnopkam([
      knopka(T.KVITANCIYA.skachat, 'PNG, номер — в картинке и в комментарии файла', () => skachat(), { kv: 'skachat' }),
      knopka(T.KVITANCIYA.kopirovat, '', () => kopirovat(nomer), { kv: 'kopirovat' }),
      knopka(T.KVITANCIYA.dalshe, '', () => dalshe(id), { kv: 'dalshe' }),
    ]),
  );
  /* Картинка — не блокирует кнопки: рисуется следом. */
  try {
    const holst = await narisovat({ nomer, sila: silaBossa(chitatVedomost(store)), konec: sled, kadry: kadryProhoda() });
    const png = await vPng(holst, nomer);
    MEMORIYA_SOST.png = png;
    if (png && typeof Blob !== 'undefined' && typeof URL !== 'undefined' && URL.createObjectURL) {
      const url = URL.createObjectURL(new Blob([png], { type: 'image/png' }));
      MEMORIYA_SOST.url = url;
      const img = el('img');
      img.alt = `Квитанция: номер договора ${nomer}`;
      img.src = url;
      kv.replaceChildren(img);
    }
  } catch (error) {
    console.warn('квитанция не нарисовалась —', String(error && error.message || error));
  }
}

function skachat() {
  if (!MEMORIYA_SOST.url) { setToast('КВИТАНЦИЯ ЕЩЁ РИСУЕТСЯ', 1.6, 'otvet'); return; }
  const a = document.createElement('a');
  a.href = MEMORIYA_SOST.url;
  a.download = T.KVITANCIYA.imyaFayla;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function kopirovat(nomer) {
  try {
    const p = navigator.clipboard && navigator.clipboard.writeText(nomer);
    if (p && p.then) p.then(() => setToast(T.KVITANCIYA.skopirovano, 1.6, 'otvet'), () => {});
  } catch (error) { /* номер виден текстом — его можно выделить */ }
}

function dalshe(id) {
  if (id === 'otklyuchit') {
    MEMORIYA_SOST.faza = 'titry';
    const t = el('div', 'mm mm-titry');
    t.append(el('p', '', T.TITRY_OTKL.tekst), poKnopkam([knopka(T.TITRY_OTKL.knopka, '', () => zakryt(id), { kv: 'menyu' })]));
    ui.box.replaceChildren(t);
    return;
  }
  zakryt(id);
}

function zakryt(id) {
  sloy.hidden = true;
  MEMORIYA_SOST.faza = null;
  sonMir = null;
  /* «Ещё сеанс» и «Смена» — новая игра с памятью: сразу 1-е прохождение. */
  if (id === 'seans' || id === 'smena') { vybratProhod(1); return; }
  vMenyu();
}

export const finalOtladka = () => ({ sonMir, sost: { ...MEMORIYA_SOST }, sloy });
