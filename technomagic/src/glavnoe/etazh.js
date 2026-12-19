/*
 * ТЕХНОМАГИЯ — запуск этажа и экраны между попытками
 * (часть бывшего src/main.js): звонок, откат кольцом, смерть, итог, пауза.
 */

import { habStart, kartochkaMesta } from './hab.js';
import { itogDvora } from './dvor.js';
import { itogSvechi } from './svecha.js';
import { zvonokKomnaty, startKomnaty, kvitanciyaKomnaty, mozhnoProstit, prostil } from './komnata.js';
import { snyatDolg, vernutDolg } from '../komnata/schyot.js';
import { itogDerevni, spisokZagruzki, spisokZagruzkiKompakt, derevnyaPosleOtkata } from './derevnya.js';
import { CAMPAIGN } from '../levels.js';
import { kodEtazha } from './kod-etazha.js';
import { createWorld } from '../world.js';
import { createScore, readBest, writeBest } from '../score.js';
import { compare } from '../challenge.js';
import { pulse } from '../pulse.js';
import { createTrace, traceKey, traceDelivery } from '../vendor/khimiya@1.4.1/trace.js';
import { operationResult, operationGrade } from '../operation.js';
import { createGuide, createLadderMeter, ROUTE_NAMES } from '../lestnica.js';
import { createRing, ringRewind } from '../kolco.js';
import { createNeeds } from '../nuzhda.js';
import { createTaktika } from '../vvod/taktika.js';
import { renderer, audio, ui } from './osnova.js';
import { S } from './sostoyanie.js';
import { showVeil, hideVeil, setToast, byTouch, controlsHint, kratkoUpravlenie, syncElementButtons, ustroystvo, semyaPada } from './ekran.js';
import { skhemaHtml } from '../vvod/skhema.js';
import { syncTalk, hideLog } from './razgovor.js';
import { tutorStart } from './obuchalka.js';
import { updateHud } from './hud.js';
import { drainEvents } from './sobytiya.js';
import { nachaloVStarte } from './nachalo.js';
import { sbrositNahodki } from './kanaly.js';

/* =========================================================
   ЗАПУСК ЭТАЖА
   ========================================================= */

/*
 * «Заново» в деревне спрашивает (свод п.29а, 11.12). R — одна клавиша, и в
 * деревне («полчаса», сохранение раз в 2 минуты) она молча стирала всё
 * после последнего сохранения. В коротких комнатах перезапуск — сама петля
 * попытки, там терять нечего, кроме неё: без вопроса, как было.
 */
export const ZANOVO_SPROS = { on: true, sek: 20 };
export function zanovoMozhno() {
  if (!ZANOVO_SPROS.on || !S.level || !S.level.derevnya || !S.world || S.world.state !== 'play' || S.world.time < ZANOVO_SPROS.sek) return true;
  return window.confirm('Начать деревню заново?\n\nВсё, что сделано после последнего сохранения, потеряется. Деревня сохраняется раз в 2 минуты и у площади, моста, башни.');
}

export function startLevel(next, { silent } = {}) {
  const changed = next && next !== S.level;
  S.level = next || S.level;
  if (changed || !S.levelCode) S.levelCode = kodEtazha(S.level);

  S.world = createWorld(S.level);
  /* Начало деревни v2: без посоха, один огонь (src/glavnoe/nachalo.js). До
     кольца — первая точка отката уже с началом. */
  nachaloVStarte();
  S.ring = createRing(S.world);
  syncElementButtons();
  tutorStart();
  S.view = { x: S.world.player.x, y: S.world.player.y };
  renderer.invalidate();
  if (Number.isFinite(S.level.kameraYaw) && renderer.rakurs) renderer.rakurs({ yaw: S.level.kameraYaw });
  S.scene = 'play';
  hideVeil();
  S.attempts += 1;
  S.result = null;
  S.locked = null;
  S.picked = null;
  S.score = createScore(S.level, S.attempts);
  if (!silent) audio.playTrack(S.level.track || 0);

  S.trace = createTrace();

  /* Начало попытки. Номер попытки здесь важнее всего остального: он и
     отвечает на вопрос, сколько раз человек готов вернуться. */
  pulse('etazh-nachat', { etazh: S.level.title, popytka: S.attempts });
  if (S.level.komnata) startKomnaty();
  /* Деревня-хаб (?hab): стихии из банок, замки, место у двери (src/glavnoe/hab.js). */
  habStart();

  S.guide = createGuide({ touch: byTouch });
  S.meter = createLadderMeter();
  S.needs = createNeeds();
  /* Тактическая пауза не переживает перезапуск: новая попытка — в реальном
     времени (src/vvod/taktika.js). */
  S.taktika = createTaktika();
  S.coinArmed = false;
  S.coinPoint = null;
  S.coinStickUsed = false;
  S.successUntil = 0;
  S.pendingSay = null;
  S.pendingLeave = false;
  S.tracked = null;
  hideLog();
  if (S.level.ladder) {
    pulse('lestnica_start', { popytka: S.attempts });
    /* Первая ступень — огонь в руке с порога. Подсказка говорит, что с
       ним делать здесь, и уйдёт, как только ворота сгорят. */
    setToast(S.guide.start('fire', S.world), 5, 'podskazka');
  }
  updateHud(true);
  syncTalk();
}

export function callScreen() {
  /* Вторая деревня: сперва первое меню (src/glavnoe/menyu.js; крючок
     ставит сам модуль меню — прямой импорт отсюда дал бы кольцо загрузки). */
  if (S.pervoeMenyu && S.pervoeMenyu()) return;
  S.scene = 'call';
  if (S.level.komnata) { zvonokKomnaty(); return; }
  const best = readBest(S.levelCode);

  showVeil({
    tone: 'call',
    kicker: 'СООБЩЕНИЕ · 03:14',
    title: S.level.title,
    text: S.level.call,
    /* «Проще» (src/vvod/proshe.js): вместо строки клавиш — схема картинкой
       для того, чем играют (src/vvod/skhema.js). */
    /* Под письмом — две строки, не стена (доработка п.6, 22.10); полный
       список — в паузе и в книге. */
    stats: (S.proshe.on ? skhemaHtml(ustroystvo(), semyaPada()) : kratkoUpravlenie().map((s) => `<span class="kratko">${s}</span>`).join(''))
      + (best ? `<span>ЛУЧШЕЕ ЗДЕСЬ: ${best.total} · РАНГ ${best.rank} · ${formatTime(best.time)}</span>` : '')
      /* Выключенный звук переживает перезагрузку, и молчащая игра выглядит
         сломанной. Пусть об этом будет сказано там, где на это смотрят. */
      + (audio.isMuted() ? '<span data-warn="1">ЗВУК ВЫКЛЮЧЕН — КЛАВИША N ВКЛЮЧАЕТ</span>' : ''),
    action: 'ВЗЯТЬ КЛЮЧИ',
  });
}

/*
 * Смерть с кольцом: мир возвращается в последнюю безопасную точку (не
 * ближе трёх секунд, src/kolco.js) — партия продолжается, экрана смерти
 * нет. Точки нет — false, и дальше обычный экран смерти.
 */
export function ringBack() {
  if (!S.ring || !S.world || S.world.state !== 'dead') return false;
  /* Разбитую банку Верховного кольцо не спасает (Сергей: «разбил — проиграл
     всё, конец игры»): только сохранение или заново. */
  if (S.world.deathCause === 'banka') return false;
  /* «Комната»: кольцо — только прощение первых минут (src/glavnoe/komnata.js),
     дальше поймали — квитанция и «ЕЩЁ РАЗ». */
  if (S.level.komnata && !mozhnoProstit(S.world)) return false;
  const vremyaSmerti = S.world.time;
  const dolg = S.level.komnata ? snyatDolg(S.world) : null;
  const back = ringRewind(S.ring, S.world);
  if (!back) return false;
  if (S.level.komnata) { vernutDolg(S.world, dolg); prostil({ time: vremyaSmerti }); }
  if (S.level.derevnya) derevnyaPosleOtkata();
  S.scene = 'play';
  S.deathHold = 0;
  /* Цели прицела указывали на тела до отката — их больше нет. */
  S.locked = null;
  S.picked = null;
  S.coinArmed = false;
  S.coinPoint = null;
  S.taktika = createTaktika();
  S.view = { x: S.world.player.x, y: S.world.player.y };
  renderer.invalidate();
  /* Стихии и руки — как в точке: выданное после неё ещё не выдано
     (кадр дыма 05.10: кнопка ВЕТРА горела при «СТИХИИ 1/5»). И плашка
     «ОТКРЫТА СТИХИЯ», если висит, — про отменённое будущее. */
  syncElementButtons();
  sbrositNahodki();
  drainEvents();
  updateHud(true);
  syncTalk();
  return true;
}

export function deathScreen() {
  S.scene = 'dead';
  if (S.level.komnata) { kvitanciyaKomnaty(); return; }

  /* Деревня: банка Верховного разбилась (src/derevnya/nosha.js) — конец
     игры. Вернуться к сохранению — список ниже, или заново. */
  if (S.world.deathCause === 'banka') {
    pulse('derevnya-banka-razbita', { sekund: Math.round(S.world.time), prohod: S.level.prohod || 1 });
    showVeil({
      tone: 'dead',
      kicker: 'КОНЕЦ ИГРЫ',
      title: 'БАНКА РАЗБИТА. ВЕРХОВНЫЙ — ВСЁ.',
      text: '«Ну ты и лох. Я был лучшей частью этой истории.»',
      stats: spisokZagruzki('ВЕРНУТЬСЯ К СОХРАНЕНИЮ'),
      action: 'ЗАНОВО',
    });
    return;
  }

  /*
   * Смерть от своей же руки — не то же самое, что смерть от чужой, и
   * называться должна иначе. Считаем своей ту, что случилась в пределах
   * пары секунд после собственного пожара или своего разряда: дальше это
   * уже совпадение, а не причина.
   */
  const ownDeath = S.selfHarm && S.world.time - S.selfHarm.at < 2.5 ? S.selfHarm.kind : null;
  S.selfHarm = null;

  /* Смерть с числами: сколько успел вырезать и сколько прожил. По ним
     видно разницу между «не понял управление» и «не хватило чуть-чуть». */
  pulse('smert', {
    etazh: S.level.title,
    popytka: S.attempts,
    vyrezano: S.world.kills,
    vsego: S.world.total,
    sekund: Math.round(S.world.time),
  });
  showVeil({
    tone: 'dead',
    kicker: `ПОПЫТКА ${S.attempts}`,
    title: ownDeath ? 'САМ' : 'ТЕБЯ УБИЛИ',
    text: ownDeath
      ? (ownDeath === 'fire'
        ? 'Ты сгорел в своём собственном костре. Огонь не смотрит, кто его позвал: он просто идёт по соломе дальше — и по тебе тоже.'
        : 'Ты сам разлил воду, сам в неё встал и сам пустил по ней разряд. Ток не спрашивает, чья лужа.')
      : 'Здесь умирают с одного удара — и ты, и они. Разница только в том, кто ударил первым.',
    /* Деревня (шлифовка 13.10, п.2): без ВЫРЕЗАНО и ОЧКОВ — цель там не бой. */
    stats: (S.level.derevnya
      ? `<span>${formatTime(S.world.time)}</span>`
      : `<span>ВЫРЕЗАНО ${S.world.kills} ИЗ ${S.world.total}</span><span>${formatTime(S.world.time)}</span>`
        + `<span>СГОРЕЛО ОЧКОВ: ${S.score.state.score}</span>`)
      + (S.level.derevnya ? spisokZagruzki() : ''),
    action: 'ЗАНОВО',
  });
}

export function hasNextFloor() {
  return !S.custom && S.levelIndex + 1 < CAMPAIGN.length;
}

export function clearScreen() {
  S.scene = 'clear';

  S.result = S.score.finish(S.world);

  /* «Двор алхимика»: каким способом и сколько ещё (src/glavnoe/dvor.js). */
  if (S.level.komnata) { kvitanciyaKomnaty(); return; }
  if (S.level.dvor) { itogDvora(); return; }
  /* «Свеча»: способ и копилка (src/glavnoe/svecha.js). */
  if (S.level.svecha) { itogSvechi(); return; }
  /* Деревня: путь, память, следующее прохождение (src/glavnoe/derevnya.js). */
  if (S.level.derevnya) { itogDerevni(); return; }
  /* Сон Верховного пройден — «Мемория» (src/glavnoe/final.js). */
  if (S.level.son && S.itogSna) { S.itogSna(); return; }

  if (S.level.ladder) {
    /* «Башня» — не операция с заложником: строк про человека и мирных
       тут нет, потому что их нет на этаже. Есть путь и время. */
    const facts = operationResult(S.world);
    showVeil({
      tone: 'clear',
      kicker: 'БАШНЯ ВЗЯТА',
      title: 'ЯДРО ВЫНЕСЕНО',
      text: 'Одна рука, две, три — и каждая пришла там, где без неё было не пройти. Тот же ров берётся льдом, грязью или камнем, та же башня — боем, тихо или хитростью.',
      stats: `<span>ПУТЬ: ${ROUTE_NAMES[S.world.route] || '—'}</span>`
        + `<span>ВРЕМЯ ${formatTime(S.world.time)} · ПОПЫТОК ${S.attempts}</span>`
        + `<span>ОХРАНА: ДЕЙСТВУЕТ ${facts.guardsActive} · БЕЗ СОЗНАНИЯ ${facts.guardsUnconscious} · ПОГИБЛА ${facts.guardsDead}</span>`
        + `<span>ШУМНЫЕ ИНЦИДЕНТЫ ${facts.alerts}</span>`,
      action: 'ЕЩЁ РАЗ',
      second: 'СТАРЫЕ ЭТАЖИ',
    });
    return;
  }

  if (S.world.operation) {
    const facts = operationResult(S.world);
    const grade = operationGrade(facts);
    const hostage = facts.hostage === 'rescued' ? 'СПАСЁН'
      : facts.hostage === 'dead' ? 'ПОГИБ' : 'ОСТАВЛЕН';
    showVeil({
      tone: 'clear',
      kicker: `ОПЕРАЦИЯ ЗАВЕРШЕНА · РАНГ ${grade.rank}`,
      title: grade.title,
      text: 'Мир запомнил не способ, а последствия. Лучший результат — забрать ядро, вывести человека и не превращать объект в кладбище.',
      stats: `<span>ЗАЛОЖНИК: ${hostage}</span>`
        + `<span>МИРНЫЕ: ЖИВЫ ${facts.civiliansAlive} · ПОГИБЛИ ${facts.civiliansDead}</span>`
        + `<span>ОХРАНА: ДЕЙСТВУЕТ ${facts.guardsActive} · БЕЗ СОЗНАНИЯ ${facts.guardsUnconscious} · ПОГИБЛА ${facts.guardsDead}</span>`
        + `<span>ШУМНЫЕ ИНЦИДЕНТЫ ${facts.alerts} · ВРЕМЯ ${formatTime(facts.time)}</span>`,
      action: 'ЕЩЁ РАЗ',
      second: 'СТАРЫЕ ЭТАЖИ',
    });
    return;
  }

  pulse('etazh-zachischen', {
    etazh: S.level.title,
    popytka: S.attempts,
    sekund: Math.round(S.world.time),
    rang: S.result.rank,

    /*
     * След решения. Отвечает не на «прошёл ли», а на «чем прошёл», и
     * только он позволяет посчитать, сколькими разными способами комнату
     * проходят. Про человека в нём нет ничего.
     */
    sled: traceKey(S.trace),
    pravil: S.trace.rules.size,
    chem: traceDelivery(S.trace),
  });
  const record = writeBest(S.levelCode, S.result, S.world.time);
  const more = hasNextFloor();

  /* Вызов принят или нет — это первое, что должно быть видно на экране. */
  const duel = compare({ time: S.world.time, score: S.result.total }, S.challenge);
  const verdict = duel
    ? (duel.beaten
      ? `ВЫЗОВ ПРИНЯТ: БЫСТРЕЕ ${S.challenge.nick} НА ${formatTime(duel.delta)}`
      : `${S.challenge.nick} ВСЁ ЕЩЁ БЫСТРЕЕ НА ${formatTime(duel.delta)}`)
    : '';

  showVeil(kartochkaMesta({
    tone: 'clear',
    kicker: duel ? (duel.beaten ? 'ВЫЗОВ ОТБИТ' : 'ВЫЗОВ НЕ ВЗЯТ') : 'ЭТАЖ СДАН',
    title: duel ? (duel.beaten ? 'ТЫ БЫСТРЕЕ' : 'ПОКА МЕДЛЕННЕЕ') : (more ? 'СЛЕДУЮЩЕЕ СООБЩЕНИЕ' : 'ТИХО'),
    text: duel
      ? 'Отправь ссылку обратно — в ней твой результат и тот же самый этаж.'
      : (more
        ? 'Автоответчик уже мигает. Очки платят за темп: цепочка обрывается через четыре секунды без убийства.'
        : 'Этаж сдан. Отправь его кому-нибудь: ссылка несёт и уровень, и твоё время.'),
    stats: `<span>ВРЕМЯ ${formatTime(S.world.time)}</span><span>ПОПЫТОК ${S.attempts}</span>`
      + (verdict ? `<span>${verdict}</span>` : ''),
    share: true,
    action: more ? 'СЛЕДУЮЩИЙ ЭТАЖ' : 'ПРОЙТИ ЧИЩЕ',
    second: more ? 'ПРОЙТИ ЭТОТ ЧИЩЕ' : 'ВЫЙТИ В МЕНЮ',
    result: S.result,
    best: record.best,
    record: record.record,
  }, { svoyTekst: false }));
}

export function pauseScreen() {
  S.scene = 'pause';
  /* Этаж, чьи правила не живут в коде («Башня»: ступени, цепи, вечный
     огонь), кодом не предлагается: по нему открылась бы карта без
     лестницы, то есть другой этаж под тем же именем. */
  const shareable = S.level.shareable !== false;
  showVeil({
    tone: 'pause',
    kicker: 'ПАУЗА',
    title: S.level.title,
    /* Отзыв 22.10, п.26/40: пауза — в один экран, крупно, без стены
       управления (оно — в книге «КАК УПРАВЛЯТЬ» и подсказками в момент
       нужды). Сохранения свёрнуты. */
    text: shareable
      ? 'Этаж целиком помещается в эту строку. Скопируй её — и тот, кому дашь, откроет ровно этот же этаж.'
      : '',
    stats: S.level.derevnya
      ? `<details class="sohr-k"><summary>СОХРАНИТЬ · ЗАГРУЗИТЬ</summary>${spisokZagruzkiKompakt()}</details>`
      : '',
    action: 'ПРОДОЛЖИТЬ',
    second: 'НАЧАТЬ ЭТАЖ ЗАНОВО',
    code: shareable ? S.levelCode : '',
  });
}

export function formatTime(seconds) {
  const total = Math.floor(seconds * 10) / 10;
  const minutes = Math.floor(total / 60);
  const rest = (total - minutes * 60).toFixed(1).padStart(4, '0');
  return `${minutes}:${rest}`;
}
