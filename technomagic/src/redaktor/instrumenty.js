/*
 * РЕДАКТОР УРОВНЕЙ — инструменты и отмена (без DOM: проверяется в Node).
 *
 * Мазок — от нажатия до отпускания: одна запись в истории, сколько бы
 * клеток он ни задел. Снимок берётся до мазка и кладётся в историю,
 * только если карта действительно изменилась: пустой клик отмену не
 * засоряет.
 *
 *   kist      клетка — полосой за пальцем; существо/объект — одно на нажатие
 *   pryam     прямоугольник клеток (от нажатия до отпускания)
 *   zalivka   заливка связной области той же клетки
 *   lastik    объект → существо → герой → клетка в пол
 *   povorot   существо или герой на восьмушку по часовой
 *   marshrut  тап по стражнику — выбрать; дальше тапы — точки маршрута
 *   zhitel    тап по жителю — выбрать; в режиме (точки дня, цель задания,
 *             вещь, дверь для ключа) тап по карте ставит точку
 *   ruka      двигать карту (это делает холст)
 */

import {
  postavitKletku, pryamougolnik, zalivka, steret, povernut, postavitSushchnost, postavitGeroya,
  postavitObekt, dobavitTochku, strazhNa, snimok, izSnimka, vnutri,
} from './model.js';
import { poId } from './palitra.js';
import { zhitelNa, dobavitTochkuDnya, postavitTochkuZadaniya } from './zhiteli.js';

export const INSTRUMENTY = {
  kist: 'Кисть',
  pryam: 'Прямоугольник',
  zalivka: 'Заливка',
  lastik: 'Ластик',
  povorot: 'Поворот',
  marshrut: 'Маршрут',
  zhitel: 'Житель',
  ruka: 'Рука',
};

const MAX_ISTORIYA = 60;

/* Клетки отрезка между двумя клетками (Брезенхем): быстрый мазок без дыр. */
export function otrezok(a, b) {
  const out = [];
  let { x, y } = a;
  const dx = Math.abs(b.x - x);
  const dy = -Math.abs(b.y - y);
  const sx = x < b.x ? 1 : -1;
  const sy = y < b.y ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    out.push({ x, y });
    if (x === b.x && y === b.y) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x += sx; }
    if (e2 <= dx) { err += dx; y += sy; }
  }
  return out;
}

export function createInstrumenty(nachalnoe, { onChange = () => {} } = {}) {
  const t = {
    st: nachalnoe,
    instrument: 'kist',
    vybor: 't:WALL',
    strazh: null,          /* выбранный стражник для маршрута: { x, y } */
    zhitel: null,          /* выбранный житель: { x, y } */
    zhitelRezhim: null,    /* что ставит тап: 'den' | 'cel' | 'predmet' | 'dver' */
    stay: 3,
    pryam: null,
    nazad: [],
    vpered: [],
  };
  let doMazka = null;
  let posledn = null;

  function zapomnit(before) {
    t.nazad.push(before);
    if (t.nazad.length > MAX_ISTORIYA) t.nazad.shift();
    t.vpered.length = 0;
  }

  /* Правка целиком (новая карта, файл, размер): одна запись в истории. */
  function pravka(fn) {
    const before = snimok(t.st);
    const res = fn(t.st);
    if (res && typeof res === 'object' && res.tiles) t.st = res;
    if (snimok(t.st) !== before) {
      zapomnit(before);
      onChange('pravka');
      return true;
    }
    return false;
  }

  function primenit(c) {
    const st = t.st;
    if (!vnutri(st, c.x, c.y)) return false;
    const p = poId(t.vybor);
    if (t.instrument === 'lastik') return steret(st, c.x, c.y);
    if (t.instrument === 'povorot') return povernut(st, c.x, c.y);
    if (!p) return false;
    if (p.rod === 'kletka') {
      if (t.instrument === 'zalivka') return zalivka(st, c.x, c.y, p.tile) > 0;
      return postavitKletku(st, c.x, c.y, p.tile);
    }
    return false;
  }

  /* Существо или объект — одно на нажатие, при любом инструменте рисования. */
  function postavitShtuku(c) {
    const st = t.st;
    const p = poId(t.vybor);
    if (!p || !vnutri(st, c.x, c.y)) return false;
    if (p.rod === 'geroy') return postavitGeroya(st, c.x, c.y);
    if (p.rod === 'sushchnost') return postavitSushchnost(st, c.x, c.y, p.type);
    if (p.rod === 'obekt') return postavitObekt(st, c.x, c.y, p.vid);
    return false;
  }

  function marshrut(c) {
    const st = t.st;
    const g = strazhNa(st, c.x, c.y);
    if (g) {
      const same = t.strazh && t.strazh.x === c.x && t.strazh.y === c.y;
      t.strazh = same ? null : { x: c.x, y: c.y };
      onChange('vybor');
      return false;
    }
    if (!t.strazh || !strazhNa(st, t.strazh.x, t.strazh.y)) {
      t.strazh = null;
      onChange('podskazka-marshrut');
      return false;
    }
    return dobavitTochku(st, t.strazh.x, t.strazh.y, c.x, c.y, t.stay) > 0;
  }

  /* Житель: тап по нему — выбрать; в режиме — поставить точку. Точка дня
     ставится, пока их меньше трёх; цель, вещь и дверь — одним тапом. */
  function zhitel(c) {
    const st = t.st;
    const naZhitelya = zhitelNa(st, c.x, c.y);
    if (naZhitelya && (!t.zhitelRezhim || t.zhitelRezhim === 'den' || !t.zhitel)) {
      const same = t.zhitel && t.zhitel.x === c.x && t.zhitel.y === c.y;
      if (!same || !t.zhitelRezhim) {
        t.zhitel = { x: c.x, y: c.y };
        t.zhitelRezhim = null;
        onChange('zhitel');
        return false;
      }
    }
    if (!t.zhitel || !zhitelNa(st, t.zhitel.x, t.zhitel.y)) {
      t.zhitel = null;
      onChange('podskazka-zhitel');
      return false;
    }
    if (t.zhitelRezhim === 'den') return dobavitTochkuDnya(st, t.zhitel.x, t.zhitel.y, c.x, c.y) > 0;
    if (t.zhitelRezhim) {
      const ok = postavitTochkuZadaniya(st, t.zhitel.x, t.zhitel.y, t.zhitelRezhim, c.x, c.y);
      t.zhitelRezhim = null;
      return ok;
    }
    return false;
  }

  t.mazok = (faza, c) => {
    if (t.instrument === 'ruka') return;
    if (faza === 'nachalo') {
      doMazka = snimok(t.st);
      posledn = c;
      const p = poId(t.vybor);
      if (t.instrument === 'marshrut') marshrut(c);
      else if (t.instrument === 'zhitel') zhitel(c);
      else if (t.instrument === 'pryam' && p && p.rod === 'kletka') t.pryam = { x0: c.x, y0: c.y, x1: c.x, y1: c.y };
      else if (p && p.rod !== 'kletka' && ['kist', 'pryam', 'zalivka'].includes(t.instrument)) postavitShtuku(c);
      else primenit(c);
      onChange('mazok');
      return;
    }
    if (faza === 'dvizhenie' && doMazka !== null) {
      if (t.pryam) { t.pryam.x1 = c.x; t.pryam.y1 = c.y; onChange('mazok'); return; }
      const p = poId(t.vybor);
      const polosa = t.instrument === 'lastik' || (t.instrument === 'kist' && p && p.rod === 'kletka');
      if (polosa) {
        for (const k of otrezok(posledn, c)) primenit(k);
        onChange('mazok');
      }
      posledn = c;
      return;
    }
    if (faza === 'konec' && doMazka !== null) {
      if (t.pryam) {
        const p = poId(t.vybor);
        pryamougolnik(t.st, t.pryam.x0, t.pryam.y0, t.pryam.x1, t.pryam.y1, p.tile);
        t.pryam = null;
      }
      const izmeneno = snimok(t.st) !== doMazka;
      if (izmeneno) zapomnit(doMazka);
      doMazka = null;
      onChange(izmeneno && t.instrument === 'zhitel' ? 'pravka' : 'konec');
      return;
    }
    if (faza === 'otmena' && doMazka !== null) {
      t.st = izSnimka(doMazka);
      t.pryam = null;
      doMazka = null;
      onChange('pravka');
    }
  };

  t.otmena = () => {
    if (!t.nazad.length) return false;
    t.vpered.push(snimok(t.st));
    t.st = izSnimka(t.nazad.pop());
    onChange('pravka');
    return true;
  };

  t.povtor = () => {
    if (!t.vpered.length) return false;
    t.nazad.push(snimok(t.st));
    t.st = izSnimka(t.vpered.pop());
    onChange('pravka');
    return true;
  };

  t.pravka = pravka;
  return t;
}
