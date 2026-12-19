/*
 * «Комната»: ПОВТОР ЦЕПОЧКИ (разбор Fable 27.11, «Добавить»: «повтор
 * цепочки в замедлении при ≥ 3 звеньях»). Запись кадров, а не пересчёт мира:
 * пересчёт со снимка пересобрал бы случайность ИИ и тела Rapier и мог
 * показать не то, что было (src/komnata/cepochka.js, шапка).
 *
 * ЗАПИСЬ — всё время партии: POVTOR.fps раз в секунду готовый кадр экрана
 * (WebGL сразу после отрисовки + слой подписей, как кадры квитанции,
 * src/final/kvitanciya.js) копируется в маленький холст из кольца на
 * POVTOR.sek секунд. Без кодирования в JPEG — копия холста в холст, дёшево.
 * ПОКАЗ — когда мир отметил цепочку (world.komnataZamedleno, свеча подожгла
 * сено после ветра в бочку): через POVTOR.posle секунд в углу экрана идёт
 * повтор записанного в половинной скорости, подпись «ПОВТОР · ×0,5».
 * Игру не останавливает; касание по повтору — закрыть. Один раз за партию.
 * Ничего никуда не уходит: кадры живут в памяти вкладки (свод п.30).
 */

export const POVTOR = { on: true, fps: 12, sek: 5, posle: 2.5, skorost: 0.5, shir: 320, vys: 180 };

let kolco = [];
let zapisanoV = 0;
let dlyaMira = null;
let zhdyot = null;
let pokaz = null;

function holsty(doc) {
  return [doc.getElementById('screen3d'), doc.getElementById('screen')].filter((c) => c && c.width && c.height);
}

/* Сразу после отрисовки кадра (src/glavnoe/kadr.js). */
export function povtorPosleKadra(world, doc = document, now = performance.now()) {
  if (!POVTOR.on || !world || !world.level || !world.level.komnata) return;
  if (world !== dlyaMira) { dlyaMira = world; kolco = []; zhdyot = null; zakryt(doc); }
  if (now - zapisanoV >= 1000 / POVTOR.fps) {
    zapisanoV = now;
    const n = POVTOR.fps * POVTOR.sek;
    const c = kolco.length >= n ? kolco.shift().c : doc.createElement('canvas');
    c.width = POVTOR.shir;
    c.height = POVTOR.vys;
    const g = c.getContext('2d');
    if (g) {
      for (const h of holsty(doc)) {
        const k = Math.min(h.width / POVTOR.shir, h.height / POVTOR.vys);
        const sw = POVTOR.shir * k;
        const sh = POVTOR.vys * k;
        g.drawImage(h, (h.width - sw) / 2, (h.height - sh) / 2, sw, sh, 0, 0, POVTOR.shir, POVTOR.vys);
      }
      kolco.push({ c, t: now });
    }
  }
  if (world.komnataZamedleno && !world.komnataPovtor && !zhdyot) { world.komnataPovtor = true; zhdyot = now + POVTOR.posle * 1000; }
  if (zhdyot && now >= zhdyot) { zhdyot = null; pokazat(doc, kolco.slice(), now); }
  if (pokaz) igrat(now);
}

function zakryt(doc) {
  if (pokaz && pokaz.box && pokaz.box.parentNode) pokaz.box.remove();
  pokaz = null;
  if (doc && doc.body) delete doc.body.dataset.povtor;
}

function pokazat(doc, kadry, now) {
  if (!kadry.length) return;
  const box = doc.createElement('div');
  box.className = 'povtor';
  box.setAttribute('role', 'img');
  box.setAttribute('aria-label', 'Повтор цепочки');
  const ekran = doc.createElement('canvas');
  ekran.width = POVTOR.shir;
  ekran.height = POVTOR.vys;
  const podpis = doc.createElement('span');
  podpis.textContent = 'ПОВТОР · ×0,5';
  box.append(ekran, podpis);
  box.addEventListener('pointerdown', (e) => { e.stopPropagation(); zakryt(doc); });
  doc.body.append(box);
  doc.body.dataset.povtor = String(kadry.length);
  pokaz = { box, ekran, kadry, start: now, pokazano: 0 };
}

function igrat(now) {
  const p = pokaz;
  const shag = 1000 / POVTOR.fps / POVTOR.skorost;
  const i = Math.max(0, Math.floor((now - p.start) / shag));
  if (i >= p.kadry.length) { zakryt(p.box.ownerDocument); return; }
  if (i !== p.tekushchiy) {
    p.tekushchiy = i;
    p.pokazano += 1;
    const g = p.ekran.getContext('2d');
    if (g) g.drawImage(p.kadry[i].c, 0, 0);
    p.box.ownerDocument.body.dataset.povtorPokazano = String(p.pokazano);
  }
}
