/*
 * УЧАСТОК ДОБЫЧИ №3 (этап 6, ч.2, 27.10; узор 30 «пещера-выработка: данж
 * по стихиям», docs/KVESTY-KAK-DELAT.md §4Ж, нить банки). Место — выработка
 * в скале за подстанцией (src/derevnya2/novye-mesta.js, VYRABOTKA), изнанка
 * «Облмагсбыта»: откуда кристаллы. В весовой — брошенная банка «списано»;
 * три забоя на одну стихию (молния в щиток силовой, огонь в доски, земля в
 * завал), в каждом — запись сбыта; затопленный штрек к «сердцу горы»
 * проходится только парой (лёд или грязь) — это 2-е прохождение.
 *
 * Без дарителя, вслепую. 1-е — исходы по тому, что прочёл первым:
 *   akt      акт списания в забое земли: «клиент ушёл с процедуры — брак»;
 *   zhurnal  журнал в забое молнии: жила идёт из-под башни.
 * 2-е (условие): записи прочитаны в прошлый раз — исход только за водой:
 *   led / gryaz  штрек перейдён льдом или грязью, герой у «сердца горы».
 * 3-е (смысл): там же — запасные банки сбыта «под новых клиентов».
 * Провал: «сердце горы» разбито — жилы больше нет.
 */
import { VYRABOTKA } from '../derevnya2/novye-mesta.js';

const V = VYRABOTKA;
/* Записи — исход только 1-го: на 2-м и 3-м они прочитаны в прошлый раз. */
const PROCHYOL = (id) => ({ all: [{ prohod: 1 }, { bylo: 'zapiska', polya: { id } }] });
const DALNIY = { geroy: V.dalniy };
const CHEREZ = (kind) => ({ all: [DALNIY, { bylo: 'moat', gde: V.shtrek, polya: { kind } }] });
const U_AKT = { id: 'akt-spisaniya', nit: 'banka', svyaz: ['dom-po-dogovoru'] };
const U_ZHURNAL = { id: 'zhila-iz-podvala', nit: 'banka', svyaz: ['zhila-k-banke'] };
const U_SERDCE = { id: 'serdce-gory', nit: 'banka', svyaz: ['zhila-iz-podvala'] };
const U_ZAPAS = { id: 'zapasnye-banki', nit: 'banka', svyaz: ['akt-spisaniya'] };

export default {
  id: 'uchastok-dobychi',
  kod: 27,
  etazh: 'derevnya2',
  imya: 'УЧАСТОК ДОБЫЧИ №3',
  gildiya: null,
  nit: 'banka',
  dayot: null,
  must: false,
  blind: true,
  problema: 'kv.r.vyrabotka',
  zona: V.r,
  ishody: [
    { id: 'akt', esli: PROCHYOL('vyr.akt'), vid: 'auto', ozhid: 'hitrost', uliki: [U_AKT] },
    { id: 'zhurnal', esli: PROCHYOL('vyr.zhurnal'), vid: 'auto', ozhid: 'hitrost', uliki: [U_ZHURNAL] },
  ],
  proval: [{ esli: { any: V.serdce.map((k) => ({ kletka: k, izmenilas: true })) }, pochemu: 'propalo' }],
  podskazki: [{ esli: { zastryal: 25, ryadom: [100, 17, 6] }, kto: 'rasskazchik', stroka: 'kv.r.vyrabotka' }],
  prohod: {
    2: {
      ishody: [
        { id: 'led', esli: CHEREZ('ice'), vid: 'auto', ozhid: 'hitrost', uliki: [U_SERDCE], rasskazchik: 'kv.r.serdce' },
        { id: 'gryaz', esli: CHEREZ('mud'), vid: 'auto', ozhid: 'hitrost', uliki: [U_SERDCE], rasskazchik: 'kv.r.serdce' },
      ],
    },
    3: {
      ishody: [
        { id: 'led', esli: CHEREZ('ice'), vid: 'auto', ozhid: 'hitrost', uliki: [U_ZAPAS], rasskazchik: 'kv.r.zapas' },
        { id: 'gryaz', esli: CHEREZ('mud'), vid: 'auto', ozhid: 'hitrost', uliki: [U_ZAPAS], rasskazchik: 'kv.r.zapas' },
      ],
    },
  },
};
