/*
 * ФАЙЛ ИГРЫ (ТехноМагия) — прокладка «мир» для общего модуля khimiya
 * (свод п.38а; модуль — src/vendor/khimiya@1.4.1/, интерфейс — его mir.js).
 *
 * С v1.1.0 живой мир — лужа, пожар, лёд, грязь, пар, масло; разряд по воде
 * и железу; цепочки разрушения; что сделает удар или толчок с вещью;
 * последствия — живёт в модуле и не знает игры. Модуль получает «мир»
 * параметром; этот файл строит его из мира игры: сетка уровня (world.tiles,
 * level.js), хранение поля (world.ground, groundLife, …), тела, физика
 * Rapier, звук и частицы, отложенные шаги, ров, щиток, навыки.
 *
 * Мир строится один раз на мир игры и живёт в WeakMap, а не в поле мира:
 * кольцо отката (src/kolco/snimok.js) копирует мир целиком и падает на
 * функции в нём — и правильно падает. Все поля читаются в момент вызова
 * (геттеры): мир игры меняет свои массивы и списки на ходу.
 *
 * Здесь же — обёртки «по-старому» (world первым параметром) для всех,
 * кто звал эти правила до переноса: игра и её проверки переезда не
 * замечают. Править правила — в модуле, новым тегом; здесь — только мост.
 */

import { TILE, TILE_SIZE, predmetKletki, weakTo, blocksMove } from './level.js';
import { proverkaMira } from './vendor/khimiya@1.4.1/mir.js';
import { polKletok, fiksPol } from './vendor/khimiya@1.4.1/pole.js';
import * as KLETKI from './vendor/khimiya@1.4.1/kletki.js';
import * as MASLO_M from './vendor/khimiya@1.4.1/maslo.js';
import * as ZHIZN from './vendor/khimiya@1.4.1/zhizn.js';
import * as RAZRYAD from './vendor/khimiya@1.4.1/razryad.js';
import { emitNoise, spark, splash } from './mir/zvuk-chasticy.js';
import { addCloud } from './field.js';
import { schedule } from './mir/cepochka.js';
import { naborNesgoraemyh } from './nesgoraemye.js';
import { layDown, plunge } from './mir/sled.js';
import { discharge } from './mir/razryad.js';
import {
  creditConsequence, circuitOfPanel, setCircuit, setPower, raiseOperationAlarm,
} from './mir/pitanie.js';
/* Навык «Алхимия» (src/navyki/): пар и пожар от реакций крупнее. */
import { alhimiyaMnozhitel } from './navyki/model.js';
import { impuls, zadatSkorost, tolchokVVerh } from './obekty/fizika.js';
import { VIDY } from './obekty/obekt.js';
import { pometitOgonPredmeta } from './mir/potok.js';

/* Имена клеток модуля (pol.js, постоянный пол рва) — в TILE игры: опечатка
   падает при загрузке, а не на первой луже (п.7р). */
polKletok(TILE);
fiksPol(TILE);

/* Тела в постоянном порядке: герой, стража, жители, заложник. */
function vseTela(world) {
  return [world.player, ...world.enemies, ...world.civilians, ...(world.hostage ? [world.hostage] : [])];
}

/*
 * Щиток замкнули или взломали (модуль решил «точно» — взлом составом с
 * разрядом — и поставил задержку клетки). Питание, цепь, тревога, вид —
 * игра. Дословно бывшая ветка pitanie из src/mir/posledstviya.js.
 */
function pitanieShchitka(world, { at, x, y, tile, tochno: точно }) {
  const circuit = circuitOfPanel(world, at);
  if (circuit) setCircuit(world, circuit, !circuit.powered);
  else setPower(world, !world.powered);
  world.events.push({ type: 'panel', x, y, точно, circuit: circuit ? circuit.id : null });

  if (точно) {
    /* Взломанный щиток остаётся на месте: тихо и обратимо. */
    world.tiles[at] = tile;
    world.rebake = true;
    spark(world, x, y, 0, 1.2, 8, '#9fe8ff', 90);
    return;
  }

  spark(world, x, y, 0, 3.2, 22, '#ffe14d', 260);
  spark(world, x, y, 0, 3.2, 14, '#9fe8ff', 200);
  emitNoise(world, x, y, 360, 'panel');
  if (!circuit || circuit.alarm) raiseOperationAlarm(world, 'panel', false, x, y);
  world.fx.flash = Math.max(world.fx.flash, 0.3);
}

function sozdatMir(world) {
  /* Несгораемые клетки (src/nesgoraemye.js): для правил химии — дорога. */
  const nes = naborNesgoraemyh(world);
  const pole = {
    get vid() { return world.ground; },
    get zhizn() { return world.groundLife; },
    get vozrast() { return world.groundAge; },
    get krasnyyLed() { return world.krovLed; },
    get maslo() { return world.masloPol; },
    get derzhit() { return world.tileHold; },
  };
  return proverkaMira({
    get w() { return world.w; },
    get h() { return world.h; },
    kletka: TILE_SIZE,
    TILE,
    vidKletki: nes.size ? (i) => (nes.has(i) ? TILE.DOROGA : world.tiles[i]) : (i) => world.tiles[i],
    zadatVidKletki: (i, v) => { world.tiles[i] = v; world.rebake = true; },
    predmet: predmetKletki,
    slabosti: weakTo,
    neProyti: blocksMove,
    pole,
    get khim() { return world.khim; },
    get masloSlovo() { return world.masloSlovo; },
    set masloSlovo(v) { world.masloSlovo = v; },
    chasy: () => world.clock,
    ruk: () => world.casting || 0,
    tela: (x, y, r) => {
      const vse = vseTela(world);
      if (r === undefined) return vse;
      return vse.filter((b) => b && Math.hypot(b.x - x, b.y - y) <= r);
    },
    igrok: () => world.player,
    veshchi: () => world.obekty,
    tolknut: (o, nx, ny, j) => impuls(o, nx, ny, j),
    tolknutVerh: (o, nx, ny, v) => tolchokVVerh(o, nx, ny, v),
    podbrosit: (o, vz) => zadatSkorost(o, o.vx, o.vy, vz),
    ogonyok: (o) => Boolean(VIDY[o.vid].ogon),
    sobytie: (e) => { world.events.push(e); },
    iskry: (x, y, ugol, razbros, skolko, cvet, skorost) => spark(world, x, y, ugol, razbros, skolko, cvet, skorost),
    shum: (x, y, r, istochnik) => emitNoise(world, x, y, r, istochnik),
    bryzgi: (x, y, r) => splash(world, x, y, r),
    tryaska: (n) => { world.fx.shake = Math.max(world.fx.shake, n); },
    vspyshka: (n) => { world.fx.flash = Math.max(world.fx.flash, n); },
    zamiranie: (n) => { world.fx.hitstop = Math.max(world.fx.hitstop, n); },
    oblako: (x, y, r, vid) => addCloud(world, x, y, r, vid),
    oblaka: () => world.clouds,
    pozzhe: (s, fn) => schedule(world, s, fn),
    /* Пламя сгоревшего предмета (копна, куст, стол: у вещества своя жизнь)
       помечается — над ним стоит восходящий поток (src/mir/potok.js). */
    polozhit: (kletki, veshchestvo, tochka, sila) => {
      pometitOgonPredmeta(world, kletki, veshchestvo);
      return layDown(world, kletki, veshchestvo, tochka, sila);
    },
    razryad: (x, y, veshchestvo) => discharge(world, x, y, veshchestvo),
    naBereg: () => plunge(world),
    zasluga: (imya, x, y) => creditConsequence(world, imya, x, y),
    pitanie: (m) => pitanieShchitka(world, m),
    mnozhitel: () => alhimiyaMnozhitel(world),
  });
}

const MIRY = new WeakMap();
/* «Мир» модуля для мира игры (один на мир, строится при первом вызове). */
export function mir(world) {
  let m = MIRY.get(world);
  if (!m) {
    m = sozdatMir(world);
    MIRY.set(world, m);
  }
  return m;
}

/* Правило модуля с миром игры первым параметром — как звали до переноса.
   Объявлением функции, а не стрелкой: field.js и прочие зовут её при своей
   загрузке, а кольцо импортов может загрузить их раньше этого файла. */
export function naMire(f) {
  return (world, ...a) => f(mir(world), ...a);
}

/* Состояния предметов на клетках (модуль: kletki.js). */
export const pervyyUdar = naMire(KLETKI.pervyyUdar);
export const materialKletki = naMire(KLETKI.materialKletki);
export const zapis = naMire(KLETKI.zapis);
export const sohranit = naMire(KLETKI.sohranit);
export const sbrosit = naMire(KLETKI.sbrosit);
export const peremestit = naMire(KLETKI.peremestit);
export const centr = naMire(KLETKI.centr);
export const sosedi = naMire(KLETKI.sosedi);
export const vKruge = naMire(KLETKI.vKruge);
export const smochitKletku = naMire(KLETKI.smochitKletku);
export const ohladitKletku = naMire(KLETKI.ohladitKletku);
export const namaslitKletku = naMire(KLETKI.namaslitKletku);
export const mokrye = naMire(KLETKI.mokrye);
export const zaryaditKletku = naMire(KLETKI.zaryaditKletku);
export const vlagaKletki = naMire(KLETKI.vlagaKletki);
export { PROVODIT_MATERIAL, LED_NE_VEDYOT, POD_VODOY } from './vendor/khimiya@1.4.1/kletki.js';

/* Ток по цепи предметов до приёмника (модуль: razryad.js, v1.2.0). */
export const cepPoPredmetam = naMire(RAZRYAD.cepPoPredmetam);
export const zamknuta = naMire(RAZRYAD.zamknuta);
export { CEP_PO_PREDMETAM } from './vendor/khimiya@1.4.1/razryad.js';

/* Масло (модуль: maslo.js). */
export const shagMasla = naMire(MASLO_M.shagMasla);
export const promaslit = naMire(MASLO_M.promaslit);
export const plamyaRyadom = naMire(MASLO_M.plamyaRyadom);
export const razlitMaslo = naMire(MASLO_M.razlitMaslo);
export const gorit = naMire(MASLO_M.gorit);
export { dolgoGorit, MASLO, MASLO_VESHCHESTVO, VODA, GORIT, POSHLO } from './vendor/khimiya@1.4.1/maslo.js';

/* Шаг химии предметов на клетках (модуль: zhizn.js). */
export const shagHimii = naMire(ZHIZN.shagHimii);
export { POZHAR_GREET } from './vendor/khimiya@1.4.1/zhizn.js';

/* Погасить горящий предмет (вор уносит огонь, src/vor/karman.js) — правило модуля. */
export { potushit } from './vendor/khimiya@1.4.1/pravila-ogon.js';

/* Последствия разрушения (модуль: posledstviya.js). */
export { POSLEDSTVIYA } from './vendor/khimiya@1.4.1/posledstviya.js';
