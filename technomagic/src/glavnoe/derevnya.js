/*
 * ТЕХНОМАГИЯ — обвязка деревни (`?derevnya`, 06.10): сохранения (автосохранение
 * в кадре, список «ЗАГРУЗИТЬ» в паузе и на экране смерти), экран итога
 * прохождения (каким путём, сколько путей деревня ещё не знает, что она
 * запомнила) с кнопками «N-Е ПРОХОЖДЕНИЕ» и «НОВАЯ ИГРА С НУЛЯ», подписи
 * камня посоха. Правила — в src/derevnya/ (без DOM), здесь только экран.
 */

import { pulse } from '../pulse.js';
import { createTaktika } from '../vvod/taktika.js';
import {
  hranilishche, chitatPamyat, zapisatPamyat, zabytVsyo, zapomnit, itogProhoda, derevnyaDlya, rukDlya,
  PUTI, SNARYAZHENIE, neizvestnyePuti, etazhUrovnya,
} from '../derevnya/prohody.js';
import { derevnya2Dlya, PUTI2, PUT_SLOVAMI2, neizvestnye2 } from '../derevnya2/prohody.js';
import { steretNavsegda } from '../pamyat/navsegda.js';
import {
  SOHR, sozdatSohraneniya, shagSohraneniy, chitatTochku, vosstanovit, posleZagruzki, posleOtkata, skolkoNazad, steretSohraneniya,
} from '../derevnya/sohranenie.js';
import { KOLCO } from '../kolco/konstanty.js';
import { spisokSlotov, sohranitVSlot, chitatSlot, steretSloty } from '../derevnya/sloty.js';
import { takeRingQuest } from '../zhiteli.js';
import { renderer, ui, book } from './osnova.js';
import { saveBook } from '../book.js';
import { navykiKadr, navykiItog } from './navyki.js';
import { vorKadr } from './vor.js';
import { sheptunKadr } from './sheptun.js';
/* Доска объявлений: контракты (этап 19, src/glavnoe/kontrakt.js). */
import { kontraktKadr } from './kontrakt.js';
import { tyurmaKadr } from './tyurma.js';
import { S } from './sostoyanie.js';
import { showVeil, setToast, syncElementButtons } from './ekran.js';
import { startLevel, formatTime, pauseScreen } from './etazh.js';
import { updateHud } from './hud.js';
import { syncTalk } from './razgovor.js';
import { podklyuchitVtoroe } from '../rasskazchik/vid.js';
/* Прошлые «я» (этап 14): запись прохождения, выбор банки, призраки уровня. */
import { zapisatProshloe, knopkiBanki, vybratBanku } from './banka.js';
import { sPrizrakami } from '../derevnya2/menyu.js';
/* Финал (этапы 12, 17): ведомость сбыта — счёт прохождения в память. */
import { zapisatSchet } from '../final/vedomost.js';

const store = hranilishche();
/* У каждой деревни свои сохранения, слоты и память (src/derevnya/prohody.js,
   KLYUCHI; шлифовка 13.10, п.4): этаж — по нынешнему уровню. */
const etazh = () => etazhUrovnya(S.level);
const urovenDlya = (e, prohod, pamyat) => (e === 'derevnya2' ? derevnya2Dlya(prohod, sPrizrakami(store, pamyat, prohod)) : derevnyaDlya(prohod, pamyat));
const sohrPoEtazham = {};
const sohraneniya = () => sohrPoEtazham[etazh()] || (sohrPoEtazham[etazh()] = sozdatSohraneniya(store, etazh()));

export const sohraneniyaEst = () => Boolean(store);
/* Для проверки и пульта: что с сохранениями (без самих снимков). */
export function sohraneniyaOtladka() {
  const s = sohraneniya();
  return { est: Boolean(store), tochek: s.tochki.length, zapisano: s.zapisano, oshibka: s.oshibka, otkazy: s.rec.rejected, nextAt: s.nextAt, hochet: s.hochet };
}

/* =========================================================
   КАДР: автосохранение и камень посоха
   ========================================================= */

let kamenMir = null;
let sohrMir = null;
let kamenBylo = '';

export function derevnyaKadr(dt) {
  if (!S.level || !S.level.derevnya || !S.world) return;
  /* Навыки: память, тост, карманник (src/glavnoe/navyki.js). */
  navykiKadr(store);
  /* Вор и звание: сцена, ответы на ПУСК (src/glavnoe/vor.js). */
  vorKadr();
  /* Шептун: захват, собака, письмо (src/glavnoe/sheptun.js). */
  sheptunKadr();
  /* Доска объявлений: кнопка у доски, итог контракта (src/glavnoe/kontrakt.js). */
  kontraktKadr();
  /* Тюрьма: сид посадок и память побегов (src/glavnoe/tyurma.js). */
  tyurmaKadr(store);
  /* Обе деревни сохраняются, каждая под своими ключами (шлифовка 13.10, п.4). */
  if (store) {
    /* Новый мир (заново, следующее прохождение) — сита с нуля, первая точка
       через SOHR.PERVOE; после загрузки zagruzit ставит sohrMir сам. */
    if (sohrMir !== S.world) {
      posleZagruzki(sohraneniya(), S.world);
      sohraneniya().nextAt = (S.world.clock || 0) + SOHR.PERVOE;
      sohrMir = S.world;
    }
    const r = shagSohraneniy(sohraneniya(), S.world, dt);
    if (r && r.id) setToast(`СОХРАНЕНО · ${r.mesto.toUpperCase()}`, 1.4);
  }
  const p = S.world.player;
  const teper = `${p.kamni || 0}|${p.kamenV ? 1 : 0}`;
  if (kamenMir === S.world && teper !== kamenBylo) {
    const [k0, v0] = kamenBylo.split('|').map(Number);
    if (p.kamenV && !v0) setToast('КАМЕНЬ В ПОСОХЕ: ЕЩЁ ОДНА СТИХИЯ — НА ОДИН ВЫПУСК', 3);
    else if (!p.kamenV && v0) setToast('КАМЕНЬ СГОРЕЛ', 1.6);
    else if ((p.kamni || 0) > k0) setToast('КАМЕНЬ ДЛЯ ПОСОХА: НАБЕРИ НА СТИХИЮ БОЛЬШЕ, ЧЕМ РУК, — ОН ВСТАНЕТ В ПОСОХ', 4.2, 'podskazka');
  }
  kamenMir = S.world;
  kamenBylo = teper;
}

/* Кольцо откатило мир (src/glavnoe/etazh.js, ringBack): сита сохранений —
   без кандидата из отменённого будущего. */
export function derevnyaPosleOtkata() {
  const s = sohrPoEtazham[etazh()];
  if (s && S.world) posleOtkata(s, S.world);
}

/* =========================================================
   СПИСОК «ЗАГРУЗИТЬ» (пауза, смерть)
   ========================================================= */

/* Три своих слота: в паузе — «СОХРАНИТЬ В СЛОТ N» и загрузка, после
   смерти — только загрузка (мёртвый мир не сохраняют). */
function spisokSlotovHtml(moshnoSohranit) {
  const now = Date.now();
  const sloty = spisokSlotov(store, etazh());
  /* Экран смерти (19.12, свод п.7ф — без внутреннего скролла): пустые слоты не
     показываются строками; ни одного своего — нет и раздела. */
  if (!moshnoSohranit && !sloty.some(Boolean)) return '';
  const ryad = sloty.map((m, i) => {
    const n = i + 1;
    if (!moshnoSohranit && !m) return '';
    const zagr = m
      ? `<button type="button" class="zagruzit" data-slot-zagruzit="${n}">СЛОТ ${n}: ${m.mesto}, ${skolkoNazad(now - m.kogda)} · ${formatTime(m.time || 0)}`
        + `${(m.prohod || 1) > 1 ? ` · ПРОХОЖДЕНИЕ ${m.prohod}` : ''}</button>`
      : `<span>СЛОТ ${n}: ПУСТО</span>`;
    const sohr = moshnoSohranit ? `<button type="button" class="zagruzit" data-slot-sohranit="${n}">СОХРАНИТЬ В СЛОТ ${n}</button>` : '';
    return sohr + zagr;
  }).join('');
  return `<span>СВОИ СЛОТЫ</span><div class="zagruzki">${ryad}</div>`;
}

export function spisokZagruzki(zagolovok = 'ЗАГРУЗИТЬ', moshnoSohranit = false) {
  if (!store) return '<span data-warn="1">СОХРАНЕНИЯ НЕДОСТУПНЫ В ЭТОМ РЕЖИМЕ БРАУЗЕРА</span>';
  const now = Date.now();
  /* Три последних, как в паузе (spisokZagruzkiKompakt): весь список (до 15)
     уходил за край экрана смерти внутренним скроллом (замер 19.12, 390×844:
     744 точки при видимых 287) — свод п.7ф. */
  const tochki = [...sohraneniya().tochki].reverse().slice(0, 3);
  const ryad = tochki.map((m) => `<button type="button" class="zagruzit" data-zagruzit="${m.id}">`
    + `${m.mesto}, ${skolkoNazad(now - m.kogda)} · ${formatTime(m.time || 0)}`
    + `${(m.prohod || 1) > 1 ? ` · ПРОХОЖДЕНИЕ ${m.prohod}` : ''}</button>`).join('');
  return spisokSlotovHtml(moshnoSohranit)
    + `<span>${zagolovok} · АВТОСОХРАНЕНИЯ</span>`
    + `<div class="zagruzki">${ryad || '<span>Точек пока нет: первая — через несколько секунд игры, дальше раз в 2 минуты и у площади, моста, башни.</span>'}</div>`
    + '<button type="button" class="zagruzit" data-novaya="1">НОВАЯ ИГРА С НУЛЯ</button>';
}

/*
 * Сохранения в паузе — компактно (отзыв 22.10, п.26/40: «пауза листается —
 * ненавижу»): три слота строкой (СОХР / ЗАГР под каждым), три последних
 * автосохранения, «НОВАЯ ИГРА С НУЛЯ». Свёрнуто под «СОХРАНИТЬ · ЗАГРУЗИТЬ»
 * (src/glavnoe/etazh.js, pauseScreen). Кнопки — те же data-*, что у полного
 * списка: обработчик один (ui.veilStats ниже).
 */
export function spisokZagruzkiKompakt() {
  if (!store) return '<span data-warn="1">СОХРАНЕНИЯ НЕДОСТУПНЫ В ЭТОМ РЕЖИМЕ БРАУЗЕРА</span>';
  const now = Date.now();
  const sloty = spisokSlotov(store, etazh()).map((m, i) => {
    const n = i + 1;
    const podpis = m ? `${m.mesto}, ${skolkoNazad(now - m.kogda)}` : 'пусто';
    return `<div class="slot-k"><b>СЛОТ ${n}</b><small>${podpis}</small>`
      + `<span><button type="button" class="zagruzit" data-slot-sohranit="${n}" title="Сохранить в слот ${n}">СОХРАНИТЬ</button>`
      + (m ? `<button type="button" class="zagruzit" data-slot-zagruzit="${n}" title="Загрузить слот ${n}">ЗАГРУЗИТЬ</button>` : '')
      + '</span></div>';
  }).join('');
  const tochki = [...sohraneniya().tochki].reverse().slice(0, 3);
  const avto = tochki.map((m) => `<button type="button" class="zagruzit" data-zagruzit="${m.id}">`
    + `${m.mesto}, ${skolkoNazad(now - m.kogda)}${(m.prohod || 1) > 1 ? ` · ПРОХ. ${m.prohod}` : ''}</button>`).join('');
  return `<div class="sloty-k">${sloty}</div>`
    + `<span class="avto-k-zag">ЗАГРУЗИТЬ · АВТОСОХРАНЕНИЯ</span>`
    + `<div class="avto-k">${avto || '<span>Пока нет: первая точка — через несколько секунд игры</span>'}</div>`
    + '<button type="button" class="zagruzit novaya-k" data-novaya="1">НОВАЯ ИГРА С НУЛЯ</button>';
}

export function zagruzit(id) {
  const s = sohraneniya();
  const m = s.tochki.find((t) => t.id === id);
  let data;
  try {
    if (!m) throw new Error('нет точки');
    data = chitatTochku(store, id, etazh());
  } catch (error) {
    setToast('ТОЧКА НЕ ЧИТАЕТСЯ', 2, 'otvet');
    return;
  }
  primenit(m, data, 'avto');
}

/* Загрузить свой слот n (кнопка в паузе и на экране смерти). */
export function zagruzitSlot(n) {
  let z;
  try {
    z = chitatSlot(store, n, etazh());
  } catch (error) {
    setToast(`СЛОТ ${n} НЕ ЧИТАЕТСЯ`, 2, 'otvet');
    return;
  }
  primenit(z.meta, z.dannye, 'slot');
}

/* Сохранить в свой слот n — из паузы. Оба сита кольца, как у автосохранений. */
export function sohranitSlot(n) {
  if (!S.world || !S.level.derevnya) return;
  const r = sohranitVSlot(store, n, S.world);
  if (r && r.slot) {
    pulse('derevnya-slot', { slot: n, prohod: r.prohod || 1 });
    setToast(`СОХРАНЕНО В СЛОТ ${n} · ${r.mesto.toUpperCase()}`, 2, 'otvet');
  } else if (r && r.otkaz) {
    setToast('СЕЙЧАС НЕ СОХРАНИТЬ: ЗДЕСЬ ОПАСНО — ОТОЙДИ ОТ ОГНЯ И СТРАЖИ', 3, 'otvet');
  } else {
    setToast(r && r.oshibka === 'mesto' ? 'НЕТ МЕСТА В БРАУЗЕРЕ' : 'СЛОТ НЕ ЗАПИСАН', 2.4, 'otvet');
  }
  /* Пауза открыта — перерисовать список, чтобы слот показал новую метку. */
  if (S.scene === 'pause') pauseScreen();
}

function primenit(m, data, otkuda) {
  const s = sohraneniya();
  startLevel(urovenDlya(etazh(), m.prohod, m.pamyat), { silent: true });
  try {
    vosstanovit(S.world, data);
  } catch (error) {
    console.warn(String(error && error.message || error));
    setToast('СОХРАНЕНИЕ ОТ ДРУГОЙ ВЕРСИИ ИГРЫ — НАЧАТО ЗАНОВО', 3);
    return;
  }
  posleZagruzki(s, S.world);
  sohrMir = S.world;
  /* Кольцо (src/kolco.js) у загруженного мира: оно уже нашло героя —
     вторая плашка «нашлось» про то, что было, не нужна. Точки — с нуля. */
  if (S.world.kolco && S.world.clock >= KOLCO.FOUND_AT) {
    S.world.kolco.found = true;
    takeRingQuest(S.world);
    if (S.ring) S.ring.nextAt = S.world.clock;
  }
  S.taktika = createTaktika();
  S.locked = null;
  S.picked = null;
  S.view = { x: S.world.player.x, y: S.world.player.y };
  renderer.invalidate();
  syncElementButtons();
  updateHud(true);
  syncTalk();
  /* Только сколько минут назад и какое прохождение — ничего о человеке. */
  pulse('derevnya-zagruzka', { nazadMin: Math.round((Date.now() - m.kogda) / 60000), prohod: m.prohod || 1, otkuda });
  setToast(`ЗАГРУЖЕНО: ${m.mesto.toUpperCase()}`, 2, 'otvet');
}

/* Последняя точка, с которой можно продолжить (первое меню v2,
   src/glavnoe/menyu.js): самая свежая из автосохранений и своих слотов. */
export function poslednyayaTochka() {
  if (!store || !S.level || !S.level.derevnya) return null;
  let luchshaya = null;
  try {
    for (const m of sohraneniya().tochki) {
      if (!luchshaya || (m.kogda || 0) > luchshaya.kogda) luchshaya = { vid: 'avto', id: m.id, kogda: m.kogda || 0, mesto: m.mesto || '' };
    }
    spisokSlotov(store, etazh()).forEach((m, i) => {
      if (m && (!luchshaya || (m.kogda || 0) > luchshaya.kogda)) luchshaya = { vid: 'slot', n: i + 1, kogda: m.kogda || 0, mesto: m.mesto || '' };
    });
  } catch (error) {
    console.warn('деревня: список сохранений не читается —', String(error && error.message || error));
    return null;
  }
  if (luchshaya) luchshaya.mesto = `${luchshaya.mesto}, ${skolkoNazad(Date.now() - luchshaya.kogda)}`.toUpperCase();
  return luchshaya;
}

export function prodolzhit(t) {
  if (!t) return;
  if (t.vid === 'slot') zagruzitSlot(t.n);
  else zagruzit(t.id);
}

/* «НОВАЯ ИГРА С НУЛЯ» — с вопросом: деревня забудет всё (п.29а). */
export function novayaIgra() {
  const e = etazh();
  if (!window.confirm('Новая игра с нуля?\n\nДеревня забудет всё: пройденные пути, любимые стихии и номер прохождения. Сохранения и свои слоты сотрутся.'
    + (e === 'derevnya2' ? '\nСтарая деревня (v1) и её сохранения останутся как были.' : ''))) return;
  zabytVsyo(store, e);
  /* Весь мешок «навсегда» этажа (src/pamyat/reestr.js): память деревни,
     придуманное прошлое v2, записная книжка — и их старые ключи. */
  steretNavsegda(store, e);
  /* И записи книги (п.41): «с нуля» — значит и связки ещё не открыты. */
  book.substances.clear();
  book.signatures.clear();
  book.observations.clear();
  if (book.otkrytiya) book.otkrytiya.clear();
  saveBook(book);
  steretSohraneniya(store, e);
  steretSloty(store, e);
  delete sohrPoEtazham[e];
  pulse('derevnya-novaya-igra', { etazh: e });
  startLevel(urovenDlya(e, 1, null), { silent: true });
}

ui.veilStats.addEventListener('click', (event) => {
  const b = event.target.closest && event.target.closest('button');
  if (!b) return;
  if (b.dataset.zagruzit) zagruzit(b.dataset.zagruzit);
  else if (b.dataset.slotZagruzit) zagruzitSlot(Number(b.dataset.slotZagruzit));
  else if (b.dataset.slotSohranit) sohranitSlot(Number(b.dataset.slotSohranit));
  else if (b.dataset.novaya) novayaIgra();
  else if (b.dataset.banka) vybratBanku(store, Number(b.dataset.prohod), b.dataset.banka, b);
});

/* =========================================================
   ИТОГ ПРОХОЖДЕНИЯ
   ========================================================= */

const PORYADOK = ['', 'ПЕРВОЕ', 'ВТОРОЕ', 'ТРЕТЬЕ', 'ЧЕТВЁРТОЕ', 'ПЯТОЕ', 'ШЕСТОЕ', 'СЕДЬМОЕ', 'ВОСЬМОЕ', 'ДЕВЯТОЕ', 'ДЕСЯТОЕ'];
const poryadkovoe = (n) => PORYADOK[n] || `${n}-Е`;
const PUT_SLOVAMI = { tiho: 'ты лез тихо, по крыше', gromko: 'ты шёл громко, через щиток', otvlech: 'ты отвлёк стражу пожаром' };
const RUK = (n) => (n === 1 ? 'ОДНА РУКА' : n === 2 ? 'ДВЕ РУКИ' : 'ТРИ РУКИ');

export function itogDerevni() {
  const e = etazh();
  const v2 = e === 'derevnya2';
  const itog = itogProhoda(S.world);
  const prohod = S.level.prohod || 1;
  const novaya = zapomnit({ ...chitatPamyat(store, e), prohod }, itog, S.world.time);
  const zapisano = zapisatPamyat(store, novaya, e);
  /* Путь и дела — призраку следующих двух прохождений (src/glavnoe/banka.js). */
  if (v2) zapisatProshloe(store, S.world, prohod);
  /* Что ушло сбыту за прохождение — в ведомость (src/final/vedomost.js). */
  if (v2) zapisatSchet(store, S.world, prohod);
  navykiItog(store);
  /* Только этаж, путь, номер прохождения, стихия и секунды (свод, п.30). */
  pulse('derevnya-proydena', { etazh: e, put: itog.put || 'net', prohod, stihiya: itog.stihiya || 'net', sekund: Math.round(S.world.time) });
  const neznaet = v2 ? neizvestnye2(novaya) : neizvestnyePuti(novaya);
  /* 3-е прохождение v2 — финал: ведомость до боя, дальше сон (src/glavnoe/final.js). */
  if (v2 && prohod >= 3 && S.itogTretyego) { S.itogTretyego({ vremya: formatTime(S.world.time) }); return; }
  const zapomnila = [
    (v2 ? PUT_SLOVAMI2 : PUT_SLOVAMI)[itog.put],
    itog.stihiya ? `в следующий раз стража наденет ${SNARYAZHENIE[itog.stihiya]}` : '',
  ].filter(Boolean).join('; ');
  showVeil({
    tone: 'clear',
    kicker: `БАНКА У ТЕБЯ · ПРОХОЖДЕНИЕ ${prohod}`,
    title: (v2 ? PUTI2 : PUTI)[itog.put] || 'БАНКА ВЫНЕСЕНА',
    text: (zapomnila ? `Деревня запомнила: ${zapomnila}. ` : '')
      + (v2
        ? (neznaet.length ? `Входов в башню, которых она ещё не знает: ${neznaet.length}.` : 'Оба входа в башню она уже знает.')
        : neznaet.length
          ? `Путей, которых она ещё не знает: ${neznaet.length}. Тем, что знает, пройти труднее.`
          : 'Все три пути она уже знает и ждёт на каждом. Ищи своё: ключ Сани, другая сторона щитка, смеси.')
      + (zapisano ? '' : ' Этот браузер память не хранит — следующее прохождение начнётся как первое.'),
    stats: `<span>ВРЕМЯ ${formatTime(S.world.time)} · ПОПЫТОК ${S.attempts}</span>`
      + `<span>ДАЛЬШЕ: ${RUK(rukDlya(prohod + 1))}${prohod + 1 < 3 ? ' · КАМЕНЬ ДАЁТ ЕЩЁ ОДНУ' : ''}</span>`
      + (v2 ? knopkiBanki(prohod) : ''),
    action: `${poryadkovoe(prohod + 1)} ПРОХОЖДЕНИЕ`,
    second: 'НОВАЯ ИГРА С НУЛЯ',
  });
}

/* Кнопка «N-Е ПРОХОЖДЕНИЕ»: деревня, готовая ко всему, что уже было. */
export function sleduyushcheeProhozhdenie() {
  const e = etazh();
  /* После 3-го v2 — не 4-е прохождение, а сон Верховного (финал). */
  if (tretyeV2() && S.voytiVSon) { S.voytiVSon(); return; }
  const p = chitatPamyat(store, e);
  const prohod = store ? p.prohod : (S.level.prohod || 1) + 1;
  startLevel(urovenDlya(e, prohod, store ? p : null), { silent: true });
}

/* Титры рассказчика после выноса банки (src/rasskazchik/vid.js): их кнопка
   «ВТОРОЕ ПРОХОЖДЕНИЕ» ведёт туда же, куда кнопка экрана итога. */
/* После 3-го — кнопка титров только снимает их: под ними ведомость сбыта. */
const tretyeV2 = () => etazh() === 'derevnya2' && (S.level.prohod || 1) >= 3;
podklyuchitVtoroe(() => { if (!tretyeV2()) sleduyushcheeProhozhdenie(); });

/* Договор принят (src/glavnoe/dogovor.js): сохранения и слоты деревни v2 — от
   другого мира, стираются вместе с кэшем списка. */
export function zabytSohraneniya2() {
  steretSohraneniya(store, 'derevnya2');
  steretSloty(store, 'derevnya2');
  delete sohrPoEtazham.derevnya2;
}
