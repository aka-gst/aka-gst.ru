/*
 * ПУЛЬТ САМОЙ ИГРЫ (11.12, Рот, волна 11): у vid.html пульт был
 * (src/view3d/pilot/pult.js), у игры — только чтение (naruzhu.js), и бот
 * не мог дойти до места проверки иначе, чем пешком. Включается адресом:
 *
 *   ?pult               — пульт есть, страница та же;
 *   ?pult=<точка>       — сразу на страницу точки (один переход: на месте
 *                         адрес несёт голый ?pult, второго прыжка нет).
 *
 * Точки: hab (деревня-хаб), derevnya (деревня без хаба), storozhka и все
 * места хаба по id (MESTA в src/hab/hab.js: komnata, dvor, …).
 * В консоли / из бота — window.technomagic.pult:
 *   tochki              — точка → адрес;
 *   prygnut(id)         — перейти;
 *   k(x, y)             — герой в клетку (центр);
 *   stihii(['fire', …]) — прогресс хаба: какие стихии выучены (до перехода);
 *   sostoyanie()        — сцена, клетка героя, стихии, руки, фаза начала,
 *                         строка цели, жители и стража рядом.
 * Без ?pult ничего не ставится. Проверка — tools/pult-kadry.mjs.
 */
import { S } from './sostoyanie.js';
import { MESTA } from '../hab/hab.js';
import { TILE_SIZE } from '../level.js';
import { killPlayer } from '../mir/smert.js';

const T = TILE_SIZE;
export const TOCHKI = {
  hab: 'derevnya.html?derevnya2&srazu&hab',
  derevnya: 'derevnya.html?derevnya2&srazu',
  storozhka: MESTA.komnata.url,
  ...Object.fromEntries(Object.entries(MESTA).map(([id, m]) => [id, m.url])),
};
const sPultom = (url) => `${url}${url.includes('?') ? '&' : '?'}pult`;

export function ustanovitPult() {
  if (typeof location === 'undefined' || typeof window === 'undefined') return;
  const q = new URLSearchParams(location.search);
  if (!q.has('pult')) return;
  const kuda = q.get('pult');
  if (kuda) {
    if (!TOCHKI[kuda]) throw new Error(`пульт: нет точки «${kuda}», есть: ${Object.keys(TOCHKI).join(', ')}`);
    location.replace(new URL(sPultom(TOCHKI[kuda]), location.href));
    return;
  }
  window.technomagic.pult = {
    tochki: { ...TOCHKI },
    prygnut(id) {
      if (!TOCHKI[id]) throw new Error(`пульт: нет точки «${id}»`);
      location.assign(new URL(sPultom(TOCHKI[id]), location.href));
    },
    k(x, y) {
      const p = S.world && S.world.player;
      if (!p) throw new Error('пульт: мира ещё нет');
      p.x = (x + 0.5) * T; p.y = (y + 0.5) * T; p.vx = 0; p.vy = 0;
      return [x, y];
    },
    /* Смерть по причине (fire — «сгорел»): настоящий путь смерти и отката
       кольца — кадр тоста отката без игры (Рот 18.12). */
    ubit(prichina = 'fire') {
      const w = S.world;
      if (!w || !w.player) throw new Error('пульт: мира ещё нет');
      killPlayer(w, 0, prichina);
      return w.state;
    },
    stihii(spisok) {
      const ok = ['fire', 'water', 'wind', 'earth', 'bolt'];
      const s = spisok.filter((e) => ok.includes(e));
      if (s.length !== spisok.length) throw new Error(`пульт: стихии только из ${ok.join(', ')}`);
      localStorage.setItem('tm-hab-v1', JSON.stringify({ stihii: s.includes('fire') ? s : ['fire', ...s], sdelano: s.length > 1 ? ['komnata'] : [], posoh: true, ruki: Math.min(2, s.length) }));
      return s;
    },
    sostoyanie() {
      const w = S.world;
      if (!w) return { scene: S.scene, mir: false };
      const p = w.player, kl = (o) => [Math.floor(o.x / T), Math.floor(o.y / T)];
      const ryadom = (list) => (list || []).filter((o) => o.alive !== false && Math.hypot(o.x - p.x, o.y - p.y) < 8 * T).length;
      const cel = typeof document !== 'undefined' && document.getElementById('operationGoal');
      return {
        scene: S.scene, stranica: location.pathname.split('/').pop(), geroy: kl(p),
        stihii: [...(w.elements || [])], ruki: w.stackLimit || 1,
        faza: w.nachalo ? w.nachalo.faza : null, cel: cel ? cel.textContent : null,
        zhiteli: ryadom(w.civilians), strazha: ryadom(w.enemies), vremya: Math.round(w.time || 0),
      };
    },
  };
}
