/*
 * РЕДАКТОР УРОВНЕЙ — палитра: что можно поставить и как это подписано.
 *
 * Клетки берутся из TILE целиком, а не списком руками: ветка, дописавшая
 * клетку в конец TILE, увидит её в редакторе сразу. Без русского имени
 * клетка всё равно появится — под своим именем из кода и с предупреждением
 * в консоль (п.7р: не молча), а tests/redaktor.mjs покраснеет, пока имени
 * нет.
 */

import { TILE, ENTITY } from '../level.js';

export const IMENA_KLETOK = {
  FLOOR: 'Пол',
  WALL: 'Стена',
  DOOR: 'Дверь (дерево, видно — нет)',
  GLASS: 'Стекло',
  EXIT: 'Выход',
  TABLE: 'Стол',
  RUG: 'Ковёр',
  PANEL: 'Щиток (шум вдали)',
  BARREL: 'Бочка воды',
  BOULDER: 'Валун',
  CRYSTAL: 'Кристалл',
  HAY: 'Солома',
  METAL: 'Железная дверь',
  FORCE: 'Силовая дверь',
  FORCE_OFF: 'Силовая (выключена)',
  WOOD: 'Деревянная створка',
  DEEP: 'Вода (ров)',
  PIT: 'Обрыв',
  FROZEN: 'Лёд на воде',
  MIRE: 'Брод (грязь)',
  STONE: 'Камень (застывшая лава)',
  DRIFT: 'Сажа',
  ROOF: 'Крыша',
  WINDOW: 'Окно',
  LOG: 'Бревенчатая стена',
  OIL: 'Бочка масла',
  OBRYV: 'Край скалы (обрыв)',
  TRAVA: 'Трава (пол улицы)',
  DOROGA: 'Дорога, тропа',
  PLETEN: 'Плетень (перелезть пробелом)',
  DEREVO: 'Дерево (горит)',
  KUST: 'Куст (присел — спрятан)',
  MOST: 'Мост (над водой, горит)',
};

/* Цвета клеток на карте редактора: читаемость, а не красота. */
export const TSVETA_KLETOK = {
  FLOOR: '#1d3b30',
  WALL: '#8a96a0',
  DOOR: '#a8743a',
  GLASS: '#9fe8ff',
  EXIT: '#3dffb4',
  TABLE: '#7a5636',
  RUG: '#5a2f4a',
  PANEL: '#ffc95a',
  BARREL: '#3a7bd5',
  BOULDER: '#6b6259',
  CRYSTAL: '#c58bff',
  HAY: '#d8c25a',
  METAL: '#5d6b78',
  FORCE: '#ff5d8f',
  FORCE_OFF: '#4a2a36',
  WOOD: '#c08a4a',
  DEEP: '#1a4f8f',
  PIT: '#020405',
  FROZEN: '#bfe9ff',
  MIRE: '#5b4a2c',
  STONE: '#4a4a4a',
  DRIFT: '#3a3a40',
  ROOF: '#9b3d2e',
  WINDOW: '#7fb8d8',
  LOG: '#6e4524',
  OIL: '#2b2b18',
  OBRYV: '#0a0d10',
  TRAVA: '#2f6b2a',
  DOROGA: '#7a6648',
  PLETEN: '#a07a3c',
  DEREVO: '#1f5a24',
  KUST: '#3f8f3a',
  MOST: '#b0864a',
};

/* Короткая метка на клетке — чтобы различать без цвета (проверка серым). */
export const METKI_KLETOK = {
  WALL: '#', DOOR: '+', GLASS: '|', EXIT: 'В', TABLE: '=', RUG: ',', PANEL: 'Щ',
  BARREL: 'б', BOULDER: 'О', CRYSTAL: '*', HAY: 'с', METAL: 'М', FORCE: 'F', FORCE_OFF: 'f',
  WOOD: 'Д', DEEP: '~', PIT: '_', FROZEN: 'л', MIRE: 'г', STONE: 'К', DRIFT: '%',
  ROOF: 'Р', WINDOW: 'N', LOG: 'Б', OIL: 'м', OBRYV: 'v',
  TRAVA: '"', DOROGA: '-', PLETEN: '&', DEREVO: 'Т', KUST: 'к', MOST: 'H',
};

export function paletteKletok() {
  return Object.entries(TILE).map(([key, tile]) => {
    if (!IMENA_KLETOK[key] && typeof console !== 'undefined') {
      console.warn(`редактор: у клетки ${key} нет русского имени (src/redaktor/palitra.js)`);
    }
    return {
      id: `t:${key}`, rod: 'kletka', tile, key,
      podpis: IMENA_KLETOK[key] || key,
      tsvet: TSVETA_KLETOK[key] || '#ff00ff',
      metka: METKI_KLETOK[key] || '',
    };
  });
}

/* Сущности: кто стоит на клетке. Герой — не сущность кода, а вход (spawn). */
export const SUSHCHNOSTI = [
  { id: 'e:geroy', rod: 'geroy', podpis: 'Герой (вход)', tsvet: '#ffffff', metka: '@' },
  { id: 'e:thug', rod: 'sushchnost', type: ENTITY.THUG, podpis: 'Стражник с дубиной', tsvet: '#ff5d5d', metka: 'С', strazh: true },
  { id: 'e:mag', rod: 'sushchnost', type: ENTITY.SHOOTER, podpis: 'Стражник-маг', tsvet: '#ff9d5d', metka: 'М', strazh: true },
  { id: 'e:n-fire', rod: 'sushchnost', type: ENTITY.CARRIER_FIRE, podpis: 'Страж со щитом огня', tsvet: '#ff6a2a', metka: 'О', strazh: true },
  { id: 'e:n-water', rod: 'sushchnost', type: ENTITY.CARRIER_WATER, podpis: 'Страж со щитом воды', tsvet: '#4aa8ff', metka: 'В', strazh: true },
  { id: 'e:n-wind', rod: 'sushchnost', type: ENTITY.CARRIER_WIND, podpis: 'Страж со щитом ветра', tsvet: '#bdfcff', metka: 'Е', strazh: true },
  { id: 'e:n-earth', rod: 'sushchnost', type: ENTITY.CARRIER_EARTH, podpis: 'Страж со щитом земли', tsvet: '#b08a50', metka: 'З', strazh: true },
  { id: 'e:n-bolt', rod: 'sushchnost', type: ENTITY.CARRIER_BOLT, podpis: 'Страж со щитом молнии', tsvet: '#f6ff5a', metka: 'Л', strazh: true },
  { id: 'e:civil', rod: 'sushchnost', type: ENTITY.CIVIL, podpis: 'Житель', tsvet: '#7df3ff', metka: 'ж' },
  { id: 'e:hostage', rod: 'sushchnost', type: ENTITY.HOSTAGE, podpis: 'Заложник', tsvet: '#ffd0f0', metka: 'з' },
  { id: 'e:core', rod: 'sushchnost', type: ENTITY.CORE, podpis: 'Ядро — цель', tsvet: '#3dffb4', metka: '◆' },
  { id: 'e:candle', rod: 'sushchnost', type: ENTITY.CANDLE, podpis: 'Свеча (неподвижная)', tsvet: '#ffe39a', metka: 'i' },
];

/* Объекты на физике (src/obekty/): двигаются, падают, горят. */
export const OBEKTY = [
  { id: 'o:bochka', rod: 'obekt', vid: 'bochka', podpis: 'Бочка (катится)', tsvet: '#5a9bff', metka: 'Б' },
  { id: 'o:yashchik', rod: 'obekt', vid: 'yashchik', podpis: 'Ящик', tsvet: '#c08a4a', metka: 'Я' },
  { id: 'o:seno', rod: 'obekt', vid: 'seno', podpis: 'Копна сена', tsvet: '#e8d070', metka: 'К' },
  { id: 'o:svecha', rod: 'obekt', vid: 'svecha', podpis: 'Свеча (на то, что под ней)', tsvet: '#ffe39a', metka: 'i' },
  { id: 'o:svecha-na-bochke', rod: 'obekt', vid: 'svecha-na-bochke', podpis: 'Свеча на бочке', tsvet: '#ffb35a', metka: 'iБ' },
];

export function poId(id) {
  return paletteKletok().find((p) => p.id === id) || SUSHCHNOSTI.find((p) => p.id === id)
    || OBEKTY.find((p) => p.id === id) || null;
}

export function sushchnostPoTipu(type) {
  return SUSHCHNOSTI.find((p) => p.type === type) || null;
}

export function obektPoVidu(vid) {
  return OBEKTY.find((p) => p.vid === vid) || null;
}

export const STRAZH = new Set(SUSHCHNOSTI.filter((p) => p.strazh).map((p) => p.type));
