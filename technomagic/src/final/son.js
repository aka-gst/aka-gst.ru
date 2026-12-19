/*
 * СОН ВЕРХОВНОГО — БОЙ С ХОЗЯЙКОЙ (этап 12, 27.10; канон — docs/SYUZHET.md
 * §3.4 пп.2–4; сила — src/final/vedomost.js).
 *
 * Малый отдельный этаж, без большой карты: через подключение (тройки) герой
 * входит в сон Верховного, а в нём — кухня Хозяйки, лица «Облмагсбыта».
 * Хозяйка Лавки прошлого и лицо сбыта — одно лицо (src/derevnya2/lavka.js):
 * в деревне она торговала памятью, здесь показывает, сколько ты ей продал.
 *
 * Устройство (снизу вверх, герой входит снизу):
 *   ОПОРЫ      ряды силового поля поперёк зала, у каждого свой щиток на
 *              стене со стороны героя (src/mir/pitanie.js, свои цепи). Опора
 *              — то, что герой продал (vedomost.js, silaBossa.opor). Щиток
 *              следующей опоры виден только из-за предыдущей.
 *   ХОЗЯЙКА    за последней опорой, у белой двери (выход — «Мемория»).
 *   КОНТРОЛЁРЫ по одному за задание сбыту — у неё, за последней опорой.
 *   ПЕРЕРАСЧЁТ долг откатами: раз в N с она откатывает героя на M секунд
 *              назад (sonShag, ниже) — открытые опоры остаются открытыми.
 *
 * Те же механики, разные руки: маг — молния в щиток (громко); вор —
 * втянуть ток у щитка или поля (тихо, src/vor/karman.js); воин — удар
 * посохом по щитку (src/mir/udar.js, VESHCHI); шептун — захват контролёра
 * против своих (src/sheptun/). Посох с тремя руками и всеми стихиями — у
 * всех: 3-е прохождение.
 *
 * Проверка — tests/final-son.mjs (боты мага и вора, сила числами, контроли).
 */

import { fromAscii, TILE, TILE_SIZE } from '../level.js';
import { ELEMENT_ORDER } from '../vendor/khimiya@1.4.1/magic.js';

export const SON = {
  shirina: 15,
  sekciya: 3,        /* рядов пола между опорами */
  on: true,          /* поломка для проверки: false — перерасчёта нет */
};

const W = SON.shirina;
const CX = (W - 1) / 2;

/*
 * Собрать этаж сна по силе (silaBossa). Ответ — уровень с полем son:
 *   { sila, opory: [{ id, panel: [x,y], ryad: y }], hozyaika: [x,y], dver: [x,y] }.
 */
export function sobratSon(sila) {
  const opor = Math.max(1, Math.min(5, sila.opor | 0));
  const kontr = Math.max(0, Math.min(2, sila.kontrolyorov | 0));
  const stena = '#'.repeat(W);
  const pustoy = () => `#${'.'.repeat(W - 2)}#`;
  const zamenit = (s, x, c) => s.slice(0, x) + c + s.slice(x + 1);
  const rows = [stena];
  /* Верх: белая дверь, Хозяйка, контролёры по бокам от неё. */
  rows.push(zamenit(pustoy(), CX, 'X'));
  let r = pustoy();
  r = zamenit(r, CX, 'c');
  if (kontr >= 1) r = zamenit(r, CX - 4, 't');
  if (kontr >= 2) r = zamenit(r, CX + 4, 't');
  rows.push(r);
  rows.push(pustoy());
  const opory = [];
  for (let i = opor; i >= 1; i -= 1) {
    /* Ряд поля: металл со щелью из трёх клеток силового поля посередине. */
    rows.push(`#${'M'.repeat(CX - 2)}FFF${'M'.repeat(CX - 2)}#`);
    const ryad = rows.length - 1;
    /* Секция под ним: щиток на стене (слева, справа — по очереди). */
    const levo = i % 2 === 1;
    const px = levo ? 1 : W - 2;
    const py = ryad + 1;
    for (let k = 0; k < SON.sekciya; k += 1) {
      let s = pustoy();
      if (k === 0) s = zamenit(s, px, 'E');
      rows.push(s);
    }
    opory.unshift({ id: `opora-${i}`, panel: [px, py], ryad, n: i });
  }
  /* Вход — в нижней секции, посередине. */
  const niz = rows.length - 1;
  rows[niz] = zamenit(rows[niz], CX, '@');
  rows.push(stena);
  const level = fromAscii(rows, {
    title: 'СОН ВЕРХОВНОГО',
    elements: [...ELEMENT_ORDER],
    stack: 3,
    spawnAngle: 6,
    circuits: opory.map((o) => ({ id: o.id, panels: [o.panel], area: [CX - 1, o.ryad, CX + 1, o.ryad], alarm: false })),
  });
  level.openExit = true;
  level.shareable = false;
  level.kodNeNuzhen = 'son';
  level.prohod = 3;
  /* Навыки и глаголы званий (вор крадёт только при навыках на этаже). */
  level.navyki = true;
  /* Хозяйка — житель-фигура (тот же облик, что в Лавке). */
  level.son = {
    sila: { ...sila, opor, kontrolyorov: kontr },
    opory,
    hozyaika: [CX, 2],
    dver: [CX, 1],
  };
  /* Вид (этап 24, модель Глаз): банка Верховного у белой двери, у северной
     стены, слева от неё (на общем ракурсе — выше и левее двери). Клеток не
     заводит — клетка пола остаётся полом (src/view3d/scena/vid-mira.js,
     места; грузится лениво, только во сне). */
  level.vidMira = {
    mesta: [{ id: 'mir/banka_verhovnogo', at: [CX - 1, 1], stena: 'n', prozrachno: true, svetMat: 0.7, svet: [0.35, 0.95, 0.85] }],
  };
  return level;
}

/* Сколько опор ещё под током. */
export function oporStoit(world) {
  const s = world.level && world.level.son;
  if (!s) return 0;
  return s.opory.filter((o) => {
    const c = (world.circuits || []).find((k) => k.id === o.id);
    return c && c.powered;
  }).length;
}

/*
 * Кадр сна: перерасчёт Хозяйки и «сила кончилась». Зовёт игра после
 * update (src/glavnoe/final.js) и бот проверки (observe) — одна функция.
 * События: son-pereraschet { nazad }, son-sila-konchilas.
 */
export function sonShag(world, dt) {
  const s = world.level && world.level.son;
  if (!s || world.state !== 'play') return;
  const p = world.player;
  if (!world.son) world.son = { t: 0, sled: [], doPereraschyota: s.sila.kazhdye || 0, pereraschyotov: 0, slomana: false };
  const z = world.son;
  z.t += dt;
  /* След героя — для отката: точка раз в 0,25 с, хвост на 10 с. */
  if (!z.sled.length || z.t - z.sled[z.sled.length - 1].t >= 0.25) {
    z.sled.push({ t: z.t, x: p.x, y: p.y });
    while (z.sled.length && z.t - z.sled[0].t > 10.5) z.sled.shift();
  }
  const stoit = oporStoit(world);
  if (!stoit && !z.slomana) {
    z.slomana = true;
    world.events.push({ type: 'son-sila-konchilas', x: s.hozyaika[0] * TILE_SIZE, y: s.hozyaika[1] * TILE_SIZE });
  }
  if (!SON.on || !s.sila.otkat || !s.sila.kazhdye || z.slomana || !p.alive) return;
  z.doPereraschyota -= dt;
  if (z.doPereraschyota > 0) return;
  z.doPereraschyota = s.sila.kazhdye;
  const cel = z.t - s.sila.otkat;
  const tochka = z.sled.find((q) => q.t >= cel) || z.sled[0];
  if (!tochka) return;
  /* Не в клетку под током (поле могло встать там, где герой стоял). */
  const kl = Math.floor(tochka.y / TILE_SIZE) * world.w + Math.floor(tochka.x / TILE_SIZE);
  if (world.tiles[kl] === TILE.FORCE) return;
  p.x = tochka.x;
  p.y = tochka.y;
  p.vx = 0;
  p.vy = 0;
  z.pereraschyotov += 1;
  world.events.push({ type: 'son-pereraschet', nazad: s.sila.otkat, n: z.pereraschyotov, x: p.x, y: p.y });
}
