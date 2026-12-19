/*
 * ТЕХНОМАГИЯ — HUD: очередь стихий, счёт, шапка операции, прибор
 * видимости, цель вызова, цепочка (часть бывшего src/main.js).
 */

import { KOMNATA_SCHYOT } from '../komnata/schyot.js';
import { sostoyanieVeshchi } from '../derevnya/nosha.js';
import { ELEMENTS, ELEMENT_ORDER, STACK_LIMIT, CHARGE_STEP, spellOf, colourOf } from '../vendor/khimiya@1.4.1/magic.js';
import { physicalHint } from '../observations.js';
import { karmanStroka } from './vor.js';
import { zahvatStroka } from './sheptun.js';
import { lightLevel } from '../vidimost.js';
import { ALARM_NAMES } from '../vendor/stels-ii@1.0.0/alarm.js';
import { ui } from './osnova.js';
import { S } from './sostoyanie.js';
import { formatTime } from './etazh.js';
import { syncCoinButton } from './namerenie.js';
import { stanceOf } from '../mir/vysota.js';
import { staffAllowed } from '../mir/udar.js';
import { dolyaZaryada, cenaVRuke, posohPust } from '../mir/posoh.js';
import { tyurmaHud, tyurmaCel, tyurmaHvost } from './tyurma.js';
import { setToast, byTouch } from './ekran.js';
import { nachaloCel, syncNachalo } from './nachalo.js';
import { dolyaDogovora } from '../derevnya2/nachalo.js';

/* =========================================================
   HUD
   ========================================================= */

/*
 * ЗАКЛИНАНИЕ (до 22.10 — «ОЧЕРЕДЬ»; отзыв Сергея, п.10: «непонятно, что
 * это»). Это набранные стихии — то, что вылетит по ПУСКу. Пустые ячейки с
 * первой секунды ничего не говорят новичку, поэтому место видно, только
 * пока что-то набрано или набирается. В первый раз, когда оно появилось, —
 * одна подсказка, что это и что с ним делать (свод п.11: в момент нужды).
 * Подсказка — раз на браузер; нет хранилища — раз на загрузку.
 *   pryatatPustoe  поломка для проверки: false — место висит пустым
 *                  (tests/ui-zaklinanie.mjs обязан покраснеть).
 */
export const HUD_ZAKL = { pryatatPustoe: true, klyuch: 'technomagic.zaklinanie-podskazka', podskazkaSek: 4.5 };
let zaklPokazano = null;
function zaklPodskazkaBylo() {
  if (zaklPokazano !== null) return zaklPokazano;
  try { zaklPokazano = localStorage.getItem(HUD_ZAKL.klyuch) === '1'; } catch { zaklPokazano = false; }
  return zaklPokazano;
}
export function zaklPodskazka(touch) {
  /* Одной короткой строкой (второй круг экрана 27.10: до этого на ПК была
     строка во всю ширину с четырьмя способами сброса). Остальные способы —
     в книге, «КАК УПРАВЛЯТЬ» (src/vvod/slova.js, spisok.klava). */
  return touch
    ? 'ЗАКЛИНАНИЕ: ПУСК — ВЫПУСТИТЬ, СБРОС — ВЫКИНУТЬ'
    : 'ЗАКЛИНАНИЕ: ПУСК — ВЫПУСТИТЬ, Q — СБРОСИТЬ';
}
function syncZaklinanie(player) {
  const box = ui.hudStack;
  if (!box) return;
  const nabrano = player.stack.length > 0 || player.chargeLeft > 0;
  const vidno = nabrano || !HUD_ZAKL.pryatatPustoe;
  if (box.hidden === vidno) box.hidden = !vidno;
  if (nabrano && !zaklPodskazkaBylo()) {
    zaklPokazano = true;
    try { localStorage.setItem(HUD_ZAKL.klyuch, '1'); } catch { /* только до перезагрузки */ }
    /* Правда, пока набрано: выпустил раньше, чем строка вышла из очереди
       (говорил рассказчик), — про пустую руку она уже не новость. */
    setToast(zaklPodskazka(byTouch()), HUD_ZAKL.podskazkaSek, 'podskazka', {
      aktualno: () => Boolean(S.world && (S.world.player.stack.length > 0 || S.world.player.chargeLeft > 0)),
    });
  }
}

export function updateHud(force) {
  const player = S.world.player;

  const player2 = S.world.player;
  syncZaklinanie(player2);
  const loaded = spellOf(player2.stack);
  const hands = S.world.stackLimit || STACK_LIMIT;
  const key = player2.stack.join('') + (player2.charging || '')
    + (player2.chargeLeft > 0 ? Math.round((1 - player2.chargeLeft / CHARGE_STEP) * 6) : '')
    + `/${hands}`;

  if (force || ui.stack.dataset.key !== key) {
    ui.stack.dataset.key = key;
    let slots = '';
    for (let i = 0; i < STACK_LIMIT; i += 1) {
      const element = player2.stack[i];
      if (i >= hands) {
        /*
         * Рука, которой ещё нет. Тушится, а не прячется — по тому же
         * уговору, что и закрытые стихии на кнопках: игрок видит, что
         * ячеек три и две впереди, и ждёт их, а не думает, что очередь
         * сломалась на первой.
         */
        slots += '<i class="is-locked"></i>';
      } else if (element) {
        /*
         * Только что легшая стихия помечается отдельно и вспыхивает.
         * Набор из трёх — это три события, а не одно действие: между
         * ними и живёт предвкушение связки, ради которого в игру играют.
         * Пока ячейка просто оказывалась заполненной, три нажатия
         * читались как одно движение руки.
         */
        const fresh = i === player2.stack.length - 1 && S.landed === player2.stack.length;
        slots += `<i class="${fresh ? 'is-landed' : ''}" data-el="${element}" style="background:${colourOf(element)};`
          + `box-shadow:0 0 8px ${colourOf(element)}"></i>`;
      } else if (i === player2.stack.length && player2.chargeLeft > 0) {
        const fill = 1 - player2.chargeLeft / CHARGE_STEP;
        slots += `<i class="is-charging" style="border-color:${colourOf(player2.charging)};`
          + `background:linear-gradient(to top, ${colourOf(player2.charging)} ${Math.round(fill * 100)}%, transparent 0)"></i>`;
      } else {
        slots += '<i></i>';
      }
    }
    ui.stack.innerHTML = slots;

    /*
     * Подпись говорит две разные вещи и потому не молчит никогда: пока
     * стихия набирается — её имя, как только легла — имя формы, которая
     * вылетит. Раньше здесь было пусто ровно в тот момент, когда игрок
     * больше всего хотел знать, что у него в руке.
     */
    if (player2.chargeLeft > 0) {
      ui.form.textContent = `${ELEMENTS[player2.charging].name}…`;
      ui.form.style.color = colourOf(player2.charging);
      ui.form.hidden = false;
    } else if (loaded) {
      /*
       * Две оси набора показываются врозь, потому что и решаются врозь:
       * состав говорит, что вылетит, узор — какой формы. Игрок, видящий
       * «СТУЖА · ВЫДОХ», понимает, что вторая половина зависит от порядка,
       * а первая — нет.
       */
      ui.form.textContent = `${loaded.substance.name} · ${loaded.form.name}`;
      ui.form.style.color = loaded.substance.colour;
      ui.form.hidden = false;
    } else {
      ui.form.hidden = true;
    }
  }

  ui.kills.textContent = `${S.world.kills}/${S.world.total}`;
  /* Деревня (v1 и v2, шлифовка 13.10, п.2): «ВЫРЕЗАНО 0/9 · СЧЁТ 0» — от
     кампании, в деревне читались как «цель — убить девятерых». Оба места
     прячутся целиком (с ними и ВРЕМЯ плоского вида — оно в КНИГЕ и итогах);
     ЗАКЛИНАНИЕ (набранные стихии) остаётся. */
  /* «Комната» — тоже: её счёт — кВт·ч в шапке цели, а не убитые. */
  const bezSchyota = Boolean(S.level && (S.level.derevnya || S.level.son || S.level.komnata));
  for (const el of [ui.hudVyrezano, ui.hudSchet]) {
    if (el && el.hidden !== bezSchyota) el.hidden = bezSchyota;
  }
  ui.clock.textContent = formatTime(S.world.time);

  if (S.world.operation && S.level.ladder) {
    /* В «Башне» заложника нет — вместо него строка ступени: сколько рук
       и сколько стихий из пяти уже в руке. */
    ui.operationHud.hidden = false;
    ui.operationGoal.textContent = S.world.operation.coreTaken
      ? 'ВЕРНУТЬСЯ К ВЫХОДУ' : 'ВЫНЕСТИ ЯДРО';
    /* Тревога МГС (alarm.js) — словом и отсчётом: ТРЕВОГА, ПОИСК 14 С,
       НАСТОРОЖЕ 30 С. Без неё «почему все ходят» оставалось загадкой, а
       распад тревоги — то, чем платят за шум, и его надо видеть. */
    const alarm = S.world.trevoga;
    const alarmState = alarm && alarm.state !== 'calm' ? alarm.state : '';
    const alarmText = !alarmState ? ''
      : alarmState === 'alert' ? ` · ${ALARM_NAMES.alert}`
        : ` · ${ALARM_NAMES[alarmState]} ${Math.max(1, Math.ceil(alarm.t))} С`;
    const optional = `РУКИ ${S.world.stackLimit}/${STACK_LIMIT} · СТИХИИ ${S.world.elements.length}/${ELEMENT_ORDER.length}${alarmText}`;
    if (ui.operationOptional.textContent !== optional) ui.operationOptional.textContent = optional;
    if (ui.operationOptional.dataset.alarm !== alarmState) ui.operationOptional.dataset.alarm = alarmState;
    ui.operationLesson.hidden = true;
  } else if (S.world.operation && S.level && S.level.derevnya) {
    /* Деревня (06.10): своя цель, без заложника и уроков кампании. */
    ui.operationHud.hidden = false;
    /* Главная цель — всегда в шапке (разбор Fable 27.11, п.5: «после посоха
       главная цель пропадает с экрана»); шаг тюрьмы и начала v2 (src/glavnoe/
       nachalo.js) — строкой под ней, а не вместо неё. */
    const shag = tyurmaCel(S.world) || nachaloCel(S.world);
    const goal = (S.level.derevnya2
        ? (S.world.operation.coreTaken ? 'УЙТИ: КАЛИТКА ДВОРА ИЛИ ЛОДКИ У ПРИЧАЛА — НЕ РАЗБЕЙ БАНКУ' : 'ВЫНЕСТИ БАНКУ ИЗ ХРАНИЛИЩА БАШНИ')
        : (S.world.operation.coreTaken ? 'УЙТИ ПО ТРОПЕ ЗА БАШНЕЙ — НЕ РАЗБЕЙ БАНКУ' : 'ВЫНЕСТИ БАНКУ ВЕРХОВНОГО ИЗ ПОДВАЛА БАШНИ'));
    if (ui.operationGoal.textContent !== goal) ui.operationGoal.textContent = goal;
    const pl = S.world.player;
    /* Карман вора (src/glavnoe/vor.js) — первым: счёт секунд важнее, а строка
       в одну строку и обрезается справа (кадр 27.10, 1280×720). */
    const ostatok = `ПРОХОЖДЕНИЕ ${S.level.prohod || 1} · РУКИ ${S.world.stackLimit}${pl.kamenV ? '+1' : ''}`
      + `${pl.kamni ? ` · КАМНИ ${pl.kamni}` : ''}`
      + `${pl.ruki ? ` · В РУКАХ: ${pl.ruki.imya} ${pl.ruki.khrupkoe ? sostoyanieVeshchi(pl.ruki) : ''}`
        + `${pl.ruki.vid === 'vedro' ? (pl.ruki.voda ? ' С ВОДОЙ (ПУСК — ВЫЛИТЬ)' : ' ПУСТОЕ (ПУСК — БРОСИТЬ)') : ' (ПУСК — БРОСИТЬ)'}` : ''}`
      + `${pl.sumka && pl.sumka.length ? ` · СУМКА: ${pl.sumka.map((v) => `${v.imya} ${sostoyanieVeshchi(v)}`).join(', ')}` : ''}`
      + tyurmaHvost(S.world);
    /* Карман и голое «ПРОХОЖДЕНИЕ 1 · РУКИ 1» — только карман: остальное не
       новость (docs/INTERFEYS-PRAVILA.md, правило 5; второй круг 27.10). */
    /* В чужом теле (шептун) — тем же местом, что карман вора. */
    const karman = zahvatStroka(S.world) + karmanStroka(S.world);
    /* Шаг начала при голом «ПРОХОЖДЕНИЕ 1 · РУКИ 1» — один: склейка вылезала за
       край на 390 (разбор Fable 27.11, п.5: 286 > 242 px). */
    const golyy = /^ПРОХОЖДЕНИЕ \d+ · РУКИ \d+$/.test(ostatok);
    let opt = shag && golyy && !karman ? shag : (shag ? `${shag} · ` : '') + (karman && /^ПРОХОЖДЕНИЕ \d+ · РУКИ \d+$/.test(ostatok) ? karman.replace(/ · $/, '') : karman + ostatok);
    /* Хаб (src/hab/hab.js): слева сверху — одна строка, ближайшее дело
       (Сергей 07.12: «слева-сверху дохуя букв»). Вторая — только когда в руках
       или в кармане что-то есть; пустая строка не видна (style.css, :empty). */
    if (S.world.hab) {
      const g = shag || goal;
      if (ui.operationGoal.textContent !== g) ui.operationGoal.textContent = g;
      opt = (karman + (pl.ruki ? `В РУКАХ: ${pl.ruki.imya}` : '')).replace(/ · $/, '');
    }
    if (ui.operationOptional.textContent !== opt) ui.operationOptional.textContent = opt;
    ui.operationLesson.hidden = true;
  } else if (S.world.operation && S.level && S.level.dvor) {
    /* Двор алхимика (06.10): цель своя, без заложника и уроков кампании —
       на старте висело «ЗАЛОЖНИК: ПОГИБ» из операции «Ядро». */
    ui.operationHud.hidden = false;
    const komnata = S.level.komnata;
    const goal = S.world.operation.coreTaken ? 'УЙТИ ВНИЗ ПО ТРОПИНКЕ' : komnata ? 'УКРАСТЬ БАНКУ ИЗ СТОРОЖКИ' : 'ЗАБРАТЬ КРИСТАЛЛ ИЗ САРАЯ';
    if (ui.operationGoal.textContent !== goal) ui.operationGoal.textContent = goal;
    /* «Комната»: счётчик Облмагсбыта на виду — каждое заклинание в квитанцию. */
    const kv = komnata && S.world.komnataSchyot ? S.world.komnataSchyot.spisano * KOMNATA_SCHYOT.kvtchNaEd : 0;
    const opt = komnata ? `СЧЁТЧИК ОБЛМАГСБЫТА: ${kv.toFixed(1).replace('.', ',')} кВт·ч` : 'СПОСОБОВ ПОПАСТЬ В САРАЙ — НЕСКОЛЬКО';
    if (ui.operationOptional.textContent !== opt) ui.operationOptional.textContent = opt;
    ui.operationLesson.hidden = true;
  } else if (S.world.operation) {
    ui.operationHud.hidden = false;
    ui.operationGoal.textContent = S.world.operation.coreTaken
      ? 'ВЕРНУТЬСЯ К ВЫХОДУ' : 'УКРАСТЬ ЯДРО';
    ui.operationOptional.textContent = !S.world.hostage?.alive
      ? 'ЗАЛОЖНИК: ПОГИБ' : S.world.hostage.rescued
        ? 'ЗАЛОЖНИК: СПАСЁН' : S.world.hostage.released
          ? 'ЗАЛОЖНИК: ДОВЕДИ ДО ВЫХОДА' : 'ЗАЛОЖНИК: ОТКЛЮЧИ ПИТАНИЕ';
    ui.operationLesson.hidden = S.world.operation.waterLesson;
    ui.operationLesson.textContent = S.world.operation.candleLesson
      ? 'ЛУЖА ПРОВОДИТ РАЗРЯД ПО ВСЕМ, КТО С НЕЙ СОЕДИНЁН'
      : 'ЗАЖГИ СВЕЧУ ТОЧНО. ШИРОКИЙ ОГОНЬ ЗАДЕНЕТ ВСЁ РЯДОМ';
  } else {
    ui.operationHud.hidden = true;
  }

  /* Прибор видимости (слой «б»): только там, где свет — правило. Текст
     меняется, только когда изменился, — иначе браузер перекладывает HUD
     каждый кадр. */
  /* Два места на один прибор: HUD у очереди рук на компьютере и строка
     под «РУКИ» в шапке операции на телефоне — какое видно, решают стили. */
  const seen = lightLevel(S.world);
  if (seen && ui.vidno) {
    const cells = `ВИДЯТ С ${Math.max(1, Math.round(seen.cells))} КЛ`;
    const line = `ТЫ ${seen.word} · ${cells}`;
    if (ui.vidno.hidden) ui.vidno.hidden = false;
    if (ui.vidno.dataset.level !== seen.level) ui.vidno.dataset.level = seen.level;
    if (ui.vidnoWord.textContent !== seen.word) ui.vidnoWord.textContent = seen.word;
    if (ui.vidnoCells.textContent !== cells) ui.vidnoCells.textContent = cells;
    if (ui.operationVidno.hidden) ui.operationVidno.hidden = false;
    if (ui.operationVidno.dataset.level !== seen.level) ui.operationVidno.dataset.level = seen.level;
    if (ui.operationVidno.textContent !== line) ui.operationVidno.textContent = line;
  } else if (ui.vidno && !ui.vidno.hidden) {
    ui.vidno.hidden = true;
    ui.operationVidno.hidden = true;
  }

  syncCoinButton();
  syncHeightButtons();
  syncZaryad();
  /* Шкала начала и перезарядка у иконок (src/glavnoe/nachalo.js) — после
     заряда: пока действует договор, полосу заряда она прячет. */
  syncNachalo();
  /* Тюрьма деревни: срок, выходы, кнопки (src/glavnoe/tyurma.js). */
  tyurmaHud();

  const observation = physicalHint(S.world, S.picked);
  ui.physicalObservation.textContent = observation;
  ui.physicalObservation.hidden = !observation;

  if (S.challenge) {
    ui.target.hidden = false;
    ui.targetTime.textContent = `${S.challenge.nick} ${formatTime(S.challenge.time)}`;
    ui.target.dataset.late = S.world.time > S.challenge.time ? '1' : '0';
  } else if (!ui.target.hidden) {
    ui.target.hidden = true;
  }

  ui.score.textContent = S.score.state.score;

  if (S.world.systemic) {
    ui.systemic.hidden = false;
    ui.systemicActions.textContent = S.world.systemic.actions;
  } else {
    ui.systemic.hidden = true;
  }

  const combo = S.score.state.combo;
  if (combo > 1) {
    if (ui.combo.hidden || ui.combo.dataset.value !== String(combo)) {
      ui.combo.hidden = false;
      ui.combo.dataset.value = String(combo);
      ui.combo.firstElementChild.textContent = `×${combo}`;
      /* Пересборка анимации: без неё каждое следующее убийство не «щёлкает». */
      ui.combo.style.animation = 'none';
      void ui.combo.offsetWidth;
      ui.combo.style.animation = '';
    }
    ui.combo.lastElementChild.style.transform = `scaleX(${Math.max(0, S.score.state.comboLeft / 4)})`;
  } else if (!ui.combo.hidden) {
    ui.combo.hidden = true;
    ui.combo.dataset.value = '';
  }
}

/*
 * ПРЫГАТЬ и ПРИСЕСТЬ (высота, 06.10): видны только на этаже с высотой.
 * Присевший видит на кнопке «ВСТАТЬ» — состояние читается с экрана, а не
 * из памяти (свод, п.10: кнопка без видимого следствия — баг).
 */
function syncHeightButtons() {
  if (!ui.jumpBtn || !ui.crouchBtn) return;
  const has = Boolean(S.world && S.world.vertikal);
  if (ui.jumpBtn.hidden === has) ui.jumpBtn.hidden = !has;
  if (ui.crouchBtn.hidden === has) ui.crouchBtn.hidden = !has;
  /* УДАР посохом — там же, где высота, и везде, где посох пуст
     (src/mir/udar.js, staffAllowed). */
  /* В камере (тюрьма деревни) посоха нет — та же кнопка бьёт ногой. */
  const kamera = Boolean(S.world && S.world.tyurma && S.world.tyurma.sidit);
  const strike = Boolean(S.world) && (staffAllowed(S.world) || kamera);
  if (ui.strikeBtn && ui.strikeBtn.hidden === strike) ui.strikeBtn.hidden = !strike;
  const slovo = kamera ? 'ПИНОК' : 'УДАР';
  if (ui.strikeBtn && ui.strikeBtn.textContent !== slovo) ui.strikeBtn.textContent = slovo;
  /* Плашка стойки — только в самой партии: на экране звонка она ложилась
     на кнопку «ВЗЯТЬ КЛЮЧИ» (проверка 06.10 на 375×812). */
  /* С 27.10 (отзыв «тексты — кошмар»: «СТОЯ ▮▮ ШАГ СЛЫШНО» висела весь
     бой) — только пока присел: стоять — не новость, а присел ли — именно
     то, что забывали (06.10). Кнопка при этом говорит «ВСТАТЬ». */
  const stanceOn = has && S.scene === 'play' && Boolean(S.world.player.crouch);
  if (ui.stance && ui.stance.hidden === stanceOn) ui.stance.hidden = !stanceOn;
  if (!has) return;
  const word = S.world.player.crouch ? 'ВСТАТЬ' : 'ПРИСЕСТЬ';
  if (ui.crouchBtn.textContent !== word) ui.crouchBtn.textContent = word;
  /* Знак стойки (отзыв 06.10, часть 7: «присесть только забыл»): присел
     ли и сколько слышно шаг — четыре деления. */
  if (ui.stance) {
    const st = stanceOf(S.world);
    const key = `${st.word}${st.bars}`;
    if (ui.stance.dataset.key !== key) {
      ui.stance.dataset.key = key;
      ui.stance.dataset.low = st.crouch ? '1' : '0';
      ui.stance.innerHTML = `<b>${st.word}</b><span>${'<i class="on"></i>'.repeat(st.bars)}${'<i></i>'.repeat(4 - st.bars)}</span><em>${st.loud}</em>`;
    }
  }
}

/*
 * ШКАЛА ЗАРЯДА ПОСОХА (06.10, src/mir/posoh.js): тонкая полоса над рядом
 * стихий — едет вместе с рядом при любой раскладке и не ложится на
 * кнопки. Риска — цена того, что в руке: правее заряда — не хватит.
 * Пусто — полоса красная и мигает (data-pust). Нет счётчика — спрятана.
 */
function syncZaryad() {
  if (!ui.zaryad) return;
  /* Пока действует договор начала v2 (src/derevnya2/nachalo.js), полосы
     заряда нет: перезарядка видна на иконках, а на экране одна шкала. */
  let dolya = S.world && dolyaDogovora(S.world) === null ? dolyaZaryada(S.world) : null;
  /* После договора (пять стихий) в мире начала полоса — только пока заряд
     не полон: полная полоса — вторая шкала на экране без новости. */
  if (dolya !== null && S.world.nachalo && dolya >= 0.999 && !posohPust(S.world)) dolya = null;
  if (dolya === null) {
    if (!ui.zaryad.hidden) ui.zaryad.hidden = true;
    zaryadPaneli(null, 0, false);
    return;
  }
  if (ui.zaryad.hidden) ui.zaryad.hidden = false;
  const p = S.world.player.posoh;
  const cena = cenaVRuke(S.world) / p.zapas;
  const key = `${Math.round(dolya * 200)}/${Math.round(cena * 100)}/${posohPust(S.world) ? 1 : 0}`;
  if (ui.zaryad.dataset.key === key) return;
  ui.zaryad.dataset.key = key;
  ui.zaryad.dataset.pust = posohPust(S.world) ? '1' : '0';
  ui.zaryad.style.setProperty('--zaryad', `${(dolya * 100).toFixed(1)}%`);
  ui.zaryad.style.setProperty('--cena', `${Math.min(100, cena * 100).toFixed(1)}%`);
  ui.zaryad.title = `ЗАРЯД ${Math.round(p.zaryad)}/${p.zapas} · В РУКЕ СТОИТ ${Math.round(cena * p.zapas)}`;
  zaryadPaneli(dolya, cena, posohPust(S.world));
}

/*
 * Тот же заряд — числами без единиц для нижней панели (style: panel.css,
 * 27.10): стрелка счётчика (вид «а») и наполнение кристалла ПУСК (вид «в»)
 * поворачиваются и наливаются через calc(var(--zd) * …), а проценты
 * #zaryad в угол не переводятся. Нет заряда — кристалл полный, стрелки нет.
 */
let padEl = null;
function zaryadPaneli(dolya, cena, pust) {
  if (!padEl) padEl = typeof document !== 'undefined' && document.getElementById ? document.getElementById('pad') : null;
  if (!padEl || !padEl.style || !padEl.dataset) return;
  const est = dolya === null ? 'net' : (pust ? 'pust' : 'est');
  const zd = dolya === null ? '1' : dolya.toFixed(3);
  const cd = Math.min(1, cena).toFixed(3);
  if (padEl.dataset.zaryad === est && padEl.dataset.zd === zd && padEl.dataset.cd === cd) return;
  padEl.dataset.zaryad = est;
  padEl.dataset.zd = zd;
  padEl.dataset.cd = cd;
  padEl.style.setProperty('--zd', zd);
  padEl.style.setProperty('--cd', cd);
  if (ui.zaryad.style) { ui.zaryad.style.setProperty('--zd', zd); ui.zaryad.style.setProperty('--cd', cd); }
}
