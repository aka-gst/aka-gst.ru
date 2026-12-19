/*
 * ТЕХНОМАГИЯ — цикл кадра, камера, что лежит поверх холста, звук
 * вкл/выкл и размер холста (часть бывшего src/main.js).
 */

import { zhurnalKadr, zhurnalSobytiya } from './avtozhurnal.js';
import { habKadr } from './hab.js';
import { povtorPosleKadra } from '../komnata/povtor.js';
import { update } from '../world.js';
import { cycleTarget } from '../aim.js';
import { pulse } from '../pulse.js';
import { ladderTick } from '../lestnica.js';
import { ringTick } from '../kolco.js';
import { needNow } from '../nuzhda.js';
import { needVysota, vysotaHint } from '../nuzhda-vysota.js';
import { mehanikiKadr } from './mehaniki.js';
import { pageZoom } from '../view3d/vvod.js';
import { canvas, renderer, input, audio, ui } from './osnova.js';
import { S } from './sostoyanie.js';
import { hideVeil, setToast, markCharging, byTouch } from './ekran.js';
import { startLevel, ringBack, deathScreen, pauseScreen, zanovoMozhno } from './etazh.js';
import { isoInput, buildIntent } from './namerenie.js';
import { syncTalk, syncTracker, hideLog, toggleLog } from './razgovor.js';
import { hideTome, toggleTome } from './kniga.js';
import { statusKadr } from './status-geroya.js';
import { updateHud } from './hud.js';
import { drainEvents } from './sobytiya.js';
import { taktikaShag, taktikaVykl, posleTaktiki, TAKTIKA } from '../vvod/taktika.js';
import { mirDt } from '../vvod/proshe.js';
import { ocheredTap, ocheredPusk, ocheredShag, ocheredVid } from '../vvod/ochered.js';
import { SLOVA } from '../vvod/slova.js';
import { padKadr, taktikaKlavisha, syncUpravlenie } from './upravlenie.js';
import { derevnyaKadr } from './derevnya.js';
import { kartaEst, kartaKadr, pereklyuchitKartu } from './karta-mira.js';
import { perehvatSbrosa, kadrPaneli } from './panel.js';
import { sledKadr } from './zhurnal-sled.js';
import { kadrStroki } from './kanaly.js';

/* =========================================================
   КАДР
   ========================================================= */

let previous = performance.now();

/*
 * Кадр не имеет права убить игру.
 *
 * Пока планирование следующего кадра стояло последней строкой самого
 * кадра, любая ошибка внутри останавливала цикл навсегда: мир замирал,
 * кнопки переставали отвечать, и снаружи это выглядело как «игра просто не
 * двигается» — без единой строчки в консоли, потому что ошибка случалась
 * один раз и больше некому было её повторить.
 *
 * Теперь следующий кадр планируется всегда, а ошибка показывается игроку
 * и запоминается в window.technomagic.error. Сломанная игра должна об этом
 * говорить, а не молчать.
 */
export function frame(now) {
  requestAnimationFrame(frame);
  /* Автожурнал партии на локальном адресе (src/glavnoe/avtozhurnal.js). */
  try { zhurnalKadr(); } catch { /* журнал не роняет кадр */ }

  try {
    step(now);
  } catch (error) {
    if (!window.technomagic.error) {
      window.technomagic.error = error;
      setToast(`СБОЙ: ${String(error && error.message || error).slice(0, 60)}`, 6, 'otvet');
      console.error('кадр упал', error);
    }
  }
}

function step(now) {
  /* Не меньше нуля: первая метка кадра может прийти раньше performance.now()
     при загрузке — отрицательный шаг уводил часы мира назад (сохранения
     деревни считают по ним, src/derevnya/sohranenie.js). */
  const dt = Math.max(0, Math.min(0.05, (now - previous) / 1000));
  previous = now;

  resize();

  /*
   * На съёмке свой цикл игры молчит, но отрисовка работает. Останавливать
   * надо ход, а не рисование: холст очищается при любом изменении размера,
   * и остановленная отрисовка даёт пустой кадр вместо сцены.
   */
  if (S.shooting) {
    S.shooting.render();
    return;
  }

  const raw = input.read();
  isoInput(raw);
  /* Геймпад: особые нажатия (разговор, экраны, тактическая пауза) —
     src/glavnoe/upravlenie.js; обычные уже лежат в input как клавиши. */
  padKadr(raw);
  /* T и кнопка СТОП — тактическая пауза (src/vvod/taktika.js). */
  taktikaKlavisha();
  /* Esc и правая кнопка — сброс набранного, пока оно есть (src/glavnoe/panel.js). */
  perehvatSbrosa();
  kadrPaneli();
  /* Журнал теста: окна, нажатия впустую, кадры, ошибки (zhurnal-sled.js). */
  sledKadr(now);

  if (input.tookKey('KeyB')) toggleTome();
  /* Журнал заданий — только там, где есть жители (слой «г»). */
  if (input.tookKey('KeyL') && S.world && S.world.zhiteli && S.scene !== 'call') toggleLog();

  /* Tab перебирает цели: живых сначала, предметы следом. Без него до
     бочки с клавиатуры было не добраться — прицел держится за живого. */
  if (S.world && S.scene === 'play' && input.tookKey('Tab')) {
    S.picked = cycleTarget(S.world, S.picked || S.locked, S.world.player.angle);
    /* Выбор держится, пока мышь не сдвинулась после него (src/vvod/pricel-mysh.js). */
    S.pickedAt = performance.now();
    S.locked = S.picked;
    S.world.locked = S.picked;
  }

  if (input.tookKey('Escape') || input.tookKey('KeyP')) {
    if (S.logVisible) hideLog();
    else if (S.tomeVisible) hideTome();
    else if (S.scene === 'play') pauseScreen();
    else if (S.scene === 'pause') { hideVeil(); S.scene = 'play'; }
  }

  /* M — карта (отзыв 22.10, п.16) там, где она есть; звук — N (до 22.10
     звук был на M). */
  if (input.tookKey('KeyM') && kartaEst()) pereklyuchitKartu();
  if (input.tookKey('KeyN')) toggleMute();

  if (S.scene === 'play' && !S.tomeVisible && !S.logVisible && S.taktika.on && TAKTIKA.stoit) {
    /*
     * ТАКТИЧЕСКАЯ ПАУЗА: мир не шагает — стража и огонь стоят. Набор,
     * прицел и сброс работают (src/vvod/taktika.js); ПУСК — выпустить и
     * пустить время (выпуск — первым же кадром реального времени).
     */
    /* Касание поля в паузе — пункт очереди (src/vvod/ochered.js), а не
       ПУСК: мышиный клик по полю нажимает и «удар», его забираем. Монета
       взведена — тап её (coinIntent), как и раньше. */
    const tap = S.coinArmed ? null : input.tookTap();
    if (tap) {
      input.tookKey('Fire');
      const at = renderer.toWorld(tap.x, tap.y, S.lastView);
      ocheredOtvet(ocheredTap(S.taktika, S.world, at));
    }
    const intent = buildIntent(raw);
    S.journalIntent = intent;
    /* ПУСК с ношей в руках — «вылить/бросить туда»: пункт, время не идёт. */
    const nosha = ocheredPusk(S.taktika, S.world, intent);
    if (nosha) { intent.fired = false; ocheredOtvet(nosha); }
    if (intent.fired) taktikaVykl(S.taktika, S.world);
    else taktikaShag(S.taktika, S.world, intent);
    drainEvents();
    updateHud(false);
  } else if (S.scene === 'play' && !S.tomeVisible && !S.logVisible) {
    const intent = buildIntent(raw);
    S.journalIntent = intent;
    /* После тактической паузы: выпуск и заказанная монета. */
    /* Очередь указаний: ведёт героя, пока человек не взял управление. */
    const hod = ocheredShag(S.taktika, S.world, intent, raw, dt);
    if (hod === 'sbros') setToast(SLOVA.ocheredSbros, 1.8, 'otvet');
    posleTaktiki(S.taktika, S.world, intent, dt);
    /* «Проще» — мир медленнее (src/vvod/proshe.js); часы кадра те же. */
    const wdt = mirDt(S.proshe, dt);
    update(S.world, wdt, intent);
    /* Кольцо — до разбора событий: «нашлось» и «задание взято» разбирает
       тот же drainEvents (тост, счётчик). */
    if (S.ring) ringTick(S.ring, S.world, wdt);
    /* Деревня: автосохранение (оба сита кольца) и камень посоха. */
    if (S.level.derevnya) derevnyaKadr(wdt);
    /* Финал (src/glavnoe/final.js): сон Верховного и кадры квитанции. */
    if (S.finalKadr && (S.level.derevnya2 || S.level.son)) S.finalKadr(wdt);
    /* Статус героя у шкалы (закон UO, src/glavnoe/status-geroya.js). */
    statusKadr();
    /*
     * Плата за способ показывается сразу и на месте. До сих пор весь счёт
     * игрок видел только в конце этажа — то есть узнавал, что его ход
     * засчитан, через минуту после того, как перестал на него смотреть.
     */
    for (const award of S.score.feed(S.world.events)) {
      /* В «Лаборатории» очков нет: это опыт, а не бой. */
      if (S.level.laboratoriya) break;
      if (!award.x && !award.y) continue;
      S.world.marks.push({
        x: award.x,
        y: award.y - 14,
        text: `+${award.gain} ${award.reason}`,
        big: award.combo > 1,
        life: 1.1,
        max: 1.1,
      });
    }
    S.score.update(wdt);
    zhurnalSobytiya(S.world.events);
    drainEvents();
    /* Деревня-хаб: дверь места под ногами — переход (src/glavnoe/hab.js). */
    habKadr();

    /* «Застрял на ступени» — это отсутствие события, по событиям мира его
       не поймать: спрашиваем каждый кадр (lestnica.js, ladderTick). */
    if (S.level.ladder) {
      for (const [name, data] of ladderTick(S.meter, S.world)) pulse(name, data);

      /* Совет в момент нужды (слой «б»): стоишь в свете лампы у стража —
         «вода гасит лампу»; пост смотрит прямо на тебя — «монета». Один
         раз за попытку и только когда лестница молчит; без ответа уходит
         сам (guide.expire), ответ на действие — guide.feed в drainEvents. */
      S.guide.expire(S.world);
      const need = S.guide.step ? null : needNow(S.needs, S.world);
      if (need) {
        S.needs.shown.add(need);
        const said = S.guide.start(need, S.world);
        if (said) setToast(said, 5, 'podskazka');
      }
    }

    /* Высота (06.10, «Крыша», отзыв часть 7): «как через стену-то
       перелезть?», «как двигать бочку?», «присесть забыл» — по строке в
       момент нужды, один раз за попытку (src/nuzhda-vysota.js). */
    if (S.world.vertikal) {
      const want = needVysota(S.needs, S.world);
      if (want) {
        S.needs.shown.add(want);
        /* «Присесть» — правда, пока стоит в рост и не летит (ждёт в очереди
           за рассказчиком — может перестать быть правдой). */
        const p = S.world.player;
        setToast(vysotaHint(want, byTouch()), 3.6, 'podskazka', want === 'prisest' ? { aktualno: () => !p.crouch && !p.polyot } : {});
      }
    }

    /* Основные механики (27.10, src/mehaniki.js): по подсказке в момент
       нужды, один раз за прохождение, через очередь каналов. */
    mehanikiKadr();

    const alerted = S.world.enemies.filter((e) => e.alive && e.state === 'chase').length;
    audio.setIntensity(S.world.total ? alerted / S.world.total : 0);

    if (S.world.state === 'dead') {
      S.deathHold = 0.32;
      S.scene = 'dying';
    }

    updateHud(false);
  } else if (S.scene === 'dying') {
    update(S.world, dt, { moveX: 0, moveY: 0, aimAngle: null, attack: false });
    drainEvents();
    S.deathHold -= dt;
    if (S.deathHold <= 0 && !ringBack()) deathScreen();
  } else if (S.world && (S.scene !== 'call' || S.tomeVisible || S.logVisible)) {
    /* На паузе, в книге и после смерти мир не двигается, но кадр рисуем. */
    update(S.world, 0, { moveX: 0, moveY: 0, aimAngle: null, attack: false });
  }

  /* R перезапускает этаж откуда угодно, кроме экрана звонка. */
  const restart = input.tookKey('KeyR');
  /* Кольцо вот-вот вернёт: удар и пробел в эти 0.32 с не должны
     перезапустить этаж вместо отката (R — по-прежнему перезапуск). */
  const ringWillCatch = S.scene === 'dying' && S.ring && S.world.kolco && S.world.kolco.ready && S.world.deathCause !== 'banka';
  if (S.scene === 'dead' || S.scene === 'dying') {
    /* После смерти перезапускает всё, что под рукой: R, пробел, удар. */
    if (restart || (!ringWillCatch && (input.tookKey('Fire') || input.tookKey('Enter') || input.tookKey('Space')))) {
      startLevel(S.level, { silent: true });
    }
  } else if (restart && (S.scene === 'play' || S.scene === 'pause') && zanovoMozhno()) {
    startLevel(S.level, { silent: true });
  } else if (S.scene === 'call' && !S.tomeVisible
      && (input.tookKey('Fire') || input.tookKey('Enter') || input.tookKey('Space'))) {
    /* Стартовый экран тоже открывается тем, что под рукой. Единственный вход
       в игру не должен зависеть от одной кнопки: пока он от неё зависел,
       пропавший стиль этой кнопки означал, что игру нельзя начать вовсе. */
    ui.veilAction.click();
  }

  /* Разговор на экране (слой «г») — каждый кадр и в любой сцене, до
     отрисовки: подпись у героя и цель задания она читает из мира. */
  if (S.world) syncTalk();
  syncTracker(dt);

  if (S.world) {
    /* Камера смотрит чуть вперёд по прицелу и догоняет быстро: на этой
       скорости мягкое слежение отстаёт и игрок упирается в край кадра. */
    const player = S.world.player;
    const lead = 52;
    S.view.x += (player.x + Math.cos(player.angle) * lead - S.view.x) * Math.min(1, dt * 11);
    S.view.y += (player.y + Math.sin(player.angle) * lead - S.view.y) * Math.min(1, dt * 11);
    /* Что рисуют отрисовки: очередь указаний, как world.coinAim. */
    S.world.ochered = S.scene === 'play' ? ocheredVid(S.taktika, S.world) : null;
    renderer.setAvoid(overlayRects());
    /* Рамка клетки под мышью — только пока мышью целятся (input.js). */
    if (renderer.pointer) renderer.pointer(!raw.touch && raw.mouse.moved ? raw.mouse : null);
    S.lastView = renderer.draw(S.world, S.view);
    /* Кадр квитанции — сразу после отрисовки, пока буфер цел (src/final/kvitanciya.js). */
    if (S.poslOtrisovki) S.poslOtrisovki();
    /* «Комната»: запись кадров для повтора цепочки (src/komnata/povtor.js). */
    povtorPosleKadra(S.world);
    /* Подписи у курсора «что случится» с 27.10 нет (слова Сергея: «пусть
       игрок сам проверяет»): что узнал — пишется в книгу, src/zhurnal-mira.js. */
    kartaKadr(dt);

    /*
     * Сколько мира влезло в экран — знает только камера, а нужно это ИИ.
     * Кладём радиус в мир: стрелки не станут бить из невидимого.
     */
    /*
     * В изометрии экранный пиксель короче мирового по вертикали вдвое, и
     * прямой перевод дал бы стрелкам вдвое большую дальность, чем игрок
     * видит. Берём меньшую из сторон и делим на диагональ ромба.
     */
    /* Изометрия считает видимое сама (vvod.js, isoViewRadius): её пол
       виден эллипсом, а не ромбом, и по стандартному плану, а не по
       текущему приближению. */
    S.world.viewRadius = S.lastView.viewRadius ?? Math.min(
      canvas.clientWidth / (2 * S.lastView.zoom),
      canvas.clientHeight / S.lastView.zoom,
    ) / 1.42 - 24;
    drawSticks(raw);
  }

  /* Нижняя строка: срок, рассказчик, очередь (src/glavnoe/kanaly.js). */
  kadrStroki(dt);

  /* Срок находки (#found) — в очереди каналов (kanaly.js, kadrNahodki). */

  markCharging();
  syncUpravlenie();

  input.endFrame();
}


/* Ответ очереди на касание: пункт встал, цель выбрана или нельзя — почему. */
function ocheredOtvet(r) {
  if (r.ok && r.tip === 'cel') {
    S.picked = r.cel;
    S.pickedAt = performance.now();
    S.locked = r.cel;
    S.world.locked = r.cel;
    audio.sfx('spot');
  } else if (r.ok) {
    audio.sfx('ui');
    setToast(SLOVA.ocheredPunkt(r.n, r.tip), 1.6, 'otvet');
  } else {
    setToast(SLOVA.ocheredNelzya[r.why] || SLOVA.ocheredNelzya.stena, 2, 'otvet');
  }
}

/*
 * ЧТО ЛЕЖИТ ПОВЕРХ ХОЛСТА
 * =========================================================
 * Стрелка подсказки у края экрана (src/ukazatel.js) не должна ложиться
 * под кнопки: на телефоне боком ряд стихий и «ПУСК» лежат прямо на
 * холсте, в портрете у нижнего края холста висит тост, сверху — шапка
 * операции. Прямоугольники берутся у самих элементов, в пикселях холста,
 * и не чаще двух раз в секунду: раскладка меняется поворотом и тостом, а
 * не каждый кадр.
 */
const OVERLAY_IDS = ['daemons', 'pad', 'operationHud', 'mute', 'tomeOpen', 'toast', 'physicalObservation', 'found', 'camctl', 'camToggle', 'vidno', 'talk', 'questOpen', 'trekerHead', 'trekerList',
  /* Этап 11: облака реплик не ложатся на лестницу разговора, мини-карту и левый верх. */
  'talkLenta', 'miniKarta', 'levyVerh'];
let overlayCache = { at: -1, rects: [] };
function overlayRects() {
  const now = performance.now();
  if (now - overlayCache.at < 500) return overlayCache.rects;
  const box = canvas.getBoundingClientRect();
  const nodes = [...OVERLAY_IDS.map((id) => document.getElementById(id)),
    document.querySelector('.hud'), document.querySelector('.game-home-menu')];
  const rects = [];
  for (const node of nodes) {
    if (!node || node.hidden) continue;
    const r = node.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    const x = r.left - box.left;
    const y = r.top - box.top;
    if (x > box.width || y > box.height || x + r.width < 0 || y + r.height < 0) continue;
    rects.push({ x, y, w: r.width, h: r.height });
  }
  overlayCache = { at: now, rects };
  return rects;
}

/* Призраки стиков: палец должен видеть, что игра его поняла. */
function drawSticks(raw) {
  /* Стики считаются от угла холста (input.js), а призрак стоит на
     странице: с 03.10 на телефоне стоя в объёмном виде холст начинается
     под верхней полосой, и без сдвига призрак висел на 62 точки выше
     пальца. */
  let box = null;
  for (const [ghost, stick] of [[ui.ghostMove, raw.sticks.move], [ui.ghostAim, raw.sticks.aim]]) {
    if (!stick.active) { ghost.hidden = true; continue; }
    box = box || canvas.getBoundingClientRect();
    ghost.hidden = false;
    ghost.style.left = `${stick.baseX + box.left}px`;
    ghost.style.top = `${stick.baseY + box.top}px`;
    ghost.firstElementChild.style.transform = `translate(${stick.dx}px, ${stick.dy}px)`;
  }
}


/* =========================================================
   ОБВЯЗКА
   ========================================================= */

export function toggleMute() {
  audio.setMuted(!audio.isMuted());
  ui.mute.dataset.off = audio.isMuted() ? '1' : '0';
  ui.mute.textContent = audio.isMuted() ? 'ЗВУК ВЫКЛ' : 'ЗВУК ВКЛ';
}

/*
 * Размер сверяется каждый кадр, а не только по событию resize: в Safari
 * адресная строка меняет высоту окна без события, а в фоновой вкладке
 * окно какое-то время сообщает нули.
 */
/* Плотность точек при загрузке: от неё считается зум страницы. */
const BASE_DPR = window.devicePixelRatio || 1;

export function resize() {
  /*
   * Размер берётся у самого холста, а не у окна. На телефоне холст занимает
   * не весь экран: снизу отведена полоса под кнопки, и мир, нарисованный по
   * высоте окна, уезжал бы под них.
   */
  const width = canvas.clientWidth || window.innerWidth || document.documentElement.clientWidth;
  const height = canvas.clientHeight || window.innerHeight || document.documentElement.clientHeight;
  if (width < 1 || height < 1) return;
  /* Повтор ничего не стоит: холст сам отбросит вызов, если размер тот же.
     Четвёртое — зум страницы относительно загрузки: изометрия держит мир
     того же размера в точках экрана (отзыв 04.10, п.8; vvod.js). */
  const dpr = window.devicePixelRatio || 1;
  renderer.resize(width, height, dpr, pageZoom(dpr, BASE_DPR));
}
