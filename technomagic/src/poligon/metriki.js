/*
 * МЕТРИКИ ГЕРОЯ — числа из констант мира, а не вписанные руками (26.10,
 * разбор учебников: «масштаб проверяется героем и его движением до
 * отделки»; Totten, Galuzin, Unity level design). По ним режем проходы
 * деревни: таблица — docs/METRIKI-GEROYA.md, этаж-полигон — `?poligon`
 * (src/poligon/uroven.js), проверка поведением — tests/poligon.mjs.
 *
 * Клетка — 32 точки, ≈ 1,5 м (допущение от роста героя, docs/DEREVNYA-V2.md).
 * Всё, что здесь сказано, полигон показывает подписями, а тест сверяет с
 * тем, что герой делает в мире: подпись не может разойтись с числом,
 * потому что делается из него же.
 */

import { TILE_SIZE } from '../level.js';
import { PLAYER_SPEED, BODY } from '../mir/konstanty.js';
import { VYSOTA, LAND_TIME, CRAWL_TIME, CROUCH_PACE } from '../mir/vysota.js';
import { UDAR } from '../mir/udar.js';
import { FORMS, spellOf } from '../vendor/khimiya@1.4.1/magic.js';
/* Перемещение (этап 5, 27.10): планирование, поток, ветер под ноги, рывок. */
import { POLYOT, PLAN, VETER } from '../mir/polyot.js';
import { POTOK } from '../mir/potok.js';
import { RYVOK } from '../mir/ryvok.js';

const T = TILE_SIZE;
export const METROV_V_KLETKE = 1.5;
const kl = (px) => px / T;
/* «2,5» — запятая, как в остальных подписях игры. */
export const chislo = (v, znakov = 1) => {
  const s = Number(v).toFixed(znakov).replace(/\.?0+$/, '');
  return s.replace('.', ',');
};

/* Запас на отрыв: бот (и человек) отрывается не ровно на краю. Прыжок
   засчитан, если приземлился дальше щели не меньше чем на этот запас. */
export const ZAPAS_OTRYVA = 0.35;

export const STIHII_METRIK = [
  ['fire', 'ОГОНЬ'], ['water', 'ВОДА'], ['wind', 'ВЕТЕР'], ['earth', 'ЗЕМЛЯ'], ['bolt', 'МОЛНИЯ'],
];

export function metrikiGeroya() {
  const beg = kl(PLAYER_SPEED);
  /* В прыжке с разбега скорость почти не меняется (airControl), поэтому
     дальность — скорость бега × время в воздухе. */
  const pryzhok = beg * VYSOTA.jumpAir;
  const plevok = Object.fromEntries(STIHII_METRIK.map(([el]) => {
    const f = spellOf([el]).form;
    return [el, kl(f.speed * f.life)];
  }));
  const ogon2 = spellOf(['fire', 'fire']).form;
  return {
    beg,                                         /* клеток в секунду */
    prisyad: beg * CROUCH_PACE,
    pryzhok,                                     /* клеток в воздухе с разбега */
    pryzhokRazbegOt: VYSOTA.jumpRun * beg,       /* с какой скорости считается разбег */
    pereprygnetOgon: (n) => n + ZAPAS_OTRYVA <= pryzhok,
    maxShchelOgon: Math.floor(pryzhok - ZAPAS_OTRYVA),
    pryzhokSMesta: 0,                            /* на месте — вверх, вперёд не уносит */
    /* Через обрыв, ров и пропасть прыжок не переносит: в воздухе обрыв
       ловит (src/mir/obryv.js), вода и пропасть — стена для тела. */
    shchelObryv: 0,
    stupen: VYSOTA.maxStep,                      /* на сколько ступеней за раз */
    stupenMetrov: [0, 1, 3],                     /* пол, бочка/стол/плетень, крыша — src/mir/vysota-vzglyad.js */
    padenieSOglusheniem: VYSOTA.fallFrom,        /* с какой ступени падение оглушает */
    oglushenie: LAND_TIME,
    okno: CRAWL_TIME,
    telo: kl(BODY * 2),                          /* ширина тела героя и стража, клеток */
    prohodMin: 1,                                /* клеток: тело уже клетки — проходит любой проход в клетку */
    udar: kl(UDAR.reach),
    plevok,
    sgustokOgnya: kl(ogon2.speed * ogon2.life),
    vydoh: kl(FORMS.cone.reach),
    vspyshka: kl(FORMS.nova.radius),
    luch: kl(FORMS.beam.range),
    /* Магическое перемещение (src/mir/polyot.js, potok.js, ryvok.js). С
       крыши — 2 ступени снижения по PLAN.spusk на скорости PLAN.temp. */
    planKryshi: beg * PLAN.temp * (2 / PLAN.spusk),
    potokDo: POTOK.hMax,
    veter2: beg * VETER.pryzhok.temp * ((2 * VETER.pryzhok.vh) / POLYOT.g),
    veter3: beg * VETER.polyot.temp * (VETER.polyot.h / VETER.polyot.vh + VETER.polyot.derzhat),
    ryvok: kl(RYVOK.dal),
    ryvokCena: RYVOK.cena,
  };
}

/* Подписи стендов — из тех же чисел. Без точки в конце. */
export function podpisiMetrik(m = metrikiGeroya()) {
  return {
    shchel: (n) => `ОГОНЬ ${n} КЛ — ${m.pereprygnetOgon(n) ? 'ПЕРЕПРЫГНЕШЬ' : 'НЕ ПЕРЕПРЫГНЕШЬ'}`,
    pryzhok: `ПРЫЖОК С РАЗБЕГА ${chislo(m.pryzhok)} КЛ`,
    rov: 'РОВ 1 КЛ — ПРЫЖОК НЕ ПЕРЕНОСИТ',
    bochka: `БОЧКА ${m.stupenMetrov[1]} М — ЗАЛЕЗЕШЬ`,
    krysha: `КРЫША ${m.stupenMetrov[2]} М — ТОЛЬКО С БОЧКИ`,
    kryshaSPola: 'КРЫША С ПОЛА — НЕТ',
    prohod: (n) => `ПРОХОД ${n} КЛ — ГЕРОЙ И СТРАЖ`,
    udar: `УДАР ${chislo(m.udar)}`,
    plevok: (el, imya) => `${imya} ${chislo(m.plevok[el])}`,
    beg: `БЕГ ${chislo(m.beg)} КЛ/С`,
  };
}

/* Таблица для docs/METRIKI-GEROYA.md — из тех же чисел (тест сверяет файл
   с ней, чтобы документ не разошёлся с игрой). Клетка ≈ 1,5 м. */
export function tablicaMetrik(m = metrikiGeroya()) {
  const kM = (v) => `${chislo(v)} кл ≈ ${chislo(v * METROV_V_KLETKE)} м`;
  const r = [
    ['бег', `${chislo(m.beg)} кл/с ≈ ${chislo(m.beg * METROV_V_KLETKE)} м/с`, 'PLAYER_SPEED'],
    ['присев', `${chislo(m.prisyad)} кл/с`, 'CROUCH_PACE'],
    ['прыжок с разбега, в воздухе', kM(m.pryzhok), 'PLAYER_SPEED × VYSOTA.jumpAir'],
    ['разбег — с какой скорости', `${chislo(m.pryzhokRazbegOt)} кл/с`, 'VYSOTA.jumpRun'],
    ['горящий пол — перепрыгнет', `${m.maxShchelOgon} кл, ${m.maxShchelOgon + 1} — нет`, `запас отрыва ${chislo(ZAPAS_OTRYVA, 2)} кл`],
    ['обрыв, ров, пропасть — перепрыгнет', `${m.shchelObryv} кл`, 'обрыв ловит в воздухе, вода и пропасть — стена'],
    ['прыжок с места', `${m.pryzhokSMesta} кл вперёд`, 'VYSOTA.hopTime'],
    ['залезает за раз', `${m.stupen} ступень`, 'VYSOTA.maxStep'],
    ['ступени', `пол ${m.stupenMetrov[0]} м · бочка, стол, плетень ${m.stupenMetrov[1]} м · крыша ${m.stupenMetrov[2]} м`, 'vysota-vzglyad.js'],
    ['падение с оглушением', `со ступени ${m.padenieSOglusheniem} (крыша), ${chislo(m.oglushenie, 2)} с`, 'VYSOTA.fallFrom, LAND_TIME'],
    ['планирование с крыши (прыжок зажат)', kM(m.planKryshi), 'PLAN.spusk, PLAN.temp'],
    ['поток над горящей копной', `до ${chislo(m.potokDo)} ступеней (крыша — 2)`, 'POTOK.hMax × сила огня'],
    ['два ветра под ноги (2 руки), с места', kM(m.veter2), 'VETER.pryzhok'],
    ['три ветра под ноги (3 руки), до планирования', kM(m.veter3), 'VETER.polyot'],
    ['рывок-молния', `${kM(m.ryvok)}, ${m.ryvokCena} заряда`, 'RYVOK.dal, RYVOK.cena'],
    ['пролезть в окно присев', `${chislo(m.okno)} с`, 'CRAWL_TIME'],
    ['ширина тела героя и стража', `${chislo(m.telo, 2)} кл`, 'BODY × 2'],
    ['самый узкий проход', `${m.prohodMin} кл — проходят оба`, 'тело уже клетки'],
    ['удар палкой', kM(m.udar), 'UDAR.reach'],
    ...STIHII_METRIK.map(([el, imya]) => [`плевок: ${imya.toLowerCase()}`, kM(m.plevok[el]), 'FORMS.spit × стихия']),
    ['сгусток (огонь+огонь)', kM(m.sgustokOgnya), 'FORMS.clot'],
    ['выдох (две разные)', kM(m.vydoh), 'FORMS.cone.reach'],
    ['вспышка (три разные), радиус', kM(m.vspyshka), 'FORMS.nova.radius'],
    ['луч (три одинаковые)', kM(m.luch), 'FORMS.beam.range'],
  ];
  return ['| мера | число | откуда |', '|---|---|---|', ...r.map((x) => `| ${x.join(' | ')} |`)].join('\n');
}
