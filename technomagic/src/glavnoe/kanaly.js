/*
 * ТЕХНОМАГИЯ — НИЖНЯЯ СТРОКА: ОДНО МЕСТО, ОДИН ТЕКСТ (отзыв Сергея 27.10:
 * «интерфейс и тексты — кошмар»; правило на всю игру —
 * docs/INTERFEYS-PRAVILA.md).
 *
 * Внизу по центру над панелью — одно место на три канала. До 27.10 строка
 * рассказчика и тост стояли друг над другом, а тост ещё и ложился на
 * кнопки: на кадре Сергея было четыре текста в середине экрана сразу.
 *
 *   1 РАССКАЗЧИК  свой элемент (src/rasskazchik/vid.js), то же место.
 *                 Главный: пока он говорит, строка тоста спрятана, а то,
 *                 что пришло, ждёт.
 *   2 ПОДСКАЗКА   'podskazka' — что делать сейчас («← — ОГОНЬ…»);
 *                 'otvet' — ответ на нажатие игрока («СОХРАНЕНО», «ПРОЩЕ:
 *                 ВКЛ»); 'zapiska' — шаг задания словами жителя, один раз.
 *                 Перебивают событие (оно уходит в очередь первым); в
 *                 очереди ждут по порядку, не больше STROKA.ochered, без
 *                 повторов (одна и та же подсказка — один раз).
 *   3 СОБЫТИЕ     'sobytie' — что случилось в мире («СОЛОМА ЗАНЯЛАСЬ»).
 *                 Ждёт подсказку и рассказчика. Сливаются: пришло новое,
 *                 пока видно событие, — строка «А · Б» (не больше
 *                 STROKA.slivat частей и STROKA.dlina знаков; не влезло —
 *                 следующим в очередь, а не выброшено); то же самое ещё раз
 *                 — только продлевается. В очереди не больше STROKA.ochered;
 *                 ждало дольше своего срока и ещё STROKA.zhdatSobytie
 *                 секунд — уже не новость, выбрасывается.
 *   4 ГОЛОС       'golos' — голос навыка «ОГОНЬ: …» (этап 15). Только в
 *                 свободную строку; не ждёт и не возвращается в очередь.
 *
 * S.toastTimer — сколько осталось видимой строке (его читают проверки и
 * «Проще»). Часы — кадра (dt), в паузе тоже идут: ответ на нажатие в
 * паузе должен погаснуть.
 *
 * Рассказчик мешает только в игре и в падении перед откатом ('play',
 * 'dying'): в паузе его строка стоит под занавесом, а ответ на нажатие в
 * паузе нужен сразу.
 *
 * ПОЛОМКА ДЛЯ ПРОВЕРКИ: STROKA.polomka = true — всё показывается сразу,
 * поверх рассказчика и друг друга (как до 27.10); tests/ui-stroka.mjs
 * обязан покраснеть.
 *
 * НАХОДКА (второй круг 27.10, кадр полёта: «ДОСТИЖЕНИЕ / ПЕРВАЯ ИСКРА»
 * крупно по центру одновременно со строкой рассказчика и подсказкой) —
 * #found сверху по центру. Своё место, но не своё время: находка и нижняя
 * строка на экране вместе не бывают.
 *   * Находка ждёт, пока нижняя строка занята: говорит рассказчик или виден
 *     тост (кроме ответа на нажатие). Важная (знамя навыка, посох, главный
 *     квест, кольцо — vazhnaya) ждёт до NAHODKA.zhdatVazhnuyu с, прочая
 *     (вещество, заклинание, наблюдение) — NAHODKA.zhdat с, потом это уже
 *     не новость: она и так записана в книгу.
 *   * Пока видна находка, подсказка и событие ждут; ответ на нажатие — нет.
 *   * Заговорил рассказчик — находка уступает: недосказанное (дольше
 *     0,8 с) встаёт в очередь первым.
 *   * Достижения сюда не ходят: они — событие нижней строки и точка на
 *     КНИГЕ (src/glavnoe/dostizheniya.js).
 * ПОЛОМКА ДЛЯ ПРОВЕРКИ: NAHODKA.polomka = true — находка сразу и поверх
 * (как до второго круга); tests/ui-stroka.mjs, проверка 6, обязана
 * покраснеть.
 */

import { ui } from './osnova.js';
import { S } from './sostoyanie.js';
import { dolshe } from '../vvod/proshe.js';
import { rasskazchikGovorit } from '../rasskazchik/podklyuchenie.js';

/* Выключатель срочной подсказки (контроль теста: false — как было, подсказка ждёт за тостом). */
export const SROCHNO = { on: true };
export const STROKA = { dlina: 72, slivat: 2, ochered: 3, zhdatSobytie: 3, zhdatPodskazka: 20, polomka: false };
/* Меньше — важнее: ответ на нажатие, записка задания, подсказка, событие.
   Достижение (второй круг 27.10) — событие, но ждёт до STROKA.zhdatPodskazka
   (20 с), а не свой срок + 3 с, и не сливается с другими событиями. */
const VAZHNOST = { otvet: 1, zapiska: 2, podskazka: 3, sobytie: 4, dostizhenie: 4, golos: 5 };
/* ГОЛОС НАВЫКА (этап 15, src/rasskazchik/golosa-podklyuchenie.js) — последний
   по важности: встаёт только в свободную строку, в очередь не идёт, любой
   другой текст его снимает, а заговоривший рассказчик — гасит без возврата. */
const GOLOS = 'golos';

/* { text, kanal, chasti, sek, t } — то, что на экране, и то, что ждёт. */
let tek = null;
const zhdutPodskazki = [];
const zhdutSobytiya = [];
let chasy = 0;

const vazhnost = (kanal) => VAZHNOST[kanal] || VAZHNOST.sobytie;
const podskazka = (kanal) => vazhnost(kanal) < VAZHNOST.sobytie;
const zanyato = () => !STROKA.polomka && (S.scene === 'play' || S.scene === 'dying') && rasskazchikGovorit();
const vidno = () => Boolean(tek) && !ui.toast.hidden && S.toastTimer > 0;

/* ---------- находка (#found) ---------- */
export const NAHODKA = { zhdat: 8, zhdatVazhnuyu: 20, ochered: 4, polomka: false };
let nahTek = null;
const zhdutNahodki = [];
const nahVidno = () => Boolean(nahTek) && ui.found && !ui.found.hidden && S.foundTimer > 0;
/* Строка уступает находке: всё, кроме ответа на нажатие. */
const ustupaet = (kanal) => !STROKA.polomka && !NAHODKA.polomka && kanal !== 'otvet' && nahVidno();

/* Подписи без точки в конце (правило Сергея 23.10). */
const bezTochki = (s) => String(s || '').replace(/([^.])\.\s*$/, '$1');
function pokazatNahodku(z) {
  nahTek = z;
  const f = ui.found;
  /* Знамя навыка (znamya.js): крупное «ТЫ УЗНАЛ НОВЫЙ НАВЫК» и короче. */
  f.dataset.big = z.big ? '1' : '0';
  ui.foundKicker.textContent = bezTochki(z.kicker);
  ui.foundName.textContent = bezTochki(z.name);
  ui.foundName.style.color = z.colour;
  ui.foundNote.textContent = bezTochki(z.note);
  ui.foundNote.hidden = !z.note;
  f.hidden = false;
  /* Пересборка анимации: без неё вторая находка подряд не «щёлкает». */
  f.style.animation = 'none';
  void f.offsetWidth;
  f.style.animation = '';
  S.foundTimer = z.sek;
}
/* Убрать находку и её очередь (откат кольца: плашка про отменённое будущее). */
export function sbrositNahodki() {
  zhdutNahodki.length = 0;
  spryatatNahodku();
}
function spryatatNahodku() {
  if (ui.found) ui.found.hidden = true;
  S.foundTimer = 0;
  nahTek = null;
}
/* Свободно ли место находки по времени: рассказчик молчит, строка пуста
   (или там ответ на нажатие). */
/* Окно камеры (тюрьма, src/glavnoe/tyurma.js) — находка ждёт: «новый навык»
   ложился поверх срока и кнопок, текст камеры не читался (приёмка 04.12). */
const kameraOtkryta = () => Boolean(ui.tyurmaPanel && !ui.tyurmaPanel.hidden);
const nahodkeMozhno = () => NAHODKA.polomka || (!zanyato() && !kameraOtkryta() && !(vidno() && tek.kanal !== 'otvet'));

/*
 * Находка: { kicker, name, note, colour, big, sek, vazhnaya }. Видна сразу,
 * если место свободно; иначе ждёт (важная — первой).
 */
export function nahodka(z) {
  if (!ui.found) return;
  const n = { ...z, sek: z.sek || 2.6, t: chasy };
  if (NAHODKA.polomka || (!nahVidno() && nahodkeMozhno() && !zhdutNahodki.length)) { pokazatNahodku(n); return; }
  if (zhdutNahodki.some((q) => q.name === n.name && q.kicker === n.kicker)) return;
  if (n.vazhnaya) zhdutNahodki.splice(zhdutNahodki.filter((q) => q.vazhnaya).length, 0, n);
  else zhdutNahodki.push(n);
  while (zhdutNahodki.length > NAHODKA.ochered) zhdutNahodki.pop();
}

/* Кадр находки: срок, уступить рассказчику, очередь. Зовётся из kadrStroki. */
function kadrNahodki(dt) {
  if (S.foundTimer > 0) {
    S.foundTimer -= dt;
    if (S.foundTimer <= 0) spryatatNahodku();
  } else if (nahTek && ui.found && !ui.found.hidden) spryatatNahodku();
  if (!NAHODKA.polomka && nahVidno() && (zanyato() || kameraOtkryta())) {
    if (S.foundTimer > 0.8) zhdutNahodki.unshift({ ...nahTek, sek: S.foundTimer, t: chasy });
    spryatatNahodku();
  }
  for (let i = zhdutNahodki.length - 1; i >= 0; i -= 1) {
    const z = zhdutNahodki[i];
    if (chasy - z.t > (z.vazhnaya ? NAHODKA.zhdatVazhnuyu : NAHODKA.zhdat)) zhdutNahodki.splice(i, 1);
  }
  if (!nahVidno() && zhdutNahodki.length && nahodkeMozhno()) pokazatNahodku(zhdutNahodki.shift());
}

function pokazat(z) {
  tek = { ...z, chasti: z.chasti || [z.text] };
  ui.toast.textContent = tek.text;
  ui.toast.dataset.kanal = z.kanal === GOLOS ? GOLOS : (podskazka(z.kanal) ? 'podskazka' : 'sobytie');
  ui.toast.hidden = false;
  S.toastTimer = dolshe(S.proshe, z.sek);
}

/* Влить text в набор частей: true — влезло (или уже есть). */
function vlit(z, text, sek) {
  if (z.chasti.includes(text)) { z.sek = Math.max(z.sek, sek); return true; }
  const chasti = [...z.chasti, text];
  if (chasti.length > STROKA.slivat || chasti.join(' · ').length > STROKA.dlina) return false;
  z.chasti = chasti;
  z.text = chasti.join(' · ');
  z.sek = Math.max(z.sek, sek);
  return true;
}

function vOchered(z, vperyod = false) {
  if (podskazka(z.kanal)) {
    if (zhdutPodskazki.some((q) => q.text === z.text)) return;
    if (vperyod) zhdutPodskazki.unshift(z);
    else zhdutPodskazki.push(z);
    /* Важнее — раньше; равные — по порядку прихода. */
    zhdutPodskazki.sort((a, b) => vazhnost(a.kanal) - vazhnost(b.kanal));
    while (zhdutPodskazki.length > STROKA.ochered) zhdutPodskazki.pop();
    return;
  }
  /* То же событие уже ждёт или видно — второй раз не нужно. */
  if (zhdutSobytiya.some((q) => q.chasti.includes(z.text)) || (!vperyod && tek && tek.chasti.includes(z.text) && vidno())) return;
  const posledneye = zhdutSobytiya[zhdutSobytiya.length - 1];
  if (!vperyod && posledneye && posledneye.kanal === z.kanal && vlit(posledneye, z.text, z.sek)) return;
  if (vperyod) zhdutSobytiya.unshift(z);
  else zhdutSobytiya.push(z);
  while (zhdutSobytiya.length > STROKA.ochered) zhdutSobytiya.shift();
}

/*
 * Показать строку в нижнем месте. kanal: 'podskazka' | 'otvet' | 'zapiska' |
 * 'sobytie'. aktualno — правда ли строка ещё (подсказка «ПОДОЖГИ КУСТ» после
 * выстрела — ложь): ложная не показывается из очереди и гаснет с экрана.
 */
export function stroka(text, seconds = 2, kanal = 'sobytie', { aktualno = null, srochno = false } = {}) {
  if (!ui.toast || !text) return;
  /* Без точки в конце (правило Сергея 23.10): записка задания приходит
     предложением — «…Кто платит за откат — неизвестно.» */
  text = String(text).replace(/([^.])\.\s*$/, '$1');
  if (aktualno && !aktualno()) return;
  const z = { text, chasti: [text], sek: seconds, kanal, t: chasy, aktualno };
  if (STROKA.polomka) { pokazat(z); return; }
  /* Подсказка в момент нужды (19.12, альфа Д13): встаёт на место видимого события, а не за ним
     (у ворот «МАСЛО У ПОСТА» ждало за тостом «ВСЕ ПЯТЬ СТИХИЙ…» — слов не было видно).
     Событие уходит в очередь первым; рассказчика, находку и ответ на нажатие не вытесняет. */
  if (srochno && SROCHNO.on && !zanyato() && !nahVidno() && !(vidno() && tek.kanal === 'otvet')) {
    if (vidno() && tek.text === z.text) { S.toastTimer = Math.max(S.toastTimer, dolshe(S.proshe, seconds)); return; }
    if (vidno() && S.toastTimer > 0.8) vOchered({ ...tek, sek: S.toastTimer, t: chasy }, true);
    pokazat(z);
    return;
  }
  if (z.kanal === GOLOS) { if (strokaSvobodna()) pokazat(z); return; }
  if (zanyato() || ustupaet(z.kanal)) { vOchered(z); return; }
  if (!vidno() || tek.kanal === GOLOS) { pokazat(z); return; }
  if (!podskazka(z.kanal)) {
    /* Событие к видимому событию — слить; не влезло или видна подсказка — ждать. */
    if (!podskazka(tek.kanal) && tek.kanal === z.kanal && vlit(tek, text, seconds)) {
      if (ui.toast.textContent !== tek.text) ui.toast.textContent = tek.text;
      S.toastTimer = Math.max(S.toastTimer, dolshe(S.proshe, seconds));
      return;
    }
    vOchered(z);
    return;
  }
  /* Подсказка перебивает событие (оно — первым в очередь) и прежнюю
     подсказку; та же самая — только продлевается. */
  if (tek.text === z.text) { S.toastTimer = Math.max(S.toastTimer, dolshe(S.proshe, seconds)); return; }
  /* Видна подсказка важнее новой — новая ждёт. */
  if (podskazka(tek.kanal) && vazhnost(tek.kanal) < vazhnost(z.kanal)) { vOchered(z); return; }
  if (S.toastTimer > 0.8 && (!podskazka(tek.kanal) || vazhnost(tek.kanal) < VAZHNOST.podskazka)) vOchered({ ...tek, sek: S.toastTimer, t: chasy }, true);
  pokazat(z);
}

/* Убрать строку и очередь (новая попытка, смена этажа). */
export function sbrositStroku() {
  tek = null;
  zhdutPodskazki.length = 0;
  zhdutSobytiya.length = 0;
  S.toastTimer = 0;
  if (ui.toast) ui.toast.hidden = true;
  zhdutNahodki.length = 0;
  spryatatNahodku();
}

/* Кадр: срок видимой строки, рассказчик, очередь. Зовётся каждый кадр. */
export function kadrStroki(dt) {
  chasy += dt;
  if (!ui.toast) return;
  if (S.toastTimer > 0) {
    S.toastTimer -= dt;
    if (S.toastTimer <= 0) { ui.toast.hidden = true; tek = null; }
  }
  /* Подсказка устарела (сделал то, о чём она) — гаснет. */
  if (tek && tek.aktualno && !ui.toast.hidden && !tek.aktualno()) { ui.toast.hidden = true; S.toastTimer = 0; tek = null; }
  /* Заговорил рассказчик — строка уступает: недосказанное ждёт. */
  if (zanyato() && !ui.toast.hidden) {
    if (tek && tek.kanal !== GOLOS && S.toastTimer > 0.8) vOchered({ ...tek, sek: S.toastTimer, t: chasy }, true);
    ui.toast.hidden = true;
    S.toastTimer = 0;
    tek = null;
  }
  /* Устаревшее — не новость. */
  for (let i = zhdutPodskazki.length - 1; i >= 0; i -= 1) {
    const z = zhdutPodskazki[i];
    if (chasy - z.t > STROKA.zhdatPodskazka || (z.aktualno && !z.aktualno())) zhdutPodskazki.splice(i, 1);
  }
  for (let i = zhdutSobytiya.length - 1; i >= 0; i -= 1) {
    const z = zhdutSobytiya[i];
    if (chasy - z.t > (z.kanal === 'dostizhenie' ? STROKA.zhdatPodskazka : z.sek + STROKA.zhdatSobytie)) zhdutSobytiya.splice(i, 1);
  }
  /* Находка — первой: она короткая, а подсказка ждёт до 20 с. */
  kadrNahodki(dt);
  if (zanyato() || vidno()) return;
  if (ustupaet('podskazka')) {
    /* Видна находка — выйти может только ответ на нажатие. */
    const i = zhdutPodskazki.findIndex((z) => z.kanal === 'otvet');
    if (i >= 0) pokazat(zhdutPodskazki.splice(i, 1)[0]);
    return;
  }
  const sled = zhdutPodskazki.length ? zhdutPodskazki.shift() : zhdutSobytiya.shift();
  if (sled) pokazat(sled);
}

/* Снять ждущую подсказку из очереди (ещё не была на экране). true — снята. */
export function snyatIzOcheredi(text) {
  const i = zhdutPodskazki.findIndex((z) => z.text === text);
  if (i < 0) return false;
  zhdutPodskazki.splice(i, 1);
  return true;
}

/* Свободна ли строка: не говорит рассказчик, ничего не видно и не ждёт.
   Повторы подсказок (src/glavnoe/nachalo.js) встают только в свободную. */
export function strokaSvobodna() {
  return !zanyato() && !vidno() && !nahVidno() && !zhdutPodskazki.length && !zhdutSobytiya.length;
}

/* Для проверок: что на месте и что ждёт. */
export function sostoyanieStroki() {
  return {
    tek: tek ? { text: tek.text, kanal: tek.kanal } : null,
    zhdut: { podskazki: zhdutPodskazki.map((z) => z.text), sobytiya: zhdutSobytiya.map((z) => z.text) },
    zanyato: zanyato(),
    nahodka: nahVidno() ? { kicker: nahTek.kicker, name: nahTek.name } : null,
    zhdutNahodki: zhdutNahodki.map((z) => z.name),
  };
}
