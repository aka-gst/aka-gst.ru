/*
 * НОСИТЕЛИ — вещь несёт стихию (khimiya v1.3.0; в игру из ТехноМагии 29.11,
 * замысел «всё реагирует на всё», разборы BotW/DOS2 в ___biblio/_razbory/
 * 2026-11-29-immersiv). Таблица «стихия × материал» — здесь, в модуле, рядом с
 * материалами (materialy.js) и правилами (pravila-*.js), а не в игре.
 *
 * Вещь, задетая стихией, на время СТАНОВИТСЯ ею: где катится — кладёт свой след
 * на пол (paint, pole.js), кого касается — бьёт (mir.razryad). Дальше — общие
 * правила: огонь на полу поджигает, лужа мочит и проводит ток.
 *
 * Строка таблицы: cherta — черта вещества, beryot(o) — какие вещи, sek — сколько
 * несёт, sled — вещество в клетку, udar — вещество по коснувшемуся, vmesto — удар
 * съеден строкой (общая химия разрушила бы вещь сразу), konec 'razbit' — рушится.
 * Новая стихия — новая строка. Поломка для проверки: NOSITELI.on = false.
 * Только интерфейс «мир» (src/mir.js); игры модуль не знает.
 */
import { FLARE, SPILL, JOLT, paint } from './pole.js';
import { razbit } from './obekty.js';

const derevo = (o) => Boolean(o.predmet && ['derevo', 'doski'].includes(o.predmet.materialImya));
const tverdoe = (o) => Boolean(o.predmet && !o.predmet.vnutri);
const nesyot = (o, el) => Boolean(o.stihiya && o.stihiya.el === el && o.stihiya.t > 0);
const radius = (o) => (o.forma === 'krug' ? o.r : o.hw) || 0;

export const NOSITELI = {
  on: true,
  perekras: 0.8,
  udarPauza: 0.6,
  /* Радиус тела, которым оно касается вещи (как BODY у игры), с запасом 4 точки:
     физика разводит вещь и тело ровно по сумме радиусов (замер 20,7 px при 20) —
     без запаса «касание» не наступало (v1.4.1). */
  telo: 13,
  /* Выше этого (в руках над головой, высоко в броске) вещь не кладёт след и не
     бьёт: несущий не горит от своего ящика (v1.4.0, бросок носителя). */
  vysota: 30,
  tablica: {
    /* Огонь: деревянная вещь без содержимого горит 8 с и рушится пламенем. */
    fire: { cherta: 'burn', beryot: (o) => derevo(o) && tverdoe(o) && !nesyot(o, 'water'), sek: 8, sled: FLARE, vmesto: true, konec: 'razbit' },
    /* Вода: твёрдая вещь мокнет на 10 с, гасит свой огонь, где катится — лужа. */
    water: { cherta: 'wet', beryot: tverdoe, sek: 10, sled: SPILL, vmesto: false },
    /* Заряд: мокрая (вода проводит) или железная вещь держит ток 6 с и бьёт им
       коснувшегося (и всех в связной луже). */
    bolt: { cherta: 'shock', beryot: (o) => nesyot(o, 'water') || Boolean(o.predmet && o.predmet.materialImya === 'zhelezo'), sek: 6, udar: JOLT, vmesto: false },
  },
};

function stroka(o, substance) {
  if (!NOSITELI.on || !o || !o.zhiv || !substance || !substance.traits) return null;
  for (const [el, s] of Object.entries(NOSITELI.tablica)) {
    if (s && substance.traits[s.cherta] && s.beryot(o)) return [el, s];
  }
  return null;
}

/* Удар веществом по вещи. true — удар съеден строкой (общую химию не звать). */
export function zaryaditVeshch(mir, o, substance) {
  const r = stroka(o, substance);
  if (!r) return false;
  const [el, s] = r;
  const bylo = o.stihiya && o.stihiya.el;
  if (el === 'water' && bylo === 'fire') mir.sobytie({ type: 'obekt-pogashen', id: o.id, vid: o.vid, x: o.x, y: o.y });
  o.stihiya = { el, t: s.sek, pauza: 0, kletka: -1, udarPauza: 0 };
  o.svetit = el !== 'water';
  if (bylo !== el) mir.sobytie({ type: `obekt-${el}`, id: o.id, vid: o.vid, x: o.x, y: o.y });
  return Boolean(s.vmesto);
}

/* Вещь горит своим счётом — общий «пожар под вещью» её не догревает. */
export const goritSama = (o) => nesyot(o, 'fire');

/* Кадр: след в клетку, удар по коснувшимся, конец. */
export function shagNositeley(mir, dt) {
  if (!NOSITELI.on) return;
  for (const o of mir.veshchi() || []) {
    const st = o.stihiya;
    if (!o.zhiv || !st || !(st.t > 0)) continue;
    const s = NOSITELI.tablica[st.el];
    if (!s) { o.stihiya = null; continue; }
    st.t -= dt;
    const uZemli = !(o.z > NOSITELI.vysota);
    if (s.sled && uZemli) {
      const at = Math.floor(o.y / mir.kletka) * mir.w + Math.floor(o.x / mir.kletka);
      st.pauza -= dt;
      if (at !== st.kletka || st.pauza <= 0) { paint(mir, [at], s.sled, null, true); st.kletka = at; st.pauza = NOSITELI.perekras; }
    }
    if (s.udar && uZemli) {
      st.udarPauza -= dt;
      const kto = st.udarPauza <= 0 && (mir.tela(o.x, o.y, radius(o) + NOSITELI.telo) || []).find((b) => b && b.alive);
      if (kto) { mir.razryad(kto.x, kto.y, s.udar); st.udarPauza = NOSITELI.udarPauza; mir.sobytie({ type: 'obekt-udaril-tokom', id: o.id, x: o.x, y: o.y }); }
    }
    if (st.t <= 0) {
      st.t = 0;
      o.svetit = false;
      if (s.konec === 'razbit') razbit(mir, o, s.sled, 0);
      o.stihiya = null;
    }
  }
}
