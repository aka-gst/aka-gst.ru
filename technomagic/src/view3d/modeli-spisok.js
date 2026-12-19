/*
 * ТЕХНОМАГИЯ — КАКИЕ МОДЕЛИ ЕСТЬ И КТО КЕМ РИСУЕТСЯ (вынесено из modeli.js
 * 27.10, этап 22 — файл перерос 500 строк). Таблица моделей (MODELI), герой
 * и запасные виды по флагам, выбор модели фигуры (actorModel), что грузится
 * сразу (obshchayaZagruzka) и клипы донора для жителей на риге героя
 * (zaimstvovatKlipy). Всё переэкспортируется из modeli.js.
 */
/* Что грузится. kind: 'static' — в печь и узлами; 'actor' — с кожей. */
export const MODELI = {
  stena: { kind: 'static' },      /* Kenney retro fantasy wall — стена (выбор Сергея) */
  dver: { kind: 'static' },       /* Quaternius Arch_Door — дверь (выбор Сергея) */
  bochka: { kind: 'static' },     /* Quaternius Barrel — бочка (выбор Сергея) */
  kristall: { kind: 'static' },   /* Quaternius Crystal1 — кристалл (выбор Сергея) */
  fonar: { kind: 'static' },      /* Quaternius Lantern_Wall — светильник (выбор Сергея) */
  truba: { kind: 'static' },      /* Quaternius Column_Pipes — труба (выбор Сергея, упрощена) */
  bashnya: { kind: 'static' },    /* Quaternius WatchTower_FirstAge_Level2 — башня (выбор Сергея) */
  geroy: { kind: 'actor', geroy: true }, /* Сергей — герой (Глаза, 27.10; основа Quaternius Animated Men) */
  mag: { kind: 'actor', geroy: true },   /* Wizard — прежний герой, запасной: ?geroy=mag */
  soldat: { kind: 'actor', zapas: true },   /* Soldier_Male — прежняя стража, запасная: ?zhiteli=star */
  rycar: { kind: 'actor' },       /* Knight_Male — щитоносец */
  rabochiy: { kind: 'actor', zapas: true }, /* Worker_Male — прежний житель, запасной: ?zhiteli=star */
  gorozhanka: { kind: 'actor', zapas: true }, /* Casual_Female — прежняя жительница, запасная: ?zhiteli=star */
  /*
   * Жители и контролёры на риге героя (Глаза, 27.10; мир «подстанция в
   * промзоне» — выбор Сергея). Скелет тот же, что у geroy.glb (23 кости,
   * те же имена и та же поза привязки — tests/zhiteli-modeli.mjs). С
   * третьего круга 27.10 файлы облегчены: у мужчин клипов нет вовсе, у
   * женщин — только свой «Run» (нейтральный бег Mixamo); чего в файле нет,
   * то берётся у героя (klipy: 'geroy', zaimstvovatKlipy). Полные наборы
   * Глаз — запасом в их сдаче (lyudi-s-klipami/), в игру не идут.
   */
  selyanin: { kind: 'actor', rig: true, klipy: 'geroy' },   /* селянин: косоворотка, пояс */
  sheptun: { kind: 'actor', rig: true, klipy: 'geroy' },    /* Шептун: зелёная рубаха, оберег */
  montyor: { kind: 'actor', rig: true, klipy: 'geroy' },    /* Монтёр: спецовка, жилет, каска */
  kontrolyor: { kind: 'actor', rig: true, klipy: 'geroy' }, /* контролёр «Облмагсбыта»: форма, фуражка */
  /* Жительницы (второй круг Глаз, 27.10): тот же риг, плечи и руки уже,
     юбки весами на ноги; женское — платком, юбкой, сарафаном, косой. */
  nyura: { kind: 'actor', rig: true, klipy: 'geroy' },      /* Баба Нюра, Шептунья: платок, юбка, фартук, оберег */
  dasha: { kind: 'actor', rig: true, klipy: 'geroy' },      /* молодая селянка: рубаха, сарафан, коса */
  /* Монтёрша — не в общей загрузке (lenivo): женщин-Монтёров в данных
     нет; грузится, когда она есть на этаже (modeliAktyorov, sozdat.js). */
  montyorsha: { kind: 'actor', rig: true, klipy: 'geroy', lenivo: true }, /* Монтёрша: спецовка, жилет, каска, коса */
  /*
   * ОКРУЖЕНИЕ МИРА (Глаза, 27.10; места — src/derevnya2/vid-mira.js, печь —
   * scena/vid-mira.js). В метрах. lenivo — не в общей загрузке: грузится,
   * когда этаж с level.vidMira впервые рисуется (igra/sozdat.js).
   */
  'mir/tseh': { kind: 'static', lenivo: true },          /* Kenney City Kit Industrial — цех */
  'mir/vodonaporka': { kind: 'static', lenivo: true },   /* Kenney — водонапорная башня */
  'mir/truba': { kind: 'static', lenivo: true },         /* Kenney — заводская труба */
  'mir/konteyner': { kind: 'static', lenivo: true },     /* Quaternius Zombie Kit — контейнер */
  'mir/verstak': { kind: 'static', lenivo: true },       /* Kenney Survival — верстак */
  'mir/bochka': { kind: 'static', lenivo: true },        /* Kenney Survival — железная бочка */
  'mir/zabor': { kind: 'static', lenivo: true },         /* Kenney Survival — забор */
  'mir/derevo_suhoe': { kind: 'static', lenivo: true },  /* Quaternius Stylized Nature — сухое дерево */
  'mir/shchitok_ulichnyy': { kind: 'static', lenivo: true }, /* J-Toastie, Poly Pizza, CC BY 3.0 — уличный щиток */
  'mir/stolb': { kind: 'static', lenivo: true },         /* Глаза — столб с изоляторами */
  'mir/shchitok_schetchik': { kind: 'static', lenivo: true }, /* Глаза — счётчик маны у двери */
  'mir/fonar_kristall': { kind: 'static', lenivo: true },/* Глаза — фонарь на кристалле */
  'mir/izba': { kind: 'static', lenivo: true },          /* 13black_cat69, OpenGameArt — изба (флаг ?izba) */
  /*
   * ПРОПЫ ГЛАЗ (этап 24, 27.10 вечер; печь и живые узлы — scena/propy.js,
   * звери — scena/zveri.js). Все — Глаза, примитивы, в метрах, без картинок.
   * lenivo — как вид мира: грузятся, когда этажу они нужны (modeliEtazha):
   * запасные банки и тело — только на 3-м прохождении, пустая банка — если
   * в прошлом «банка ушла рекой», банка Верховного — только во сне.
   */
  'mir/banka_lavka': { kind: 'static', lenivo: true },     /* банка памяти Лавки прошлого */
  'mir/banka_zapas': { kind: 'static', lenivo: true },     /* запасная банка сбыта (выработка, 3-е) */
  'mir/banka_pustaya': { kind: 'static', lenivo: true },   /* пустая банка на реке */
  'mir/banka_verhovnogo': { kind: 'static', lenivo: true }, /* банка Верховного (сон, финал) */
  'mir/polkan_stoit': { kind: 'static', lenivo: true },    /* Полкан стоит / идёт */
  'mir/polkan_sidit': { kind: 'static', lenivo: true },    /* Полкан сидит */
  'mir/budka': { kind: 'static', lenivo: true },           /* будка «Облмагсбыта» */
  'mir/krysa_sidit': { kind: 'static', lenivo: true },     /* крыса-почтальон сидит */
  'mir/krysa_bezhit': { kind: 'static', lenivo: true },    /* крыса-почтальон бежит */
  'mir/telo_geroya': { kind: 'static', lenivo: true },     /* прошлое тело героя (3-е) */
  'mir/zhila_pol_1m': { kind: 'static', lenivo: true },    /* медная жила по полу, 1 м */
  'mir/zhila_stena': { kind: 'static', lenivo: true },     /* жила по стене, 1 м */
  'mir/schetchik_stena': { kind: 'static', lenivo: true }, /* настенный счётчик маны */
  'mir/kristally_zhila': { kind: 'static', lenivo: true }, /* кристаллы жилы (клетка CRYSTAL) */
  'mir/krep_svoda': { kind: 'static', lenivo: true },      /* крепь свода выработки */
  'mir/stena_vyrabotki': { kind: 'static', lenivo: true }, /* стена выработки — порода */
};

/*
 * Герой — модель Сергея (geroy.glb, облик принят 27.10). Прежний волшебник
 * (mag.glb) — запасной: флаг ?geroy=mag. Грузится только выбранный.
 */
const flag = (re) => typeof location !== 'undefined' && re.test(`${location.search || ''}${location.hash || ''}`);
const FLAG_MAG = flag(/(?:^|[?&#])geroy=mag(?:[&#]|$)/);
export const GEROY = { model: FLAG_MAG ? 'mag' : 'geroy' };
/* Жители и стража: новые (риг героя, 27.10) или прежние Quaternius —
   флаг ?zhiteli=star (запасной вид, грузятся только они). */
export const ZHITELI_VID = { stare: flag(/(?:^|[?&#])zhiteli=star(?:[&#]|$)/), begMuzh: flag(/(?:^|[?&#])beg=muzh(?:[&#]|$)/) };
/* Свой «Run» жительниц (третий круг Глаз: нейтральный бег Mixamo) — по
   умолчанию; флаг ?beg=muzh — бег героя вместо своего (сравнение, запас). */
export function zamenitKlipy(id) {
  return ZHITELI_VID.begMuzh && ZHEN_PO_ROLI.has(id) ? ['Run'] : [];
}

/* Гильдия жителя (src/zhiteli/mir.js, resident.gildiya) → модель. */
const PO_GILDII = { shepty: 'sheptun', montery: 'montyor' };
const PO_GILDII_ZHEN = { montery: 'montyorsha' };
/* Своя модель жительницы по роли (oblik.model, src/derevnya2/zhiteli.js —
   Баба Нюра). Только эти: опечатка в данных не даст фигуру без модели. */
const ZHEN_PO_ROLI = new Set(['nyura', 'dasha', 'montyorsha']);

/*
 * Кто кем рисуется. Житель: Шептуны и Монтёры — своей моделью, остальные —
 * селянин. Жительница: своя по роли (oblik.model: Баба Нюра — nyura),
 * женщина Монтёров — Монтёрша, остальные — молодая селянка (dasha). Без
 * пола — по чётности клетки, чтобы двор не был одним лицом. Стража и
 * контролёры сбыта — контролёр; щитоносец — рыцарь (щит — правило «этим
 * не бей»). Под ?zhiteli=star — прежние rabochiy / gorozhanka / soldat.
 */
export function actorModel(kind, obj = null) {
  if (kind === 'player') return GEROY.model;
  if (kind === 'carrier') return 'rycar';
  const stare = ZHITELI_VID.stare;
  if (kind === 'civil' || kind === 'hostage') {
    const ob = obj && obj.oblik;
    const pol = ob && ob.pol;
    const g = obj && obj.resident && obj.resident.gildiya;
    let zhen = pol === 'f';
    if (!pol) {
      const seed = obj ? Math.floor((obj.homeX ?? obj.x ?? 0) / 32) + Math.floor((obj.homeY ?? obj.y ?? 0) / 32) * 7 : 0;
      zhen = kind === 'civil' && Boolean(seed % 2);
    }
    if (zhen) {
      if (stare) return 'gorozhanka';
      if (ob && ZHEN_PO_ROLI.has(ob.model)) return ob.model;
      return PO_GILDII_ZHEN[g] || 'dasha';
    }
    if (stare) return 'rabochiy';
    return PO_GILDII[g] || 'selyanin';
  }
  return stare ? 'soldat' : 'kontrolyor';
}

/*
 * Клипы, которые играет фигура (Aktyor.update, modeli.js): без любого из них
 * житель в этом состоянии стоит позой привязки. Нет ни в файле, ни у
 * донора — громкое предупреждение при загрузке (modeli.js, load), а не
 * тихая статуя.
 */
export const KLIPY_IGRY = ['Idle', 'Walk', 'Run', 'Death', 'RecieveHit', 'Shoot_OneHanded', 'SwordSlash', 'Punch', 'Jump', 'Carry'];

/*
 * Модели фигур этажа, которых нет в общей загрузке (lenivo: Монтёрша):
 * кто из жителей, стражи и заложника ими рисуется. sozdat.js догружает их,
 * когда этаж впервые рисуется и когда жителей стало больше.
 */
export function modeliAktyorov(world) {
  const ids = new Set();
  if (!world) return [];
  const glyanut = (kind, obj) => { const id = actorModel(kind, obj); if (MODELI[id] && MODELI[id].lenivo) ids.add(id); };
  for (const c of world.civilians || []) glyanut('civil', c);
  for (const e of world.enemies || []) glyanut(e.kind, e);
  if (world.hostage) glyanut('hostage', world.hostage);
  return [...ids];
}

/* Какие модели грузятся сразу (без ленивых и без запасных). */
export function obshchayaZagruzka() {
  const ids = Object.keys(MODELI).filter((id) => {
    const m = MODELI[id];
    if (m.lenivo) return false;
    if (m.geroy) return id === GEROY.model;
    if (m.zapas) return ZHITELI_VID.stare;
    if (m.rig) return !ZHITELI_VID.stare;
    return true;
  });
  /* Донор клипов грузится, даже если герой — запасной маг. */
  for (const id of [...ids]) { const d = MODELI[id].klipy; if (d && !ids.includes(d)) ids.push(d); }
  return ids;
}

/*
 * Клипы донора (тот же скелет) — модели, у которой их нет: «чего нет в
 * файле — взять у героя». Каналы переводятся на узлы по имени кости. Свои
 * клипы модели не трогаются (у жительниц свой «Run»), кроме названных в
 * zamenit — на случай, если свой окажется хуже донорского. Возврат —
 * сколько клипов взято.
 */
export function zaimstvovatKlipy(k, donor, zamenit = []) {
  let vzyato = 0;
  /* Имя → узел: кости раньше прочих узлов. В наборе Quaternius два узла
     «Body» — кость и сетка; byName помнит последний (сетку), и канал кости
     ушёл бы в сетку — замер 27.10: кости жителя на 0,3 ед. мимо героя. */
  const uzel = new Map();
  for (let i = k.skel.nodes.length - 1; i >= 0; i -= 1) uzel.set(k.skel.nodes[i].name, i);
  for (const j of [...k.skel.joints].reverse()) uzel.set(k.skel.nodes[j].name, j);
  for (const [name, clip] of donor.clips) {
    if (k.clips.has(name) && !zamenit.includes(name)) continue;
    const channels = [];
    for (const ch of clip.channels) {
      const imya = donor.skel.nodes[ch.node] && donor.skel.nodes[ch.node].name;
      /* Тот же номер узла с тем же именем — он и есть; иначе по имени. */
      const node = k.skel.nodes[ch.node] && k.skel.nodes[ch.node].name === imya ? ch.node : uzel.get(imya);
      if (node === undefined) continue;
      channels.push({ ...ch, node });
    }
    k.clips.set(name, { ...clip, channels, donor: true });
    vzyato += 1;
  }
  return vzyato;
}
