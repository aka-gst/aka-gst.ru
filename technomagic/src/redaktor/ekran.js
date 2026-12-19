/*
 * РЕДАКТОР УРОВНЕЙ — экран (`?redaktor`, 06.10).
 *
 * Слова Сергея: «открыть генератор уровней… самому расставить
 * стражников… сделать свой квест… сохранить в файл или в сид-фразу,
 * чтобы другие могли поиграть… друзья сделают уровни».
 *
 * Грузится только динамическим import() из src/main.js и только по слову
 * в адресе: игроку, который в редактор не заходит, он не стоит ни байта.
 *
 * «ИГРАТЬ» уводит на `?iz-redaktora#l=код` — та же игра, что у друга по
 * ссылке, плюс кнопка «В РЕДАКТОР» вместо «НА САЙТ». Обратно — сюда же с
 * кодом в адресе; черновик и история отмены ждут в браузере (п.29: карта
 * не теряется ни при игре, ни при перезагрузке).
 */

import { TILE, ELEMENT_BITS } from '../level.js';
import { parseHash } from '../challenge.js';
import { pulse } from '../pulse.js';
import { STIL } from './stil.js';
import { paletteKletok, SUSHCHNOSTI, OBEKTY, poId, sushchnostPoTipu } from './palitra.js';
import {
  novyyUroven, razmer, obvestiKray, postavitKletku, sbrositMarshrut, snimok, izSnimka,
  kletka, sushchnostNa, obektyNa, strazhNa, klyuchStrazha, CELI, MAX_TOCHEK,
} from './model.js';
import { createInstrumenty, INSTRUMENTY } from './instrumenty.js';
import { createHolst } from './holst.js';
import { proverit } from './proverka.js';
import { kodUrovnya, izKoda, vJson, izJson, ssylkaIgry, ssylkaIzRedaktora } from './fayl.js';
/* Вкладка «ЖИТЕЛИ» и строка инструмента «Житель» (06.10, шаг 2). */
import { risovatZhiteley, statusZhitelya } from './zhitel-panel.js';

const CHERNOVIK = 'technomagic-redaktor-chernovik';
const ISTORIYA = 'technomagic-redaktor-istoriya';
const STIHII = { fire: 'ОГОНЬ', water: 'ВОДА', wind: 'ВЕТЕР', earth: 'ЗЕМЛЯ', bolt: 'МОЛНИЯ' };
const KLAVISHI = { KeyB: 'kist', KeyR: 'pryam', KeyF: 'zalivka', KeyE: 'lastik', KeyT: 'povorot', KeyP: 'marshrut', KeyJ: 'zhitel', KeyH: 'ruka' };
const PODPIS_KLAVISHI = { kist: 'B', pryam: 'R', zalivka: 'F', lastik: 'E', povorot: 'T', marshrut: 'P', zhitel: 'J', ruka: 'H' };

const el = (tag, attrs = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'on') for (const [ev, fn] of Object.entries(v)) n.addEventListener(ev, fn);
    else if (k === 'text') n.textContent = v;
    else if (v !== undefined && v !== null && v !== false) n.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids) if (kid) n.append(kid);
  return n;
};
const btn = (text, on, extra = {}) => el('button', { type: 'button', class: 'rd-btn', text, on: { click: on }, ...extra });

function chitatChernovik() {
  try {
    const text = localStorage.getItem(CHERNOVIK);
    return text ? izSnimka(text) : null;
  } catch (error) {
    return null;
  }
}

function startovaya() {
  const st = novyyUroven(32, 20);
  postavitKletku(st, st.w - 3, Math.floor(st.h / 2), TILE.EXIT);
  return st;
}

export function zapustitRedaktor() {
  const style = el('style', { text: STIL });
  document.head.appendChild(style);

  /* --- Откуда карта: код в адресе → черновик → новая. --- */
  let toastText = '';
  const kodIzAdresa = parseHash(location.hash).code;
  const draft = chitatChernovik();
  let st = null;
  let vernulsya = false;
  if (kodIzAdresa) {
    try {
      if (draft && kodUrovnya(draft) === kodIzAdresa) { st = draft; vernulsya = true; }
    } catch (error) { /* черновик не собирается в код — берём код */ }
    if (!st) {
      try { st = izKoda(kodIzAdresa); } catch (error) { toastText = `Код из ссылки не открылся: ${error.message}`; }
    }
  }
  if (!st) st = draft || startovaya();
  /* Код в адресе прочитан — убрать его, иначе перезагрузка вернёт старую
     версию поверх новых правок из черновика. */
  try { history.replaceState(null, '', location.pathname + location.search); } catch (error) { /* не страшно */ }

  let chernovikOk = true;
  let preduprezhdeniya = [];
  let tab = 'kletki';
  let timer = 0;

  const t = createInstrumenty(st, { onChange });
  if (vernulsya) {
    try {
      const h = JSON.parse(sessionStorage.getItem(ISTORIYA) || 'null');
      if (h && Array.isArray(h.nazad)) { t.nazad.push(...h.nazad); t.vpered.push(...(h.vpered || [])); }
    } catch (error) { /* истории нет — не беда */ }
  }

  /* --- Каркас --- */
  const root = el('div', { class: 'rd', role: 'application', 'aria-label': 'Редактор уровней' });
  const bar = el('div', { class: 'rd-bar' });
  const side = el('div', { class: 'rd-side' });
  const mapBox = el('div', { class: 'rd-map' });
  const status = el('div', { class: 'rd-status', 'aria-live': 'polite' });
  root.append(bar, side, mapBox, status);
  document.body.appendChild(root);

  const naSayt = el('a', { class: 'rd-btn', href: 'https://aka-gst.ru/#games', text: 'НА САЙТ' });
  naSayt.addEventListener('click', (event) => {
    if (chernovikOk) return;
    if (!window.confirm('Уйти на сайт?\n\nЭтот браузер не сохраняет черновик (приватный режим?) — карта пропадёт.\nСкачай файл или скопируй ссылку, если она нужна.')) event.preventDefault();
  });
  const bOtmena = btn('↶ ОТМЕНА', () => t.otmena(), { title: 'Ctrl/Cmd+Z' });
  const bPovtor = btn('↷', () => t.povtor(), { title: 'Вернуть: Ctrl/Cmd+Shift+Z', 'aria-label': 'Вернуть отменённое' });
  const knopkiInstr = {};
  for (const [id, name] of Object.entries(INSTRUMENTY)) {
    knopkiInstr[id] = btn(name.toUpperCase(), () => vybratInstrument(id), { title: `${name} (${PODPIS_KLAVISHI[id]})` });
  }
  /* «ИГРАТЬ» — в начале ряда: на телефоне ряд прокручивается, и главная
     кнопка не должна уезжать за край. */
  bar.append(naSayt, el('span', { class: 'rd-title', text: 'РЕДАКТОР' }),
    btn('ИГРАТЬ ▶', () => pokazatProverku(true), { class: 'rd-btn rd-go' }), bOtmena, bPovtor, el('span', { class: 'rd-sep' }),
    ...Object.values(knopkiInstr), el('span', { class: 'rd-sep' }),
    btn('ПРОВЕРИТЬ', () => pokazatProverku(false)));

  const tabs = el('div', { class: 'rd-tabs', role: 'tablist' });
  const pane = el('div', { class: 'rd-pane' });
  const TABS = { kletki: 'КЛЕТКИ', sushchestva: 'СУЩЕСТВА', obekty: 'ОБЪЕКТЫ', zhiteli: 'ЖИТЕЛИ', etazh: 'ЭТАЖ', fayl: 'ФАЙЛ' };
  const knopkiTab = {};
  for (const [id, name] of Object.entries(TABS)) {
    knopkiTab[id] = btn(name, () => { tab = id; risovatPanel(); }, { role: 'tab' });
    tabs.append(knopkiTab[id]);
  }
  side.append(tabs, pane);

  const holst = createHolst(mapBox, {
    getSt: () => t.st,
    getVid: () => ({ instrument: t.instrument, strazh: t.strazh, zhitel: t.zhitel, pryam: t.pryam, preduprezhdeniya }),
    onStroke(faza, c) {
      if (faza === 'navedenie') { navedeno = c; risovatStatus(); return; }
      t.mazok(faza, c);
    },
  });
  const toast = el('div', { class: 'rd-toast', hidden: true });
  const modal = el('div', { class: 'rd-modal', hidden: true });
  mapBox.append(toast, modal, el('div', { class: 'rd-zoom' },
    btn('＋', () => holst.mashtab(1.25), { 'aria-label': 'Крупнее' }),
    btn('－', () => holst.mashtab(0.8), { 'aria-label': 'Мельче' }),
    btn('ВПИСАТЬ', () => holst.vpisat())));
  let navedeno = null;

  /* --- Состояние → экран --- */
  function onChange(why) {
    if (why === 'podskazka-marshrut') pokazatToast('Сперва тапни стражника — потом точки его обхода.');
    if (why === 'podskazka-zhitel') pokazatToast('Сперва тапни жителя (поставить — вкладка СУЩЕСТВА).');
    if (why === 'zhitel') { tab = 'zhiteli'; risovatPanel(); }
    if (why !== 'vybor') preduprezhdeniya = [];
    holst.pozhalovat();
    risovatStatus();
    syncBar();
    if (why === 'pravka') risovatPanel();
    if (why !== 'mazok' && why !== 'vybor') sohranitPozzhe();
  }

  function sohranitPozzhe() {
    clearTimeout(timer);
    timer = setTimeout(sohranitSeychas, 400);
  }

  function sohranitSeychas() {
    clearTimeout(timer);
    try {
      localStorage.setItem(CHERNOVIK, snimok(t.st));
      chernovikOk = true;
    } catch (error) {
      chernovikOk = false;
    }
    if (tab === 'fayl') risovatPanel();
  }

  function syncBar() {
    bOtmena.disabled = !t.nazad.length;
    bPovtor.disabled = !t.vpered.length;
    for (const [id, b] of Object.entries(knopkiInstr)) b.setAttribute('aria-pressed', String(t.instrument === id));
    for (const [id, b] of Object.entries(knopkiTab)) b.setAttribute('aria-pressed', String(tab === id));
  }

  function vybratInstrument(id) {
    t.instrument = id;
    if (id !== 'marshrut') t.strazh = null;
    if (id !== 'zhitel') t.zhitelRezhim = null;
    if (id === 'marshrut') pokazatToast('Маршрут: тапни стражника, потом точки обхода по порядку.');
    onChange('vybor');
  }

  function vybrat(id) {
    t.vybor = id;
    if (['lastik', 'povorot', 'marshrut', 'zhitel', 'ruka'].includes(t.instrument)) t.instrument = 'kist';
    t.strazh = null;
    onChange('vybor');
    risovatPanel();
  }

  function pokazatToast(text, sec = 3) {
    toast.textContent = text;
    toast.hidden = false;
    clearTimeout(pokazatToast.t);
    pokazatToast.t = setTimeout(() => { toast.hidden = true; }, sec * 1000);
  }

  function opisatKletku(c) {
    const s = t.st;
    if (!c || kletka(s, c.x, c.y) === null) return '';
    const p = paletteKletok().find((q) => q.tile === kletka(s, c.x, c.y));
    const bits = [`(${c.x}, ${c.y}) ${p ? p.podpis : '?'}`];
    const e = sushchnostNa(s, c.x, c.y);
    if (e) bits.push(sushchnostPoTipu(e.type)?.podpis || 'существо');
    for (const o of obektyNa(s, c.x, c.y)) bits.push(OBEKTY.find((q) => q.vid === o.vid)?.podpis || o.vid);
    if (s.spawn && s.spawn.x === c.x && s.spawn.y === c.y) bits.push('Герой');
    return bits.join(' · ');
  }

  function risovatStatus() {
    status.replaceChildren();
    const p = poId(t.vybor);
    status.append(el('span', { text: `${INSTRUMENTY[t.instrument]}${p && !['lastik', 'povorot', 'marshrut', 'zhitel', 'ruka'].includes(t.instrument) ? `: ${p.podpis}` : ''}` }));
    if (t.instrument === 'zhitel') status.append(el('span', { text: statusZhitelya(t) }));
    if (t.instrument === 'marshrut') {
      if (t.strazh && strazhNa(t.st, t.strazh.x, t.strazh.y)) {
        const route = t.st.schedules[klyuchStrazha(t.strazh.x, t.strazh.y)] || [];
        status.append(
          el('span', { text: `Стражник (${t.strazh.x}, ${t.strazh.y}): точек ${Math.max(0, route.length - 1)} из ${MAX_TOCHEK - 1}` }),
          el('span', { text: `стоять на точке ${t.stay} с` }),
          btn('−', () => { t.stay = Math.max(0, t.stay - 1); risovatStatus(); }, { 'aria-label': 'Стоять меньше' }),
          btn('+', () => { t.stay = Math.min(15, t.stay + 1); risovatStatus(); }, { 'aria-label': 'Стоять дольше' }),
          btn('СБРОСИТЬ МАРШРУТ', () => t.pravka((s) => { sbrositMarshrut(s, t.strazh.x, t.strazh.y); })),
          btn('ГОТОВО', () => { t.strazh = null; onChange('vybor'); }));
      } else {
        status.append(el('span', { text: 'Тапни стражника — потом точки его обхода. Обход идёт по кругу.' }));
      }
    }
    const pod = opisatKletku(navedeno);
    if (pod) status.append(el('span', { text: `| ${pod}` }));
  }

  /* --- Панель --- */
  function punkt(p) {
    const sw = el('span', { class: `rd-sw${p.rod === 'kletka' ? '' : ' round'}`, text: p.metka || '' });
    sw.style.background = p.tsvet;
    return el('button', { type: 'button', class: 'rd-item', 'aria-pressed': String(t.vybor === p.id), on: { click: () => vybrat(p.id) } },
      sw, el('span', { text: p.podpis }));
  }

  function pole(label, input) {
    return el('label', { class: 'rd-field' }, el('span', { text: label }), input);
  }

  function risovatPanel() {
    syncBar();
    pane.replaceChildren();
    const s = t.st;
    if (tab === 'kletki') {
      pane.append(el('div', { class: 'rd-hint', text: 'Стены — только внутри домов. Край этажа — обрыв, вода, валуны.' }));
      for (const p of paletteKletok()) pane.append(punkt(p));
    }
    if (tab === 'sushchestva') {
      pane.append(el('div', { class: 'rd-hint', text: 'Тап — поставить, ещё тап другим — заменить. Взгляд — инструмент «Поворот», обход — «Маршрут».' }));
      for (const p of SUSHCHNOSTI) pane.append(punkt(p));
    }
    if (tab === 'obekty') {
      pane.append(el('div', { class: 'rd-hint', text: 'Объекты на физике: их катают, сбивают ветром, они горят. Одна опора на клетку.' }));
      for (const p of OBEKTY) pane.append(punkt(p));
    }
    if (tab === 'zhiteli') {
      risovatZhiteley(pane, { el, btn, pole, t, rezhim: (z, r) => { t.instrument = 'zhitel'; t.zhitel = z; t.zhitelRezhim = r; onChange('vybor'); risovatPanel(); } });
    }
    if (tab === 'etazh') risovatEtazh(s);
    if (tab === 'fayl') risovatFayl(s);
  }

  function risovatEtazh(s) {
    const imya = el('input', { type: 'text', maxlength: 30, value: s.imya || '', placeholder: 'Например: Деревня у обрыва' });
    imya.addEventListener('input', () => { t.st.imya = imya.value; sohranitPozzhe(); });
    const zad = el('textarea', { maxlength: 120, placeholder: 'Что сделать герою — увидит перед этажом' });
    zad.value = s.zadanie || '';
    zad.addEventListener('input', () => { t.st.zadanie = zad.value; sohranitPozzhe(); });
    const celi = el('div', { class: 'rd-row' });
    for (const [id, name] of Object.entries(CELI)) {
      celi.append(btn(name, () => t.pravka((x) => { x.cel = id; }), { 'aria-pressed': String(s.cel === id) }));
    }
    const stihii = el('div', { class: 'rd-row' });
    for (const id of ELEMENT_BITS) {
      const on = s.elements.includes(id);
      stihii.append(btn(STIHII[id], () => t.pravka((x) => {
        if (on && x.elements.length > 1) x.elements = x.elements.filter((e) => e !== id);
        else if (!on) x.elements = ELEMENT_BITS.filter((e) => e === id || x.elements.includes(e));
      }), { 'aria-pressed': String(on) }));
    }
    const w = el('input', { type: 'number', min: 4, max: 64, value: s.w, 'aria-label': 'Ширина' });
    const h = el('input', { type: 'number', min: 4, max: 64, value: s.h, 'aria-label': 'Высота' });
    const p = poId(t.vybor);
    const kray = p && p.rod === 'kletka' ? p : poId('t:PIT');
    pane.append(
      pole('Название этажа', imya),
      pole('Задание', zad),
      el('div', { class: 'rd-field' }, el('span', { text: 'Цель' }), celi),
      el('div', { class: 'rd-field' }, el('span', { text: 'Стража' }), btn(s.watchful ? 'НА ПОСТУ: ВКЛ' : 'НА ПОСТУ: ВЫКЛ',
        () => t.pravka((x) => { x.watchful = !x.watchful; }), { 'aria-pressed': String(Boolean(s.watchful)) }),
      el('span', { class: 'rd-hint', text: 'На посту — стелс: стража смотрит, слышит, ходит по маршрутам. Выкл — бросается сразу.' })),
      el('div', { class: 'rd-field' }, el('span', { text: 'Стихии героя' }), stihii),
      el('div', { class: 'rd-field' }, el('span', { text: `Размер (сейчас ${s.w}×${s.h}, до 64×64)` }),
        el('div', { class: 'rd-row' }, w, el('span', { text: '×' }), h,
          btn('ПРИМЕНИТЬ', () => { t.pravka((x) => { razmer(x, w.value, h.value); }); holst.vpisat(); }))),
      btn(`ОБВЕСТИ КРАЙ: ${kray.podpis.toUpperCase()}`, () => t.pravka((x) => { obvestiKray(x, kray.tile); })),
      btn('НОВАЯ КАРТА', () => { t.pravka(() => startovaya()); holst.vpisat(); pokazatToast('Новая карта. Старая — по «Отмене».'); }),
    );
  }

  function risovatFayl(s) {
    let kod = '';
    let oshibka = '';
    try { kod = kodUrovnya(s); } catch (error) { oshibka = error.message; }
    const base = location.origin + location.pathname;
    const link = el('input', { type: 'text', readonly: true, value: kod ? ssylkaIgry(base, kod) : '' });
    const vstavka = el('textarea', { placeholder: 'Вставь код или ссылку на этаж' });
    const fayl = el('input', { type: 'file', accept: '.json,application/json', hidden: true });
    fayl.addEventListener('change', () => {
      const f = fayl.files && fayl.files[0];
      if (!f) return;
      f.text().then((text) => {
        const novyy = izJson(text);
        t.pravka(() => novyy);
        holst.vpisat();
        pokazatToast(`Открыт файл ${f.name}`);
      }).catch((error) => pokazatToast(error.message, 6));
      fayl.value = '';
    });
    pane.append(
      oshibka ? el('div', { class: 'rd-hint', text: `Код не собирается: ${oshibka}` }) : null,
      el('div', { class: 'rd-hint', text: 'Ссылку можно отправить другу — этаж откроется у него в игре. Сервер не нужен: весь этаж в ссылке.' }),
      btn('СКОПИРОВАТЬ ССЫЛКУ', () => skopirovat(link), { disabled: !kod }),
      link,
      el('div', { class: 'rd-hint', text: kod ? `Код: ${kod.length} символов.` : '' }),
      btn('СКАЧАТЬ .JSON', () => skachat(s), { disabled: !kod }),
      btn('ОТКРЫТЬ ФАЙЛ', () => fayl.click()), fayl,
      vstavka,
      btn('ОТКРЫТЬ КОД', () => {
        try {
          const novyy = izKoda(vstavka.value);
          t.pravka(() => novyy);
          holst.vpisat();
          pokazatToast('Этаж открыт. Прежняя карта — по «Отмене».');
        } catch (error) { pokazatToast(error.message, 6); }
      }),
      el('div', { class: 'rd-hint', text: chernovikOk ? 'Черновик сохраняется в этом браузере сам.' : 'Черновик НЕ сохраняется (приватный режим?) — скачай файл.' }),
    );
  }

  function skopirovat(input) {
    const ok = () => pokazatToast('Ссылка скопирована.');
    const ruchnoy = () => {
      input.focus();
      input.select();
      try { document.execCommand('copy'); ok(); } catch (error) { pokazatToast('Не скопировалось — выдели ссылку и скопируй сам.'); }
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(input.value).then(ok, ruchnoy);
    else ruchnoy();
    pulse('redaktor', { deystvie: 'ssylka' });
  }

  function skachat(s) {
    const blob = new Blob([vJson(s)], { type: 'application/json' });
    const a = el('a', { href: URL.createObjectURL(blob), download: `technomagic-etazh-${new Date().toISOString().slice(0, 10)}.json` });
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    pulse('redaktor', { deystvie: 'fayl' });
  }

  /* --- Проверка и запуск --- */
  function pokazatProverku(igrat) {
    preduprezhdeniya = proverit(t.st);
    holst.pozhalovat();
    let kod = '';
    let oshibka = '';
    try { kod = kodUrovnya(t.st); } catch (error) { oshibka = error.message; }
    if (igrat && kod && !preduprezhdeniya.length) { zapusk(kod); return; }
    const card = el('div', { class: 'rd-card', role: 'dialog', 'aria-modal': 'true' });
    const spisok = el('ul');
    if (oshibka) spisok.append(el('li', { text: `Этаж не собирается в код: ${oshibka}` }));
    for (const w of preduprezhdeniya) spisok.append(el('li', { text: w.slovo }));
    card.append(el('h2', { text: oshibka ? 'ТАК НЕ СОХРАНИТСЯ' : preduprezhdeniya.length ? `ПРЕДУПРЕЖДЕНИЯ: ${preduprezhdeniya.length}` : 'ВСЁ В ПОРЯДКЕ' }));
    if (oshibka || preduprezhdeniya.length) card.append(spisok);
    else card.append(el('div', { class: 'rd-hint', text: 'Герой на месте, выход есть, путь до него пешком существует.' }));
    if (preduprezhdeniya.some((w) => w.x !== undefined)) card.append(el('div', { class: 'rd-hint', text: 'Места подсвечены на карте розовым.' }));
    const row = el('div', { class: 'rd-row' });
    if (kod) row.append(btn(preduprezhdeniya.length ? 'ИГРАТЬ ВСЁ РАВНО' : 'ИГРАТЬ ▶', () => zapusk(kod), { class: 'rd-btn rd-go' }));
    row.append(btn('К КАРТЕ', () => { modal.hidden = true; }));
    card.append(row);
    modal.replaceChildren(card);
    modal.hidden = false;
  }

  function zapusk(kod) {
    sohranitSeychas();
    try {
      sessionStorage.setItem(ISTORIYA, JSON.stringify({ nazad: t.nazad.slice(-30), vpered: t.vpered.slice(-30) }));
    } catch (error) { /* без истории тоже вернёмся */ }
    pulse('redaktor', { deystvie: 'igrat', w: t.st.w, h: t.st.h, strazhey: Object.keys(t.st.schedules).length, obektov: t.st.objects.length });
    location.href = ssylkaIzRedaktora(location.origin + location.pathname, kod);
  }

  /* --- Клавиатура --- */
  window.addEventListener('keydown', (event) => {
    const tg = event.target;
    if (tg && (tg.tagName === 'INPUT' || tg.tagName === 'TEXTAREA')) return;
    if ((event.ctrlKey || event.metaKey) && event.code === 'KeyZ') {
      event.preventDefault();
      if (event.shiftKey) t.povtor(); else t.otmena();
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.code === 'KeyY') { event.preventDefault(); t.povtor(); return; }
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (KLAVISHI[event.code]) vybratInstrument(KLAVISHI[event.code]);
    if (event.code === 'Escape') { modal.hidden = true; t.strazh = null; t.zhitelRezhim = null; onChange('vybor'); }
  });

  risovatPanel();
  risovatStatus();
  holst.vpisat();
  sohranitSeychas();
  if (toastText) pokazatToast(toastText, 6);
  else if (vernulsya) pokazatToast('С возвращением: карта как была.');
  pulse('redaktor', { deystvie: 'otkryt' });

  /* Для прогона и для глаз: состояние без DOM. */
  window.technomagic = window.technomagic || {};
  window.technomagic.redaktor = { t, proverit: () => proverit(t.st), kod: () => kodUrovnya(t.st) };
}
