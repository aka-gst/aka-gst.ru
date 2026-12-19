/*
 * КЛЮЧ-ДОГОВОР — НОМЕР ДОГОВОРА «ОБЛМАГСБЫТА» (этап 17, 27.10; идея Сергея:
 * в финале — квитанция с номером, по которому прохождение продолжается на
 * другой машине без аккаунта; вход разыгрывается миром — окошко сбыта
 * «введите номер договора для восстановления подключения», а не меню).
 *
 *   otdatKlyuch(store)            → 'ВЧН-XXXXX-XXXXX-…' (≈ 30 знаков)
 *   prinyatKlyuch(stroka, store)  → { ok: true, prohod } | { ok: false, pochemu }
 *   slepokMira(store), heshMira(store) — то, что номер несёт, и его хеш.
 *
 * ЧТО НЕСЁТ НОМЕР (мир деревни v2 из мешка «навсегда», src/pamyat/):
 *   номер прохождения; два прошлых прохождения — путь, стихия, событие на
 *   карте, придумано ли и кому отдана банка; пути и стихии, которые деревня
 *   помнит; ведомость сбыта итогом (src/final/vedomost.js); концы финала;
 *   записная книжка — какие знания и улики есть и в каком они статусе.
 * ЧЕГО НЕ НЕСЁТ (иначе номер в килобайт, а не в строку): записанного пути
 * призраков (proshloe.zapis — на той машине призраки придуманы по делам,
 * src/derevnya2/prizrak-vydumka.js), времени и места записей книжки,
 * сохранений. Карта следующего прохождения — та же (проверка).
 *
 * Устройство: поля фиксированной ширины в биты → CRC-16/CCITT (ловит ЛЮБУЮ
 * замену одного знака: знак — 5 бит, а CRC-16 ловит все пачки ошибок до 16
 * бит) → base32 Крокфорда (нет I, L, O, U). При вводе кириллица-двойник
 * (А, В, Е, К, М, Н, О, Р, С, Т, Х) читается как латиница, О — как ноль,
 * дефисы и пробелы не важны. Битый номер — отказ словами, не падение.
 *
 * В счётчик номер не уходит никогда (свод п.30): ни сам номер, ни его куски.
 * Таблицы ЗНАНИЯ и УЛИКИ — только ДОПИСЫВАТЬ в конец (номер — позиция бита);
 * tests/final-klyuch.mjs сверяет, что всё из данных игры в них есть.
 */

import { chitatNavsegda, zapisatNavsegda, steretNavsegda } from '../pamyat/navsegda.js';
import { pamyatDlyaProhoda } from '../derevnya2/menyu.js';
import { SOBYTIYA_PROSHLOGO } from '../pamyat/reestr.js';
import { VSE_KVESTY } from '../kvesty/vse.js';

const ETAZH = 'derevnya2';
export const PRISTAVKA = 'ВЧН';
/* ABC, crc16 и DVOYNIKI — общие с кодом контракта (src/kvesty/kontrakt-kod.js, этап 19). */
export const ABC = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const VERSIYA = 1;

const PUTI = ['tiho', 'gromko', 'otvlech'];
const STIHII = ['fire', 'water', 'wind', 'earth', 'bolt'];
const BANKA = ['gildii', 'sbyt', 'sebe'];
export const KONCY = ['seans', 'smena', 'otklyuchit', 'otdat'];
const OTDAL = ['sheptuny', 'montery', 'sbyt'];
export const ZNANIYA = Object.freeze([
  'kod', 'stok-cherez-prud', 'knigi-iz-proshlogo',
  'fraza.ubezhat', 'fraza.mir-lovil', 'fraza.dyavol', 'fraza.pomoyka', 'fraza.bog-melodiya',
  'fraza.opustevshiy', 'fraza.nebozhiteli', 'fraza.chernoe-slovo',
  /* слияние с этапом 6 ч.2: цитата доски объявлений «Облмагсбыта» */
  'fraza.bditelnost',
]);
export const ULIKI = Object.freeze([
  'vorota-chuzhimi-rukami', 'dolgi-tarif-vechnost', 'krysinaya-pochta-shepty', 'knigi-iz-proshlogo',
  'plomba-s-nomerom', 'golos-znaet-dorogu', 'porcha-po-tarifu', 'zhurnal-pereraschyotov',
  'prud-vodoprovod-k-podvalu', 'samopodklyuchenie-montyorov', 'montery-pugayut-knigu',
  'storozh-montyorov-spit', 'ritual-otkryvaet-banku', 'pogreb-bez-klyucha', 'yashchik-u-samohodki',
  'plomby-na-posohah', 'kvitanciya-pereraschyota', 'znamenie-po-grafiku',
  /* слияние с этапом 6 ч.2: улики новых мест (пустой дом, святилище, дом по
     договору, что уплыло, участок добычи) */
  'schyotchik-bez-hozyaina', 'zhila-k-banke', 'dogovor-doma', 'dom-po-dogovoru', 'proshloe-telo',
  'pustaya-banka-v-reke', 'akt-spisaniya', 'zhila-iz-podvala', 'serdce-gory', 'zapasnye-banki',
]);
const STATUS = ['est', 'ne-sbudetsya'];
/* Улика — три состояния (нет, есть, не сбудется): по 2 бита на улику номер
   при 28 уликах вырос до 32 знаков. Пачкой по пять — троичное число 3^5 = 243
   в 8 битах (1,6 бита на улику), хвост — сколько нужно. 28 улик: 45 бит
   вместо 56, номер снова 30 знаков. */
const PACHKA = 5;
const PACHKI = Array.from({ length: Math.ceil(ULIKI.length / PACHKA) }, (_, g) => ULIKI.slice(g * PACHKA, (g + 1) * PACHKA));
const bitPachki = (n) => Math.ceil(Math.log2(3 ** n));

/* Поля номера: [имя, бит]. Порядок и ширина — навсегда для версии 1. */
const PROSHLOE = [['est', 1], ['vydumano', 1], ['put', 2], ['stihiya', 3], ['sobytie', 4], ['banka', 2]];
const POLYA = [
  ['ver', 4], ['prohod', 3],
  ...[1, 2].flatMap((k) => PROSHLOE.map(([p, b]) => [`p${k}.${p}`, b])),
  ['puti', 3], ['stihii', 5],
  ['vystrely', 7], ['zadaniya', 3], ['otkaty', 6],
  ['konec', 3], ['koncy', 4], ['otdal', 2], ['seansov', 4], ['smena', 1], ['otkl', 1],
  ['znaniya', ZNANIYA.length],
  ...PACHKI.map((ids, g) => [`ug${g}`, bitPachki(ids.length)]),
];
const BIT_DANNYH = POLYA.reduce((s, [, b]) => s + b, 0);
const ZNAKOV = Math.ceil((BIT_DANNYH + 16) / 5);

const idx = (spisok, v) => spisok.indexOf(v) + 1;
const maska = (spisok, est) => spisok.reduce((m, v, i) => (est.includes(v) ? m | (1 << i) : m), 0);
const izMaski = (spisok, m) => spisok.filter((_, i) => m & (1 << i));
const kryshka = (v, bit) => Math.max(0, Math.min((2 ** bit) - 1, Math.floor(Number(v) || 0)));
const tihoe = (store) => ({ getItem: (k) => store.getItem(k), setItem() {}, removeItem() {} });

/*
 * Слепок мира — то, что несёт номер, в каноническом виде (для хеша и для
 * записи). Прошлое берётся так же, как его возьмёт уровень (pamyatDlyaProhoda:
 * настоящее, а где его нет — придуманное), хранилище при этом не меняется.
 */
export function slepokMira(store) {
  const f = store ? chitatNavsegda(store, ETAZH) : {};
  const prohod = kryshka(f['derevnya.prohod'] || 1, 3) || 1;
  const nuzhno = Math.min(3, prohod);
  const { pamyat } = store ? pamyatDlyaProhoda(tihoe(store), nuzhno) : { pamyat: { istoriya: [] } };
  const proshloe = [1, 2].map((k) => {
    const z = (pamyat.istoriya || []).find((q) => q && (q.prohod | 0) === k);
    const banka = BANKA.includes(f[`proshloe.banka:${k}`]) ? f[`proshloe.banka:${k}`] : null;
    if (!z) return { est: 0, banka };
    return {
      est: 1, vydumano: z.vydumano ? 1 : 0,
      put: PUTI.includes(z.put) ? z.put : null,
      stihiya: STIHII.includes(z.stihiya) ? z.stihiya : null,
      sobytie: SOBYTIYA_PROSHLOGO.includes(z.sobytie) ? z.sobytie : null,
      banka,
    };
  });
  let v = 0; let zd = 0; let o = 0;
  for (const [imya, z] of Object.entries(f)) {
    if (/^sbyt\.prohod:\d+$/.test(imya) && z && typeof z === 'object') { v += Number(z.v) || 0; zd += Number(z.z) || 0; o += Number(z.o) || 0; }
  }
  const znaniya = ZNANIYA.filter((id) => f[`znanie:${id}`]);
  const uliki = {};
  ULIKI.forEach((id) => { const u = f[`ulika:${id}`]; if (u && typeof u === 'object') uliki[id] = STATUS.includes(u.status) ? u.status : 'est'; });
  const koncy = Array.isArray(f['final.koncy']) ? KONCY.filter((k) => f['final.koncy'].includes(k)) : [];
  return {
    prohod,
    proshloe,
    puti: PUTI.filter((p) => (f['derevnya.puti'] || []).includes(p)),
    stihii: STIHII.filter((s) => (f['derevnya.stihii'] || []).includes(s)),
    vedomost: { vystrely: kryshka(v, 7), zadaniya: kryshka(zd, 3), otkaty: kryshka(o, 6) },
    final: {
      konec: KONCY.includes(f['final.konec']) ? f['final.konec'] : null,
      koncy,
      otdal: OTDAL.includes(f['final.otdal']) ? f['final.otdal'] : null,
      seansov: kryshka(f['final.seansov'], 4),
      smena: f['final.smena'] ? 1 : 0,
      otkl: f['final.otklyucheno'] ? 1 : 0,
    },
    znaniya,
    uliki,
  };
}

/* Хеш слепка (FNV-1a 32, шестнадцатерично) — «тот же мир». */
export function heshSlepka(s) {
  const t = JSON.stringify(s);
  let h = 0x811c9dc5;
  for (let i = 0; i < t.length; i += 1) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}
export const heshMira = (store) => heshSlepka(slepokMira(store));

export function crc16(bity) {
  let crc = 0xFFFF;
  for (const b of bity) {
    const top = (crc >> 15) & 1;
    crc = (crc << 1) & 0xFFFF;
    if (top ^ b) crc ^= 0x1021;
  }
  return crc;
}

function vBity(znach) {
  const bity = [];
  for (const [imya, b] of POLYA) {
    const v = kryshka(znach[imya] || 0, b);
    for (let i = b - 1; i >= 0; i -= 1) bity.push((v >> i) & 1);
  }
  return bity;
}

function polyaSlepka(s) {
  const z = { ver: VERSIYA, prohod: s.prohod };
  s.proshloe.forEach((p, i) => {
    const k = i + 1;
    z[`p${k}.est`] = p.est;
    z[`p${k}.vydumano`] = p.vydumano || 0;
    z[`p${k}.put`] = idx(PUTI, p.put);
    z[`p${k}.stihiya`] = idx(STIHII, p.stihiya);
    z[`p${k}.sobytie`] = idx(SOBYTIYA_PROSHLOGO, p.sobytie);
    z[`p${k}.banka`] = idx(BANKA, p.banka);
  });
  z.puti = maska(PUTI, s.puti);
  z.stihii = maska(STIHII, s.stihii);
  Object.assign(z, s.vedomost);
  z.konec = idx(KONCY, s.final.konec);
  z.koncy = maska(KONCY, s.final.koncy);
  z.otdal = idx(OTDAL, s.final.otdal);
  z.seansov = s.final.seansov;
  z.smena = s.final.smena;
  z.otkl = s.final.otkl;
  z.znaniya = maska(ZNANIYA, s.znaniya);
  PACHKI.forEach((ids, g) => { z[`ug${g}`] = ids.reduce((v, id, j) => v + idx(STATUS, s.uliki[id]) * (3 ** j), 0); });
  return z;
}

/* Номер договора этого мира. */
export function otdatKlyuch(store) {
  const bity = vBity(polyaSlepka(slepokMira(store)));
  const crc = crc16(bity);
  for (let i = 15; i >= 0; i -= 1) bity.push((crc >> i) & 1);
  while (bity.length % 5) bity.push(0);
  let s = '';
  for (let i = 0; i < bity.length; i += 5) s += ABC[(bity[i] << 4) | (bity[i + 1] << 3) | (bity[i + 2] << 2) | (bity[i + 3] << 1) | bity[i + 4]];
  return `${PRISTAVKA}-${s.match(/.{1,5}/g).join('-')}`;
}

export const DVOYNIKI = { А: 'A', В: 'B', Е: 'E', К: 'K', М: 'M', Н: 'H', О: '0', Р: 'P', С: 'C', Т: 'T', Х: 'X', У: 'Y', O: '0', I: '1', L: '1' };

/* Строку человека — в знаки номера (без приставки) или null. */
export function ochistit(stroka) {
  if (typeof stroka !== 'string') return null;
  let t = stroka.toUpperCase().replace(/^[\s-]*(ВЧН|VCHN|VCN)[\s-]*/, '');
  t = [...t].map((c) => DVOYNIKI[c] || c).join('').replace(/[\s\-–—_.]/g, '');
  if (!t || [...t].some((c) => !ABC.includes(c))) return null;
  return t;
}

/* Разобрать номер: { ok, slepok } или { ok: false, pochemu }. Ничего не пишет. */
export function razobratKlyuch(stroka) {
  const t = ochistit(stroka);
  if (!t) return { ok: false, pochemu: 'znaki' };
  if (t.length !== ZNAKOV) return { ok: false, pochemu: 'dlina' };
  const bity = [];
  for (const c of t) { const v = ABC.indexOf(c); for (let i = 4; i >= 0; i -= 1) bity.push((v >> i) & 1); }
  const dannye = bity.slice(0, BIT_DANNYH);
  let crc = 0;
  for (let i = 0; i < 16; i += 1) crc = (crc << 1) | bity[BIT_DANNYH + i];
  if (crc16(dannye) !== crc || bity.slice(BIT_DANNYH + 16).some(Boolean)) return { ok: false, pochemu: 'summa' };
  const z = {};
  let at = 0;
  for (const [imya, b] of POLYA) { let v = 0; for (let i = 0; i < b; i += 1) v = (v << 1) | dannye[at + i]; z[imya] = v; at += b; }
  if (z.ver !== VERSIYA) return { ok: false, pochemu: 'versiya' };
  if (z.prohod < 1) return { ok: false, pochemu: 'summa' };
  if (PACHKI.some((ids, g) => z[`ug${g}`] >= 3 ** ids.length)) return { ok: false, pochemu: 'summa' };
  const ulika = {};
  PACHKI.forEach((ids, g) => { let v = z[`ug${g}`]; ids.forEach((id) => { ulika[id] = v % 3; v = Math.floor(v / 3); }); });
  const iz = (spisok, i) => (i ? spisok[i - 1] || null : null);
  const slepok = {
    prohod: z.prohod,
    proshloe: [1, 2].map((k) => (z[`p${k}.est`]
      ? { est: 1, vydumano: z[`p${k}.vydumano`], put: iz(PUTI, z[`p${k}.put`]), stihiya: iz(STIHII, z[`p${k}.stihiya`]), sobytie: iz(SOBYTIYA_PROSHLOGO, z[`p${k}.sobytie`]), banka: iz(BANKA, z[`p${k}.banka`]) }
      : { est: 0, banka: iz(BANKA, z[`p${k}.banka`]) })),
    puti: izMaski(PUTI, z.puti),
    stihii: izMaski(STIHII, z.stihii),
    vedomost: { vystrely: z.vystrely, zadaniya: z.zadaniya, otkaty: z.otkaty },
    final: { konec: iz(KONCY, z.konec), koncy: izMaski(KONCY, z.koncy), otdal: iz(OTDAL, z.otdal), seansov: z.seansov, smena: z.smena, otkl: z.otkl },
    znaniya: izMaski(ZNANIYA, z.znaniya),
    uliki: Object.fromEntries(ULIKI.map((id) => [id, iz(STATUS, ulika[id])]).filter(([, s]) => s)),
  };
  return { ok: true, slepok };
}

/* Слепок → флаги мешка «навсегда». */
function flagiSlepka(s) {
  const f = {
    'derevnya.prohod': s.prohod,
    'derevnya.puti': s.puti,
    'derevnya.stihii': s.stihii,
    'derevnya.istoriya': s.proshloe.map((p, i) => (p.est ? {
      prohod: i + 1, put: p.put, stihiya: p.stihiya, ...(p.sobytie ? { sobytie: p.sobytie } : {}), ...(p.vydumano ? { vydumano: true } : {}),
    } : null)).filter(Boolean),
  };
  s.proshloe.forEach((p, i) => { if (p.banka) f[`proshloe.banka:${i + 1}`] = p.banka; });
  if (s.vedomost.vystrely || s.vedomost.zadaniya || s.vedomost.otkaty) f['sbyt.prohod:0'] = { v: s.vedomost.vystrely, z: s.vedomost.zadaniya, o: s.vedomost.otkaty };
  if (s.final.konec) f['final.konec'] = s.final.konec;
  if (s.final.koncy.length) f['final.koncy'] = s.final.koncy;
  if (s.final.otdal) f['final.otdal'] = s.final.otdal;
  if (s.final.seansov) f['final.seansov'] = s.final.seansov;
  if (s.final.smena) f['final.smena'] = true;
  if (s.final.otkl) f['final.otklyucheno'] = true;
  for (const id of s.znaniya) f[`znanie:${id}`] = { t: 0, prohod: 1, otkuda: 'dogovor' };
  for (const [id, status] of Object.entries(s.uliki)) {
    const d = ulikiDannyh()[id] || { nit: 'banka', svyaz: [] };
    f[`ulika:${id}`] = { nit: d.nit, svyaz: d.svyaz.slice(), status, t: 0, prohod: 1, otkuda: 'dogovor' };
  }
  return f;
}

/* Нить и связи улики — из данных квестов (книжка не принимает улику без
   нити, карта мыслей рисует связи): номер несёт только id и статус. */
let ULIKI_DANNYH = null;
export function ulikiDannyh() {
  if (ULIKI_DANNYH) return ULIKI_DANNYH;
  ULIKI_DANNYH = {};
  const obhod = (o) => {
    if (!o || typeof o !== 'object') return;
    if (Array.isArray(o)) { o.forEach(obhod); return; }
    if (typeof o.id === 'string' && typeof o.nit === 'string' && Array.isArray(o.svyaz) && !ULIKI_DANNYH[o.id]) ULIKI_DANNYH[o.id] = { nit: o.nit, svyaz: o.svyaz };
    for (const v of Object.values(o)) obhod(v);
  };
  obhod(VSE_KVESTY);
  return ULIKI_DANNYH;
}

/*
 * Принять номер: мир этого терминала заменяется миром договора (прежний
 * мешок «навсегда» v2 стирается). Сохранения и слоты — снаружи (экран).
 */
export function prinyatKlyuch(stroka, store) {
  const r = razobratKlyuch(stroka);
  if (!r.ok) return r;
  if (!store) return { ok: false, pochemu: 'hranilishche' };
  steretNavsegda(store, ETAZH);
  if (!zapisatNavsegda(store, ETAZH, flagiSlepka(r.slepok))) return { ok: false, pochemu: 'hranilishche' };
  return { ok: true, prohod: r.slepok.prohod, slepok: r.slepok };
}

export const DLINA_NOMERA = ZNAKOV;
