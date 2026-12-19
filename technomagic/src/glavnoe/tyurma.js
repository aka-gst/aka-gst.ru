/*
 * ТЕХНОМАГИЯ — экран тюрьмы деревни (12.10, docs/TYURMA.md): строка срока,
 * статья и квитанция, выходы этой посадки словами, кнопки (подкуп,
 * уговорить, отмычка, поджечь солому, ОТСИДЕТЬ), тосты событий, память
 * побегов в хранилище браузера. Правила — src/derevnya/tyurma*.js (без DOM).
 *
 * Строки — черновик сессии, не голос Сергея (его правка — побуквенно).
 * Кнопки одного ряда — одного размера, не меньше 44 точек (свод, п.13, 29б).
 */

import { pulse } from '../pulse.js';
import { TYURMA, VYHODY, ostalos } from '../derevnya/tyurma.js';
import { chitatTyurmu, zapisatTyurmu, vzyatPamyatTyurmy } from '../derevnya/tyurma-pamyat.js';
import { ui } from './osnova.js';
import { S } from './sostoyanie.js';

const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/* Кнопки — выходы «словом»; пинковые выходы — подсказкой (V / ПИНОК). */
const KNOPKI = {
  podkup: `ДАТЬ ${TYURMA.vzyatka} МОНЕТ`,
  ugovorit: 'УГОВОРИТЬ',
  otmychka: 'ОТМЫЧКА САНИ',
  ogon: 'ПОДЖЕЧЬ СОЛОМУ',
};
const NAMERENIE = { ogon: 'podzhech' };

/* =========================================================
   ПАМЯТЬ И СИД — раз на мир
   ========================================================= */
let mirT = null;
export function tyurmaKadr(store) {
  const w = S.world;
  const t = w && w.tyurma;
  if (!t) return;
  if (mirT !== w) {
    mirT = w;
    if (!t.pamyatVzyata) {
      /* Новый мир (не загрузка): свой сид посадок и память деревни. */
      t.sid = Math.floor(Math.random() * 4294967296) >>> 0;
      if (!vzyatPamyatTyurmy(w, chitatTyurmu(store))) t.pamyatVzyata = true;
    }
  }
  if (t.pamyatGryaz) {
    zapisatTyurmu(store, t);
    t.pamyatGryaz = false;
  }
}

/* =========================================================
   СТРОКИ ШАПКИ И ПАНЕЛЬ
   ========================================================= */

/* Цель в шапке, пока сидишь; иначе null. */
export function tyurmaCel(world) {
  const t = world.tyurma;
  return t && t.sidit ? 'ВЫБРАТЬСЯ ИЗ КАМЕРЫ — ВЫХОД РЯДОМ' : null;
}

/* Хвост строки деревни: где посох. */
export function tyurmaHvost(world) {
  const t = world.tyurma;
  return t && t.bezPosoha && !t.sidit ? ' · ПОСОХ — В СУНДУКЕ УЛИК У ПРОХОДНОЙ ТЮРЬМЫ' : '';
}

function uslovie(world, id) {
  if (id === 'podkup') return ` (монет ${world.coinsLeft || 0}/${TYURMA.vzyatka})`;
  if (id === 'amnistiya') {
    const s = world.tyurma.sidit;
    const cherez = Math.max(0, s.amnistiyaV - (world.clock || 0));
    return cherez > 0 ? ` (через ${mmss(cherez)})` : '';
  }
  return '';
}

export function tyurmaHud() {
  const panel = ui.tyurmaPanel;
  if (!panel) return;
  const w = S.world;
  const t = w && w.tyurma;
  const s = t && t.sidit;
  if (!s || S.scene !== 'play') {
    if (!panel.hidden) panel.hidden = true;
    return;
  }
  if (panel.hidden) panel.hidden = false;
  const srok = `КАМЕРА · СРОК ${mmss(ostalos(w))} · КВИТАНЦИЯ №${s.kvitanciya}, ТАРИФ «ОТСИДКА»`;
  if (ui.tyurmaSrok.textContent !== srok) ui.tyurmaSrok.textContent = srok;
  const statya = `СТАТЬЯ: КОЛДОВСТВО БЕЗ ДОГОВОРА · ПОСОХ В СУНДУКЕ УЛИК${s.sidim ? ' · СИДИМ (ВРЕМЯ — ТОЛЬКО НАСТОЯЩЕЕ)' : ''}`;
  if (ui.tyurmaStatya.textContent !== statya) ui.tyurmaStatya.textContent = statya;
  const zakryto = t.zakryto.filter((id) => VYHODY[id] && !s.vyhody.includes(id)).slice(-2);
  const vyhody = `ВЫХОДЫ: ${s.vyhody.map((id) => `${VYHODY[id].imya} — ${VYHODY[id].kak}${uslovie(w, id)}`).join(' · ')}`
    + (zakryto.length ? ` · ЗАКРЫТО: ${zakryto.map((id) => VYHODY[id].pochinili).join(', ')}` : '');
  if (ui.tyurmaVyhody.textContent !== vyhody) ui.tyurmaVyhody.textContent = vyhody;
  const nabor = s.vyhody.filter((id) => KNOPKI[id]);
  const key = `${s.n}|${nabor.join(',')}`;
  if (ui.tyurmaKnopki.dataset.key !== key) {
    ui.tyurmaKnopki.dataset.key = key;
    ui.tyurmaKnopki.innerHTML = [...nabor.map((id) => [NAMERENIE[id] || id, KNOPKI[id]]), ['otsidet', 'ОТСИДЕТЬ']]
      .map(([id, slovo]) => `<button type="button" class="tyurma-knopka" data-tyurma="${id}">${slovo}</button>`).join('');
  }
}

if (ui.tyurmaKnopki) {
  ui.tyurmaKnopki.addEventListener('click', (event) => {
    const b = event.target.closest && event.target.closest('button[data-tyurma]');
    if (b) S.pendingTyurma = b.dataset.tyurma;
  });
}

/* =========================================================
   ТОСТЫ
   ========================================================= */
export const TYURMA_SOBYTIYA = new Set([
  'arest', 'preduprezhdenie', 'pobeg', 'tyurma-otkaz', 'tyurma-shatko', 'tyurma-prolom', 'tyurma-dver', 'tyurma-ogon',
  'tyurma-sliv', 'tyurma-otsidet', 'tyurma-pinok', 'posoh-vernul', 'bez-posoha',
]);

const OTKAZ = {
  krepko: 'КРЕПКО — ЭТОТ ВЫХОД НЕ В ЭТОТ РАЗ',
  'net-v-nabore': 'ЭТОТ ВЫХОД НЕ В ЭТОТ РАЗ',
  'net-monet': `НАДЗИРАТЕЛЬ: «${TYURMA.vzyatka} МОНЕТ, И НЕ МЕНЬШЕ»`,
  'ne-ubedil': 'НАДЗИРАТЕЛЬ: «КРАСИВО ГОВОРИШЬ, НО МАЛО». ПОГОВОРИ С ЛЮДЬМИ',
  'sanya-ne-pomog': 'САНЯ НЕ ПРИШЁЛ: ТЫ ЕМУ ЕЩЁ НЕ ПОМОГ',
  'ne-vremya': 'АМНИСТИЯ — ПО ГРАФИКУ. НЕ СЕЙЧАС',
  zabetonirovan: 'СЛИВ ЗАБЕТОНИРОВАН',
  daleko: 'ПОДОЙДИ БЛИЖЕ',
  uzhe: 'УЖЕ ГОРИТ — ОТОЙДИ',
};
const DVER = {
  podkup: 'НАДЗИРАТЕЛЬ ВЗЯЛ МОНЕТЫ И ОТВЕРНУЛСЯ — ДВЕРЬ ОТКРЫТА',
  ugovorit: 'УГОВОРИЛ. «ЛАДНО, ИДИ. ТОЛЬКО ТИХО»',
  otmychka: 'САНИНА ОТМЫЧКА: ЩЁЛК — ДВЕРЬ ОТКРЫТА',
  amnistiya: 'АМНИСТИЯ ВЫХОДНОГО ДНЯ! ГОСУДАРЬ СМИЛОВАЛСЯ',
  srok: 'СРОК ВЫШЕЛ — ДВЕРЬ ОТКРЫТА',
};

/* Событие мира → { text, sek, sfx } или null. */
export function tyurmaTost(e, world) {
  switch (e.type) {
    case 'arest': {
      pulse('derevnya-tyurma', { n: e.n, karusel: Boolean(e.karusel), vyhodov: e.vyhody.length });
      const posl = e.zakryto.length ? VYHODY[e.zakryto[e.zakryto.length - 1]].pochinili.toUpperCase() : '';
      if (e.karusel) return { text: `С ВОЗВРАЩЕНИЕМ, ПОСТОЯННЫЙ КЛИЕНТ${posl ? `. ${posl}` : ''}`, sek: 4, sfx: 'spot' };
      if (e.n > 1 && posl) return { text: `СНОВА ВЗЯЛИ. ${posl}`, sek: 4, sfx: 'spot' };
      return { text: 'ОГЛУШЁН И АРЕСТОВАН: КОЛДОВСТВО БЕЗ ДОГОВОРА. ПОСОХ — В СУНДУК УЛИК', sek: 4.5, sfx: 'spot' };
    }
    case 'preduprezhdenie':
      /* Первый проступок против стражи (src/derevnya/tyurma.js, uchestProstupok). Текст ждёт Сергея. */
      if (e.prichina === 'strazha-udar') return { text: 'СТРАЖА ПРЕДУПРЕДИЛА: ВТОРОЙ РАЗ — БЬЮТ НАСМЕРТЬ', sek: 4.5, sfx: 'spot' };
      pulse('derevnya-preduprezhdenie', { prichina: e.prichina, sekund: Math.round(world.time || 0) });
      return { text: 'СТРАЖА ОТПУСТИЛА: ПЕРВЫЙ РАЗ. ВТОРОЙ — В КАМЕРУ', sek: 4.5, sfx: 'spot' };
    case 'pobeg': {
      pulse('derevnya-pobeg', { vyhod: e.vyhod, sekund: e.sekund });
      const t = world.tyurma;
      const posoh = t && t.bezPosoha ? ' · ПОСОХ — В СУНДУКЕ УЛИК У ПРОХОДНОЙ' : '';
      return { text: `${e.vyhod === 'srok' ? 'ОТСИДЕЛ' : `ВЫШЕЛ: ${VYHODY[e.vyhod] ? VYHODY[e.vyhod].imya : 'НА ВОЛЮ'}`}${posoh}`, sek: 3.5, sfx: 'exit' };
    }
    case 'tyurma-otkaz':
      return { text: e.why === 'pochinili' ? VYHODY[e.vyhod].pochinili.toUpperCase() : OTKAZ[e.why] || 'НЕ ВЫШЛО', sek: 2.6, sfx: 'dry' };
    case 'tyurma-shatko':
      return { text: `${e.vyhod === 'reshetka' ? 'РЕШЁТКА' : 'КИРПИЧ'} ШАТАЕТСЯ: ${e.pinkov}/${e.nado}`, sek: 1.4, sfx: 'ui' };
    case 'tyurma-prolom':
      return { text: e.vyhod === 'reshetka' ? 'РЕШЁТКА ВЫЛОМАНА — В КАРАУЛКУ, ТАМ СУНДУК УЛИК' : 'КИРПИЧ ВЫПАЛ — ЛЕЗЬ ПРИСЕВ', sek: 2.6, sfx: 'chain' };
    case 'tyurma-dver':
      return { text: DVER[e.kto] || 'ДВЕРЬ ОТКРЫТА', sek: 3, sfx: 'exit' };
    case 'tyurma-ogon':
      return { text: 'СОЛОМА ГОРИТ. ДВЕРЬ ДЕРЕВЯННАЯ — ОТОЙДИ И ЖДИ', sek: 3 };
    case 'tyurma-sliv':
      return { text: 'ВЫНЕСЛО К РЕКЕ: МОКРЫЙ, НО СВОБОДНЫЙ', sek: 3 };
    case 'tyurma-otsidet':
      return { text: `СИДИМ. ЕЩЁ ${mmss(e.ostalos)}. ВЫХОДОВ РЯДОМ: ${e.vyhodov}. ВРЕМЯ ТОЛЬКО НАСТОЯЩЕЕ`, sek: 3.5 };
    case 'tyurma-pinok':
      return e.cel ? null : { text: 'ПИНОК В ПУСТОТУ — ВСТАНЬ ЛИЦОМ К РЕШЁТКЕ ИЛИ К ОКНУ', sek: 1.8 };
    case 'posoh-vernul':
      return { text: 'ПОСОХ ИЗ СУНДУКА УЛИК — СНОВА В РУКАХ', sek: 2.6, sfx: 'pickup' };
    case 'bez-posoha':
      return { text: 'ПОСОХ В СУНДУКЕ УЛИК — КОЛДОВАТЬ НЕЧЕМ', sek: 1.8, sfx: 'dry' };
    default:
      return null;
  }
}
