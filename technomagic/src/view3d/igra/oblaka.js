/*
 * Изометрия игры, часть накладки (nakladka.js): реплики над головой —
 * облаками (этап 11, 27.10). Геометрия и очередь — src/razgovor-vid/oblako.js,
 * здесь только холст: облако, хвост, печать по буквам, запись рамки в пульт
 * (ctx.teksty — замер экрана считает облако целиком, а не строку).
 *
 * Где герой и собеседник — тоже отсюда (YAKOR): лестница разговора (DOM)
 * ставится рядом с жителем и не ложится на героя.
 */

import { OBLAKO, YAKOR, daleko, peresechenie, razbit, razmerOblaka, polozhitOblako, sozdatOchered, shagOcheredi, prozrachnost, napechatano } from '../../razgovor-vid/oblako.js';

const SHRIFT = (size) => `700 ${size}px ui-monospace, Menlo, monospace`;
/* Рамка облака героя — бирюза героя, жителя — бумага. */
const KAYMA = { geroy: '#7ffcff', zhitel: '#f2e6c9' };

export function sozdatOblaka() {
  const ochered = sozdatOchered();

  /* Рамка героя на экране: ступни и макушка. */
  function ramkaGeroya(at, p) {
    const f = at(p.x, p.y, 0);
    const hd = at(p.x, p.y, 1.9);
    const vys = Math.abs(f.y - hd.y);
    const w = Math.max(24, vys * 0.5);
    return { x: f.x - w / 2, y: hd.y - 2, w, h: vys + 6 };
  }

  /* Каждый кадр, до остальных подписей: где герой и собеседник. */
  function yakorya(world, at, W, H) {
    const p = world.player;
    YAKOR.W = W; YAKOR.H = H;
    YAKOR.geroy = p ? ramkaGeroya(at, p) : null;
    /* Стража в кадре: мир не стоит, и лестница разговора её не закрывает. */
    YAKOR.vragi = (world.enemies || []).filter((e) => e.alive).map((e) => ramkaGeroya(at, e))
      .filter((r) => r.x + r.w > 0 && r.x < W && r.y + r.h > 0 && r.y < H);
    const zh = world.zhiteli;
    const civ = zh && zh.talk ? (world.civilians || []).find((c) => c.resident && c.resident.id === zh.talk.with) : null;
    YAKOR.zhitel = civ ? at(civ.x, civ.y, 1.8) : null;
    YAKOR.nogi = civ ? at(civ.x, civ.y, 0) : null;
  }

  /*
   * Облака реплик. izbegat — что не закрывать (кнопки, разговор, подпись у
   * героя); герой — всегда. Возвращает рамки видимых облаков (для платы
   * «+N» и имени заклинания).
   */
  function risovat(g, world, at, W, H, izbegat, teksty, t) {
    const uzkiy = W < OBLAKO.uzkiy;
    const size = uzkiy ? OBLAKO.shriftUzkiy : OBLAKO.shrift;
    const maxW = (uzkiy ? Math.floor(W * OBLAKO.dolyaUzkogo) : OBLAKO.shirina) - OBLAKO.polyaX * 2;
    const gran = { x0: OBLAKO.kray, y0: OBLAKO.kray, x1: W - OBLAKO.kray, y1: H - OBLAKO.kray };
    g.font = SHRIFT(size);
    const mera = (s) => g.measureText(s).width;
    const geroy = YAKOR.geroy;
    const mesto = (z, drugie) => {
      if (!z.stroki) {
        z.stroki = razbit(z.text, mera, maxW);
        Object.assign(z, razmerOblaka(z.stroki, mera, size));
      }
      /* Мир кладёт реплику на 20–22 точки «выше» по y (так видно в плоском
         виде); в изометрии это сдвиг вбок — точка возвращается к голове. */
      const yakor = at(z.x, z.y + 21, 1.8);
      if (daleko(yakor, W, H)) return null;
      /* Кнопки и блоки экрана, лестница разговора (свежая, не из кэша
         кнопок), соседние облака, герой — по возрастанию цены. */
      const iz = [...izbegat.map((r) => ({ ...r, ves: r.ves || 2 })), ...(YAKOR.lestnica || []).map((r) => ({ ...r, ves: 3 })), ...drugie.map((r) => ({ ...r, ves: 3 }))];
      if (geroy) iz.push({ ...geroy, ves: 8 });
      const o = polozhitOblako({ w: z.w, h: z.h, yakor, gran, izbegat: iz });
      /* На разговор облако не ложится никогда: места нет — ждёт (очередь). */
      if ((YAKOR.lestnica || []).some((r) => peresechenie(r, o) > 0)) return null;
      return { x: o.x, y: o.y, w: o.w, h: o.h, hvost: o.hvost };
    };
    const vidny = shagOcheredi(ochered, world, t, mesto);
    for (const z of vidny) {
      const r = z.ramka;
      const a = prozrachnost(z, t);
      if (a <= 0) continue;
      g.save();
      g.globalAlpha = a;
      g.font = SHRIFT(size);
      teksty.push({ kanal: z.geroy ? 'replika-geroya' : 'replika', text: z.text, x: r.x, y: r.y, w: r.w, h: r.h });
      /* Облако и хвост одной фигурой. */
      g.beginPath();
      g.roundRect(r.x, r.y, r.w, r.h, 10);
      const hv = r.hvost;
      const dy = hv.storona === 'niz' ? r.y + r.h - 1 : r.y + 1;
      g.moveTo(hv.osnova - 7, dy);
      g.lineTo(hv.x, hv.y);
      g.lineTo(hv.osnova + 7, dy);
      g.closePath();
      g.fillStyle = 'rgba(7,8,11,.93)';
      g.fill();
      g.lineWidth = 1.5;
      g.strokeStyle = z.geroy ? KAYMA.geroy : `${KAYMA.zhitel}88`;
      g.stroke();
      /* Печать по буквам: строки — те же, что у полного текста. */
      let ostalos = napechatano(z.text, t - z.start);
      g.fillStyle = z.geroy ? '#dffeff' : '#f4f1ea';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      z.stroki.forEach((s, n) => {
        const kusok = s.slice(0, Math.max(0, ostalos));
        ostalos -= s.length + 1;
        if (!kusok) return;
        const w = g.measureText(s).width;
        const y = r.y + OBLAKO.polyaY + size / 2 + n * (size + OBLAKO.mezhdu);
        g.textAlign = 'left';
        g.fillText(kusok, r.x + r.w / 2 - w / 2, y);
      });
      g.restore();
    }
    return vidny.map((z) => ({ ...z.ramka, geroy: z.geroy }));
  }

  return { yakorya, risovat, ramkaGeroya };
}
