/*
 * ПЕРВОЕ МЕНЮ ДЕРЕВНИ v2 (слова Сергея 22.10: «при старте игры нужно
 * нормальное первое меню; кнопки — первое прохождение, второе или третье»).
 *
 * Перед письмом: название, ПРОДОЛЖИТЬ (если есть сохранение), ПЕРВОЕ /
 * ВТОРОЕ / ТРЕТЬЕ ПРОХОЖДЕНИЕ (под каждым — сколько рук, то есть какие
 * связки), звук. Выбор → уровень с прошлым (src/derevnya2/menyu.js:
 * настоящее и, если надо, придуманное — молча) → письмо → ВЗЯТЬ КЛЮЧИ.
 *
 * Сцена 'menu': мир стоит (кадр рисует, как в паузе). Кнопка письма
 * (#veilAction) в этой сцене скрыта; если её всё же нажать (Enter, проверки
 * старого вида) — это «по умолчанию»: настоящее следующее прохождение и
 * сразу в игру, ровно как было до меню.
 */

import { pulse } from '../pulse.js';
import { createWorld } from '../world.js';
import { createScore } from '../score.js';
import { hranilishche } from '../derevnya/prohody.js';
import { urovenProhoda, sleduyushcheeNastoyashchee, PROHODOV_V_MENYU } from '../derevnya2/menyu.js';
import { kodEtazha } from './kod-etazha.js';
import { renderer, audio, ui } from './osnova.js';
import { S } from './sostoyanie.js';
import { hideVeil, syncElementButtons } from './ekran.js';
import { callScreen, startLevel } from './etazh.js';
import { updateHud } from './hud.js';
import { toggleMute } from './kadr.js';
import { poslednyayaTochka, prodolzhit } from './derevnya.js';
/* Финал: окошко «Облмагсбыта» (ключ-договор) и след конца в меню. */
import { otkrytDogovor } from './dogovor.js';
import { sledFinala } from '../final/memoriya.js';
import { OKNO, MENYU_POSLE } from '../final/stroki.js';

const store = hranilishche();
const RUKI = ['', '1 РУКА — ОДНА СТИХИЯ ЗА РАЗ', '2 РУКИ — СВЯЗКИ ИЗ ДВУХ', '3 РУКИ — ТРОЙНЫЕ СВЯЗКИ'];
const NAZVANIE = ['', 'ПЕРВОЕ', 'ВТОРОЕ', 'ТРЕТЬЕ'];

let box = null;

function knopka(cls, tekst, pod, pri) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = cls;
  const t = document.createElement('b');
  t.textContent = tekst;
  b.append(t);
  if (pod) { const s = document.createElement('span'); s.textContent = pod; b.append(s); }
  b.addEventListener('click', (e) => { audio.unlock(); audio.sfx('ui'); pri(); e.currentTarget?.blur?.(); });
  return b;
}

/* Меню нужно один раз на загрузку страницы и только во второй деревне. */
export function menyuNuzhno() {
  return Boolean(S.level && S.level.derevnya2 && !S.menyuProydeno);
}

export function pokazatMenyu() {
  box = box || document.getElementById('menyu');
  if (!box) return false;
  S.scene = 'menu';
  hideVeil();
  const spisok = document.getElementById('menyuKnopki');
  spisok.replaceChildren();
  const tochka = poslednyayaTochka();
  if (tochka) spisok.append(knopka('menyu-knopka menyu-glavnaya', 'ПРОДОЛЖИТЬ', `${tochka.mesto}`, () => { S.menyuProydeno = true; box.hidden = true; zastavkaVkl(false); prodolzhit(tochka); }));
  const sled = sleduyushcheeNastoyashchee(store);
  /* Один вход (разбор Fable 27.11, п.2): новичку — одна кнопка ИГРАТЬ, а не
     выбор из трёх прохождений; второе и третье появляются, когда первое
     пройдено (выбрать можно только уже открытые — до настоящего следующего). */
  if (sled <= 1) {
    const b = knopka(`menyu-knopka${tochka ? '' : ' menyu-glavnaya'}`, tochka ? 'ИГРАТЬ С НАЧАЛА' : 'ИГРАТЬ', '', () => vybrat(1));
    b.dataset.prohod = '1';
    spisok.append(b);
  } else {
    for (let n = 1; n <= Math.min(sled, PROHODOV_V_MENYU); n += 1) {
      const b = knopka(`menyu-knopka${!tochka && n === sled ? ' menyu-glavnaya' : ''}`, `${NAZVANIE[n]} ПРОХОЖДЕНИЕ`, RUKI[n], () => vybrat(n));
      b.dataset.prohod = String(n);
      spisok.append(b);
    }
  }
  const zvuk = knopka('menyu-knopka menyu-zvuk', audio.isMuted() ? 'ЗВУК ВЫКЛ' : 'ЗВУК ВКЛ', '', () => { toggleMute(); zvuk.children[0].textContent = audio.isMuted() ? 'ЗВУК ВЫКЛ' : 'ЗВУК ВКЛ'; });
  zvuk.dataset.zvuk = '1';
  /* Ключ-договор (этап 17): окошко сбыта — рядом со звуком, одним рядом. */
  const dogovor = knopka('menyu-knopka menyu-zvuk', OKNO.knopka, '', () => otkrytDogovor(store, () => vMenyu()));
  dogovor.dataset.dogovor = '1';
  const ryad = document.createElement('div');
  ryad.className = 'menyu-ryad';
  const finalSled = strokaFinala();
  /* Договор сбыта (номер с чужой квитанции или своей) — с первого пройденного
     прохождения; новичку это второй экран решений до игры (Fable п.2). */
  if (finalSled || sled > 1) ryad.append(zvuk, dogovor); else ryad.append(zvuk);
  if (finalSled) { const p = document.createElement('span'); p.className = 'menyu-final'; p.textContent = finalSled; spisok.append(p); }
  spisok.append(ryad);
  box.hidden = false;
  zastavkaVkl(true);
  return true;
}

/*
 * ЗАСТАВКА (слова Сергея 22.10: «заставка для меню — да, нужна»): за меню
 * — живая деревня, камера медленно плывёт по ней (world.zastavka →
 * src/view3d/kamera/zastavka.js), название и кнопки проявляются (style.css,
 * .menyu). Кнопки нажимаются с первого кадра; первое же касание или
 * клавиша гасят проявление — меню целиком сразу (menyu-srazu). Игровые
 * кнопки под меню спрятаны (body.is-menyu), «НА САЙТ» — на месте.
 */
function srazu() { if (box) box.classList.add('menyu-srazu'); }
function zastavkaVkl(on) {
  if (S.world) S.world.zastavka = on;
  document.body.classList.toggle('is-menyu', on);
  if (on) {
    box.classList.remove('menyu-srazu');
    window.addEventListener('pointerdown', srazu, { once: true, capture: true });
    window.addEventListener('keydown', srazu, { once: true, capture: true });
  } else if (box) box.classList.add('menyu-srazu');
}

/* Выбор прохождения n: уровень с прошлым → письмо. */
export function vybrat(n, { srazu = false } = {}) {
  const { level, vydumano } = urovenProhoda(store, n);
  S.menyuProydeno = true;
  if (box) box.hidden = true;
  /* Облёт кончается выбором: новый мир — без заставки, кадр на герое. */
  zastavkaVkl(false);
  /* Только номер и сколько придумано — ничего о человеке (свод п.30). */
  pulse('menyu-prohozhdenie', { prohod: n, vydumano });
  S.level = level;
  S.levelCode = kodEtazha(level);
  if (srazu) { startLevel(level); return; }
  S.world = createWorld(level);
  S.score = createScore(level, 0);
  syncElementButtons();
  S.view = { x: S.world.player.x, y: S.world.player.y };
  renderer.invalidate();
  updateHud(true);
  callScreen();
}

/* След финала (src/final/memoriya.js) — строкой над кнопками. */
function strokaFinala() {
  const f = sledFinala(store);
  if (!f.konec) return '';
  if (f.konec === 'otdat') return MENYU_POSLE.otdat[f.otdal] || '';
  if (f.konec === 'seans') return MENYU_POSLE.seans(f.seansov);
  return MENYU_POSLE[f.konec] || '';
}

/* Снова меню (после финала и после договора): уровень настоящего следующего
   прохождения за меню, заставка. */
export function vMenyu() {
  const { level } = urovenProhoda(store, sleduyushcheeNastoyashchee(store));
  S.level = level;
  S.levelCode = kodEtazha(level);
  S.world = createWorld(level);
  S.score = createScore(level, 0);
  S.view = { x: S.world.player.x, y: S.world.player.y };
  S.menyuProydeno = false;
  syncElementButtons();
  renderer.invalidate();
  updateHud(true);
  pokazatMenyu();
}

/* Крючок для экрана письма (src/glavnoe/etazh.js, callScreen). */
S.pervoeMenyu = () => menyuNuzhno() && pokazatMenyu();

/* #veilAction в сцене меню: настоящее следующее — и сразу в игру. */
export function menyuPoUmolchaniyu() {
  vybrat(sleduyushcheeNastoyashchee(store), { srazu: true });
}
