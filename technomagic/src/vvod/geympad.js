/*
 * ТЕХНОМАГИЯ — геймпад (Gamepad API, стандартная раскладка Xbox / PlayStation).
 *
 * Без DOM: модуль получает функцию, отдающую список геймпадов (в браузере —
 * navigator.getGamepads, в прогоне — заглушка, tests/geympad.mjs), и раз в
 * кадр превращает его в то же сырое состояние, что дают клавиши и пальцы:
 * ось хода, угол прицела и нажатия. Дальше геймпад едет теми же дверями, что
 * клавиатура (src/input.js → src/vvod/knopki-namerenie.js → мир).
 *
 * РАСКЛАДКА (решение 06.10; та же логика, что у клавиатуры: стрелки — стихии,
 * правый шифт — молния, значит крестовина — стихии, правый бампер — молния):
 *
 *   левый стик        идти
 *   правый стик       целиться (с зажатым LB — поворот и приближение камеры)
 *   A / ×             ПУСК — выпустить набранное
 *   B / ○             СБРОС набранного; в разговоре — уйти
 *   X / □             УДАР посохом
 *   Y / △             ПРЫГАТЬ
 *   ◀ ▲ ▶ ▼ крестовина огонь, вода, ветер, земля (как ← ↑ → ↓ на клавиатуре)
 *   RB / R1           молния (как правый ⇧)
 *   LB / L1 коротко   ГОВОРИТЬ с жителем; зажат — камера правым стиком
 *   LT / L2           ПРИСЕСТЬ
 *   RT / R2 держать   тактическая пауза: время стоит, набирай и целься;
 *                     отпустил — выпустил (src/vvod/taktika.js)
 *   Start / Options   пауза-меню
 *   Back / Share      книга
 *   L3 (нажать стик)  монета
 *   R3                следующая цель (как Tab)
 *
 *   В разговоре:  ▲ ▼ — выбрать ответ, A — ответить, B — уйти.
 *   На экране между попытками: A — главная кнопка, X — вторая, Y — «Проще».
 *
 * Подключение и отключение — на лету: геймпад читается каждый кадр заново,
 * пропал — оси в ноль, зажатое отпущено (ни одна кнопка не залипает).
 */

/* Индексы стандартной раскладки (W3C Gamepad, «standard» mapping). */
export const KNOPKA = {
  A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7,
  BACK: 8, START: 9, L3: 10, R3: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15,
};
const IMENA = Object.fromEntries(Object.entries(KNOPKA).map(([k, v]) => [v, k]));

/*
 * Мёртвая зона — радиальная, по длине отклонения, а не по каждой оси: у
 * квадратной стик по диагонали «липнет» к осям. 0.22 — у потёртого стика
 * покой гуляет до 0.15–0.2; меньше — герой ползёт сам (контроль в тесте).
 * После зоны ход пересчитывается с нуля, чтобы не было рывка на границе.
 */
export const MERTVAYA = 0.22;
/* Изменяемая копия — для поломки в проверке (tests/geympad.mjs: без мёртвой
   зоны герой ползёт от дрожи стика). Игра её не меняет. */
export const STIK = { mertvaya: MERTVAYA };
/* Курок — аналоговый: нажат с 0.5, отпущен ниже 0.35 (без дребезга). */
const KUROK_NAZHAT = 0.5;
const KUROK_OTPUSHCHEN = 0.35;
/* LB короче этого и без камеры — «говорить»; дольше — просто держали. */
export const LB_TAP_MS = 450;

export function stik(x, y, mertvaya = MERTVAYA) {
  const len = Math.hypot(x, y);
  if (!(len > mertvaya)) return { x: 0, y: 0, len: 0 };
  const k = Math.min(1, (len - mertvaya) / Math.max(1e-6, 1 - mertvaya)) / len;
  return { x: x * k, y: y * k, len: len * k };
}

/* Значки на подсказках: семейство по имени устройства (id геймпада). */
export const ZNAKI = {
  xbox: {
    A: 'A', B: 'B', X: 'X', Y: 'Y', LB: 'LB', RB: 'RB', LT: 'LT', RT: 'RT',
    BACK: '⧉', START: '☰', L3: 'L3', R3: 'R3', UP: '▲', DOWN: '▼', LEFT: '◀', RIGHT: '▶',
  },
  ps: {
    A: '×', B: '○', X: '□', Y: '△', LB: 'L1', RB: 'R1', LT: 'L2', RT: 'R2',
    BACK: 'SHARE', START: 'OPTIONS', L3: 'L3', R3: 'R3', UP: '▲', DOWN: '▼', LEFT: '◀', RIGHT: '▶',
  },
  /* Nintendo: стандартная раскладка — по месту, а подписи на кнопках другие. */
  nintendo: {
    A: 'B', B: 'A', X: 'Y', Y: 'X', LB: 'L', RB: 'R', LT: 'ZL', RT: 'ZR',
    BACK: '−', START: '+', L3: 'L3', R3: 'R3', UP: '▲', DOWN: '▼', LEFT: '◀', RIGHT: '▶',
  },
};

export function semeystvo(id = '') {
  /* «Xbox Wireless Controller» — сначала Xbox: у PS4 в Chrome имя тоже
     «Wireless Controller», различает их только Vendor (054c — Sony). */
  if (/xbox|xinput|045e/i.test(id)) return 'xbox';
  if (/054c|playstation|dualshock|dualsense|wireless controller/i.test(id)) return 'ps';
  if (/057e|nintendo|switch|joy-con|pro controller/i.test(id)) return 'nintendo';
  return 'xbox';
}

/*
 * Что значит кнопка — зависит от того, где игрок. ctx:
 *   kniga    — открыта книга или журнал заданий;
 *   ekran    — открыт экран между попытками (звонок, пауза, смерть, итог);
 *   razgovor — открыта полоса разговора с ответами;
 * Возвращает код нажатия: обычные коды (Fire, Dump, ElemFire…) — те же,
 * что дают клавиши и кнопки на экране, их разбирает игра как есть;
 * особые (Talk*, Veil*, Proshe, Taktika*) разбирает src/glavnoe/geympad.js.
 */
export function padKod(imya, ctx = {}) {
  /* Книга или журнал заданий поверх игры: B и Start закрывают, A
     раскрывает страницу «как управлять»; стики листают (glavnoe/geympad.js). */
  /* Отпущенный курок снимает тактическую паузу где угодно: иначе она
     осталась бы включённой за открытой книгой. */
  if (imya === 'RTup') return 'TaktikaOff';
  if (ctx.kniga) return { B: 'Escape', START: 'Escape', BACK: 'KeyB', A: 'KnigaSkhema' }[imya] || null;
  if (ctx.ekran) {
    return {
      A: 'VeilAction', X: 'VeilSecond', Y: 'Proshe', START: 'Escape', BACK: 'KeyB', B: 'Escape',
    }[imya] || null;
  }
  if (ctx.razgovor) {
    const v = { A: 'TalkSay', B: 'TalkLeave', UP: 'TalkUp', DOWN: 'TalkDown', LBtap: 'TalkLeave' }[imya];
    if (v) return v;
  }
  return {
    A: 'Fire',
    B: 'Dump',
    X: 'Strike',
    Y: 'Jump',
    LEFT: 'ElemFire',
    UP: 'ElemWater',
    RIGHT: 'ElemWind',
    DOWN: 'ElemEarth',
    RB: 'ElemBolt',
    LT: 'Crouch',
    RT: 'TaktikaOn',
    LBtap: 'Talk',
    START: 'Escape',
    BACK: 'KeyB',
    L3: 'Coin',
    R3: 'Tab',
  }[imya] || null;
}

/*
 * Геймпад как источник: poll() раз в кадр.
 *   getPads   — () => список (navigator.getGamepads или заглушка);
 *   mertvaya  — мёртвая зона (по умолчанию STIK.mertvaya);
 *   now       — часы в мс (по умолчанию performance.now).
 * Отдаёт { est, id, semya, hod, pricel, derzhit(imya), nazhatiya[] } —
 * nazhatiya это края нажатий за этот кадр: имена кнопок, плюс LBtap (LB
 * отпущен коротко и камеру не крутили) и RTup (курок отпущен).
 */
export function createGamepad({ getPads, mertvaya, now = () => performance.now() } = {}) {
  let held = new Set();
  let lbAt = 0;
  let lbCam = false;
  let index = null;
  const empty = { est: false, id: '', semya: 'xbox', hod: { x: 0, y: 0, len: 0 }, pricel: { x: 0, y: 0, len: 0 },
    derzhit: () => false, nazhatiya: [], aktivnost: false };

  function pick() {
    let list = null;
    try { list = getPads ? getPads() : null; } catch { list = null; }
    if (!list) return null;
    /* Тот же, что был, если ещё здесь; иначе первый подключённый. */
    if (index !== null && list[index] && list[index].connected !== false) return list[index];
    for (let i = 0; i < list.length; i += 1) {
      if (list[i] && list[i].connected !== false) { index = i; return list[i]; }
    }
    index = null;
    return null;
  }

  function poll() {
    const pad = pick();
    if (!pad) {
      /* Пропал посреди игры: всё отпущено, оси в ноль — ничего не залипает. */
      held = new Set();
      lbCam = false;
      return empty;
    }
    const buttons = pad.buttons || [];
    const axes = pad.axes || [];
    const next = new Set();
    for (let i = 0; i < buttons.length && i < 17; i += 1) {
      const name = IMENA[i];
      if (!name) continue;
      const b = buttons[i];
      const pressed = typeof b === 'object' ? Boolean(b.pressed) : Number(b) > 0.5;
      /* Бывает курок без value (только pressed) — тогда он цифровой. */
      const value = typeof b === 'object' ? (b.value || (pressed ? 1 : 0)) : Number(b) || 0;
      if (name === 'LT' || name === 'RT') {
        if (value > (held.has(name) ? KUROK_OTPUSHCHEN : KUROK_NAZHAT)) next.add(name);
      } else if (pressed) next.add(name);
    }
    const dz = mertvaya ?? STIK.mertvaya;
    const hod = stik(axes[0] || 0, axes[1] || 0, dz);
    const pricel = stik(axes[2] || 0, axes[3] || 0, dz);

    const nazhatiya = [];
    for (const name of next) if (!held.has(name)) nazhatiya.push(name);
    if (next.has('LB') && !held.has('LB')) { lbAt = now(); lbCam = false; }
    if (next.has('LB') && pricel.len > 0) lbCam = true;
    if (!next.has('LB') && held.has('LB')) {
      if (!lbCam && now() - lbAt < LB_TAP_MS) nazhatiya.push('LBtap');
      lbCam = false;
    }
    if (!next.has('RT') && held.has('RT')) nazhatiya.push('RTup');
    held = next;

    return {
      est: true,
      id: pad.id || '',
      semya: semeystvo(pad.id || ''),
      hod,
      pricel,
      derzhit: (name) => held.has(name),
      nazhatiya,
      /* Было ли что-то от человека: для «последний ввод — геймпад». */
      aktivnost: nazhatiya.length > 0 || hod.len > 0 || pricel.len > 0,
    };
  }

  return { poll };
}

/*
 * Нажатия геймпада за кадр → коды игры. Обычные коды кладутся в input
 * (input.press) и разбираются игрой как клавиши; особые возвращаются
 * списком — их разбирает экран (src/glavnoe/geympad.js). Прогон в Node
 * (tests/geympad.mjs) зовёт эту же функцию.
 */
export const OSOBYE = new Set(['KnigaSkhema', 'VeilAction', 'VeilSecond', 'Proshe', 'TalkSay', 'TalkLeave', 'TalkUp', 'TalkDown', 'TaktikaOn', 'TaktikaOff']);

export function padVKody(input, ctx) {
  const osobye = [];
  for (const imya of input.padNazhatiya()) {
    const kod = padKod(imya, ctx);
    if (!kod) continue;
    if (OSOBYE.has(kod)) osobye.push(kod);
    else input.press(kod);
  }
  return osobye;
}
