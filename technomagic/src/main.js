/*
 * ТЕХНОМАГИЯ — сборка игры.
 *
 * Здесь живёт то, что связывает остальное: цикл кадра, камера, прицел,
 * экраны между попытками и перезапуск. Правил боя тут нет — они в
 * world.js, поведения врагов нет — оно в ai.js.
 *
 * С 06.10 разрезан на маленькие файлы в src/glavnoe/ (переносом, без
 * правок поведения): здесь осталась только точка входа — выбор этажа
 * из адреса, выход с вопросом и первый запуск.
 */

/* Первым: замок двух вкладок (src/vkladki.js) должен встать раньше любого
   писателя в localStorage — журнал тестера разбирается при загрузке. */
import './vkladki.js';
import './levels.js';
import './systemic-room.js';
import { kodEtazha } from './glavnoe/kod-etazha.js';
import { createWorld } from './world.js';
import './aim.js';
import './render.js';
import './input.js';
import './audio.js';
import { createScore } from './score.js';
import './vendor/khimiya@1.4.1/magic.js';
import './challenge.js';
import './book.js';
import './icons.js';
import './pulse.js';
import './vendor/khimiya@1.4.1/trace.js';
import './showcase.js';
import { loadArt } from './art.js';
import './operation.js';
import './observations.js';
import { pickEntry, entryLevel, pickRedaktor, pickSrazu } from './entry.js';
/* Физика объектов (Rapier, 4.4 МБ) — только этажу с объектами (?svecha). */
import { zagruzitRapier, nuzhenRapier } from './obekty/rapier.js';
import './lestnica.js';
import './kolco.js';
import './hints.js';
import './znamya.js';
import './treker.js';
import './view3d/vid-zaklinaniy.js';
import './nuzhda.js';
import './view3d/igra.js';
import './view3d/vvod.js';
import './vidimost.js';
import './vendor/stels-ii@1.0.0/alarm.js';
import './zhiteli.js';
/* Журнал партии (06.10, п.3.12): пишется каждый кадр, файлом уходит в
   «Загрузки» при выходе «НА САЙТ» и по кнопке ЖУРНАЛ в книге. */
import { journalNote, downloadJournal } from './zhurnal.js';
import './zhiteli-vid.js';

/* Части бывшего main.js. Внешние модули выше перечислены все и в прежнем
   порядке — так они вычисляются в том же порядке, что до разрезки.
   Обвязка кнопок и вход снаружи — последними: они навешиваются при
   загрузке, как раньше шли после всех объявлений. */
import { renderer, audio, ui } from './glavnoe/osnova.js';
import { S } from './glavnoe/sostoyanie.js';
import { levelFromHash, syncElementButtons } from './glavnoe/ekran.js';
import { callScreen, startLevel } from './glavnoe/etazh.js';
import { updateHud } from './glavnoe/hud.js';
import { journal } from './glavnoe/sobytiya.js';
import { frame, resize } from './glavnoe/kadr.js';
import './glavnoe/knopki.js';
/* Финал деревни v2: ведомость, сон Верховного, «Мемория», квитанция (этапы 12, 17). */
import './glavnoe/final.js';
import './glavnoe/naruzhu.js';
import { sohraneniyaEst } from './glavnoe/derevnya.js';
/* Пульт «Лаборатории» (?laboratoriya): кнопки стихий по всем ячейкам. */
import './glavnoe/laboratoriya.js';
/* Журнал теста (27.10): что видит и делает человек вне мира, и режим
   ?tester — журнал в хранилище, карточка «Скинь Серёже», баннер. */
import { postavitSled } from './glavnoe/zhurnal-sled.js';
import { TESTER, testerVyhod, postavitTester } from './glavnoe/tester.js';

/*
 * Отдельный вход словом в адресе (src/entry.js): `?lestnica` — «Башня»,
 * `?pesochnitsa` — «Пять стихий». Он главнее кода в хэше: `#lestnica`
 * — не код этажа, и разбирать его как код значило бы показать «КОД НЕ
 * ОТКРЫЛСЯ» человеку, которому дали правильную ссылку.
 */
const entry = pickEntry(location.search, location.hash);
/* Редактор уровней (?redaktor, src/redaktor/): своя страница поверх
   игры, грузится только по слову. ?iz-redaktora — игра этажа из него. */
const rezhim = pickRedaktor(location.search, location.hash);
if (entry) {
  S.level = entryLevel(entry);
  S.custom = true;
} else {
  const fromHash = levelFromHash();
  if (fromHash) { S.level = fromHash; S.custom = true; }
}

/* Картинки art/ рисует только плоский вид (render.js). Изометрия их не
   зовёт ни разу — в «Башне» это было 26 запросов и 197 КБ впустую на
   каждом телефоне (отзыв 04.10, п.3; замер — NEXT-WORK, 05.10). */
if (!renderer.iso) loadArt();

/*
 * ВЫХОД С НАЧАТОЙ ПАРТИИ СПРАШИВАЕТ
 * =========================================================
 * Кнопка «НА САЙТ» висит поверх игрового поля, то есть под большим
 * пальцем, и уводит со страницы одним касанием. Владелец так уже потерял
 * партию в другой нашей игре — вышел мимоходом, и прогресс исчез молча.
 *
 * Спрашиваем только при идущей партии: на заставке, после смерти и на
 * зачищенном этаже терять нечего, и лишний вопрос там — помеха.
 *
 * Оба исхода обязаны работать: «отмена» удерживает адрес (для этого
 * `preventDefault` стоит ДО вопроса, а не после), «выйти» уводит. Проверка,
 * знающая только один исход, зелёная на сломанном.
 */
function партияИдёт() {
  return (S.scene === 'play' || S.scene === 'pause') && S.world && S.world.state === 'play';
}

const выход = document.querySelector('.game-home-menu');
/* Этаж из редактора: дверь ведёт обратно в редактор (оттуда — «НА САЙТ»,
   второе касание, п.29б), и вопрос называет ту же цену. */
if (выход && rezhim === 'iz-redaktora') {
  выход.textContent = 'В РЕДАКТОР';
  выход.href = `${location.pathname}?redaktor${location.hash}`;
  выход.addEventListener('click', (event) => {
    if (!партияИдёт()) return;
    event.preventDefault();
    if (window.confirm('Вернуться в редактор?\n\nКарта ждёт там, как была. Эта попытка начнётся заново.')) window.location.href = выход.href;
  });
} else if (выход) {
  выход.addEventListener('click', (event) => {
    /* Режим теста: и без партии уходим через карточку — журнал Серёже. */
    if (TESTER && !партияИдёт()) { event.preventDefault(); testerVyhod(выход.href); return; }
    if (!партияИдёт()) return;
    event.preventDefault();
    /* Деревня сохраняется сама (src/derevnya/sohranenie.js): раз в 2 минуты
       и у площади, моста, башни — вопрос говорит это, а не «начнётся заново». */
    const tekst = S.level && S.level.derevnya
      ? (sohraneniyaEst()
        ? 'Выйти на сайт?\n\nПрогресс деревни сохраняется в этом браузере: раз в 2 минуты и у площади, моста, башни. Вернёшься — загрузишь из паузы (последние ~30 минут).\nДеревня помнит и пройденные прохождения.\nЖурнал партии скачается в Загрузки.'
        : 'Выйти на сайт?\n\nСохранения недоступны в этом режиме браузера: вернёшься — и партия начнётся заново.\nЖурнал партии скачается в Загрузки.')
      : 'Выйти на сайт?\n\nСохранений внутри партии пока нет: вернёшься — и она начнётся заново.\nЭтот браузер запомнит книгу заклинаний и рекорды (в режиме инкогнито — нет).\nЖурнал партии скачается в Загрузки.';
    if (window.confirm(tekst)) {
      if (testerVyhod(выход.href)) return;
      /* Журнал — в том же нажатии, пока у страницы есть право на
         загрузку; уход — чуть позже, чтобы загрузка успела начаться. */
      journalNote(journal, S.world, 'vyhod');
      const saved = downloadJournal(journal);
      setTimeout(() => { window.location.href = выход.href; }, saved ? 400 : 0);
    }
  });
}

/* Журнал теста не имеет права уронить игру: сбой — громко в консоль (п.7р). */
if (rezhim !== 'redaktor') {
  try { postavitSled(); } catch (error) { console.warn('журнал теста: оболочка не встала', error); }
  try { postavitTester(); } catch (error) { console.warn('режим тестера не встал', error); }
}

if (rezhim === 'redaktor') {
  /* Игра не стартует вовсе: ни мира, ни кадра, ни звука. */
  const { zapustitRedaktor } = await import('./redaktor/ekran.js');
  zapustitRedaktor();
} else {
  resize();
  S.levelCode = kodEtazha(S.level);
  /* createWorld синхронный, Rapier — нет: этаж с объектами ждёт его здесь,
     до первого мира. Остальные этажи файл физики не грузят вовсе. */
  if (nuzhenRapier(S.level)) await zagruzitRapier();
  S.world = createWorld(S.level);
  S.score = createScore(S.level, 0);
  syncElementButtons();
  S.view = { x: S.world.player.x, y: S.world.player.y };
  updateHud(true);
  /* С плитки хаба (?srazu) — сразу партия, без письма и меню (src/entry.js). */
  if (pickSrazu(location.search, location.hash)) startLevel(S.level);
  else callScreen();
  ui.mute.dataset.off = audio.isMuted() ? '1' : '0';
  ui.mute.textContent = audio.isMuted() ? 'ЗВУК ВЫКЛ' : 'ЗВУК ВКЛ';
  requestAnimationFrame(frame);
}

/*
 * СЪЁМОЧНЫЙ АДРЕС: ?scena — сцена витрины стартует сама, без рук.
 * Снимающему не нужно знать пульт: открыл адрес — идёт бой для петли
 * (подход → заряд → разряд → остаточное электричество, ~4.5 с).
 * Сама глушит звук: съёмочный адрес обязан молчать без отдельного
 * параметра (снимающий всё равно дублирует это ключом браузера).
 * Проверка, что режим включился, — не «страница открылась», а признак
 * в состоянии: у window.technomagic.scena() есть поле «этап».
 */
if (/(^|[?&#])(scena|сцена)([=&#]|$)/i.test(`${location.search}${location.hash}`)) {
  audio.setMuted(true);
  const съёмка = window.technomagic.showcase({ width: 960, height: 540 });
  window.technomagic.scena = () => съёмка.state();
}
