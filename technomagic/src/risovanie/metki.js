/*
 * ТЕХНОМАГИЯ — отрисовка. Метки над миром, а не в интерфейсе: знак состояния над магом, значки
 * тревоги и разговора, брошенные монеты, места обыска. Всё, что подсказывает
 * игроку, что у стражи в голове.
 */

import { TILE_SIZE } from '../level.js';
import { BODY } from '../world.js';
import { GROUND, groundAt, conducts } from '../field.js';
import { coneTint, guardMark, COIN_NOISE, RING_TIME } from '../vidimost.js';
import { speechMarks } from '../zhiteli-vid.js';

/*
 * Состояние тела — цветом на самом теле.
 *
 * Поле видно на полу, но решение принимают по телу: кто из этих троих
 * мокрый, а кто уже выбежал из лужи. Считать это глазами по клеткам под
 * ногами нельзя — тела движутся, а мокрым остаются ещё три секунды после
 * того, как вышли. Поэтому свечение живёт на теле, а не под ним.
 *
 * Цвет — того вещества, в котором стоят или которым облиты. Он же и есть
 * ответ на «чем его брать»: синий значит мокрый, а мокрого берёт разряд.
 */
const STATE_COLOURS = {
  [GROUND.WATER]: '34,170,255',
  [GROUND.FIRE]: '255,90,25',
  [GROUND.ICE]: '160,230,255',
  [GROUND.MUD]: '186,152,72',
};

export function stateMark(g, world, body_) {
  /* Горящий — не состояние, а приговор: он ярче всего и не мигает. */
  if (body_.burning > 0) {
    const flicker = 0.6 + Math.random() * 0.4;
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = `rgba(255,120,40,${0.45 * flicker})`;
    g.beginPath();
    g.arc(body_.x, body_.y, BODY + 5 + Math.random() * 3, 0, 6.29);
    g.fill();
    g.restore();
    return;
  }

  if ((body_.brittle || 0) > 0) {
    g.save();
    g.strokeStyle = '#b9f4ff';
    g.globalAlpha = 0.75 + Math.sin(world.time * 12) * 0.2;
    g.lineWidth = 2;
    g.setLineDash([2, 3]);
    g.beginPath();
    g.arc(body_.x, body_.y, BODY + 9, 0, Math.PI * 2);
    g.stroke();
    g.setLineDash([]);
    g.restore();
  }

  /* «В крови» (src/mir/krov.js): тёмно-красное пятно на теле; водой смывается. */
  if ((body_.krov || 0) > 0) {
    g.save();
    g.fillStyle = `rgba(120,8,28,${0.55 * Math.min(1, body_.krov / 3)})`;
    g.beginPath();
    g.ellipse(body_.x, body_.y + 2, BODY * 0.8, BODY * 0.55, 0, 0, 6.29);
    g.fill();
    g.restore();
  }

  /* Промасленный (src/mir/maslo.js): тёмный отлив и радужная кромка —
     «этот загорится от любого огня рядом». */
  if ((body_.maslo || 0) > 0) {
    const a = Math.min(1, body_.maslo / 2);
    g.save();
    g.fillStyle = `rgba(16,12,22,${0.5 * a})`;
    g.beginPath();
    g.ellipse(body_.x, body_.y + 2, BODY * 0.9, BODY * 0.6, 0, 0, 6.29);
    g.fill();
    g.strokeStyle = `hsla(${((world.time || 0) * 90) % 360},80%,65%,${0.55 * a})`;
    g.lineWidth = 1.5;
    g.beginPath();
    g.arc(body_.x, body_.y, BODY + 6, 0, 6.29);
    g.stroke();
    g.restore();
  }

  const ground = groundAt(world, body_.x, body_.y);
  const wet = (body_.wet || 0) > 0;
  const colour = STATE_COLOURS[ground] || (wet ? STATE_COLOURS[GROUND.WATER] : null);
  if (!colour) return;

  /* Слабое свечение, а не заливка: метка не должна спорить с кольцом
     стойкости — то говорит, чем НЕ брать, и оно важнее. */
  const pulse = 0.72 + Math.sin(world.time * 4 + body_.x) * 0.28;
  const r = BODY + 11;

  g.save();
  g.globalCompositeOperation = 'lighter';
  const glow = g.createRadialGradient(body_.x, body_.y, 1, body_.x, body_.y, r);
  glow.addColorStop(0, `rgba(${colour},${0.55 * pulse})`);
  glow.addColorStop(0.6, `rgba(${colour},${0.32 * pulse})`);
  glow.addColorStop(1, `rgba(${colour},0)`);
  g.fillStyle = glow;
  g.beginPath();
  g.arc(body_.x, body_.y, r, 0, 6.29);
  g.fill();
  g.restore();

  /*
   * Отдельная метка на мокром: разряд по нему пойдёт дальше, по всей
   * связной воде. Это единственное состояние с готовым ответом, поэтому
   * оно и подписано цветом ответа — молнией. Метка появляется, только
   * если молния у игрока вообще есть: рисовать подсказку к тому, чего
   * нет в руках, — обещание, которого игра не держит.
   */
  if (conducts(world, body_) && world.elements.includes('bolt')) {
    g.strokeStyle = `rgba(255,225,77,${0.35 + pulse * 0.4})`;
    g.lineWidth = 1.6;
    g.setLineDash([3, 4]);
    g.beginPath();
    g.arc(body_.x, body_.y, BODY + 12, 0, 6.29);
    g.stroke();
    g.setLineDash([]);
  }
}

/*
 * МОНЕТА (слой «б», moneta.js). Монеты бывают только на этаже со светом
 * («Башня»), поэтому рисуются поверх ночи — блеск металла и звон видно
 * и во тьме, а для того монету и бросают.
 *   летит   — серебряный кружок со следом;
 *   лежит   — кружок, блестит раз в секунду (её можно подобрать);
 *   звон    — кольцо от места падения до края слышимости МГС (5.4
 *             клетки) за RING_TIME: кто внутри, тот услышал;
 *   «куда?» — кнопка взведена: пунктир до места падения (шаги moneta.js,
 *             не прямая до пальца) и бледный круг — докуда услышат.
 */
export function drawCoins(g, world) {
  /* Камни посоха (деревня, src/derevnya/sled.js) — голубой ромб с кольцом. */
  for (const k of world.kamni || []) {
    if (k.vzyat) continue;
    g.save();
    g.fillStyle = '#7fd6ff';
    g.strokeStyle = 'rgba(159,232,255,0.6)';
    g.beginPath();
    g.moveTo(k.x, k.y - 7); g.lineTo(k.x + 5, k.y); g.lineTo(k.x, k.y + 7); g.lineTo(k.x - 5, k.y);
    g.closePath();
    g.fill();
    g.beginPath();
    g.arc(k.x, k.y, 11, 0, 6.29);
    g.stroke();
    g.restore();
  }
  for (const v of (world.nosha && world.nosha.lezhit) || []) {
    g.save();
    g.fillStyle = '#8a8f96';
    g.fillRect(v.x - 4, v.y - 5, 8, 10);
    g.restore();
  }
  if (!world.coins) return;
  g.save();
  const aim = world.coinAim;
  if (aim && world.player.alive) {
    g.setLineDash([5, 5]);
    g.strokeStyle = 'rgba(207,216,220,0.7)';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(world.player.x, world.player.y);
    g.lineTo(aim.x, aim.y);
    g.stroke();
    g.beginPath();
    g.arc(aim.x, aim.y, 9, 0, 6.29);
    g.stroke();
    g.setLineDash([2, 7]);
    g.strokeStyle = 'rgba(207,216,220,0.35)';
    g.beginPath();
    g.arc(aim.x, aim.y, COIN_NOISE, 0, 6.29);
    g.stroke();
    g.setLineDash([]);
  }
  for (const coin of world.coins) {
    if (!coin.landed) {
      const speed = Math.hypot(coin.vx, coin.vy) || 1;
      g.strokeStyle = 'rgba(207,216,220,0.45)';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(coin.x, coin.y);
      g.lineTo(coin.x - (coin.vx / speed) * 14, coin.y - (coin.vy / speed) * 14);
      g.stroke();
    }
    const glint = coin.landed ? 0.55 + 0.45 * Math.max(0, Math.sin(world.time * 6.3 + coin.x)) : 1;
    g.fillStyle = `rgba(232,238,240,${glint})`;
    g.beginPath();
    g.arc(coin.x, coin.y, coin.landed ? 3.2 : 3.8, 0, 6.29);
    g.fill();
    if (coin.landed && coin.t < RING_TIME) {
      const k = coin.t / RING_TIME;
      g.strokeStyle = `rgba(232,238,240,${0.85 * (1 - k)})`;
      g.lineWidth = 2.5;
      g.beginPath();
      g.arc(coin.x, coin.y, Math.max(4, COIN_NOISE * k), 0, 6.29);
      g.stroke();
      g.strokeStyle = `rgba(232,238,240,${0.25 * (1 - k)})`;
      g.lineWidth = 1;
      g.beginPath();
      g.arc(coin.x, coin.y, COIN_NOISE, 0, 6.29);
      g.stroke();
    }
  }
  g.restore();
}

/*
 * ОБЫСК (слой «в», ai.js `search`): донесли или нашли пропажу — двое
 * идут на место и прочёсывают его. Место — лиловым пунктиром тем же
 * цветом, что взгляд обыскивающих, и словом: игрок видит, куда ушли
 * стражи и какой пост открыт.
 */
export function drawSearchSpots(g, world) {
  if (!world.trevoga) return;
  const spots = [];
  for (const e of world.enemies) {
    if (!e.alive || e.downed > 0 || e.state !== 'search' || !e.searchPoint) continue;
    if (spots.some((s) => Math.hypot(s.x - e.searchPoint.x, s.y - e.searchPoint.y) < 8)) continue;
    spots.push(e.searchPoint);
  }
  const tint = coneTint('search');
  for (const s of spots) {
    const beat = 0.6 + 0.4 * Math.sin(world.time * 4);
    g.save();
    g.setLineDash([6, 5]);
    g.lineDashOffset = -world.time * 20;
    g.strokeStyle = `rgba(${tint},${0.45 + 0.35 * beat})`;
    g.lineWidth = 2;
    g.beginPath();
    g.arc(s.x, s.y, TILE_SIZE * 1.4, 0, 6.29);
    g.stroke();
    g.setLineDash([]);
    g.font = '800 9px ui-monospace, Menlo, monospace';
    g.textAlign = 'center';
    g.lineWidth = 3;
    g.strokeStyle = 'rgba(6,8,14,.85)';
    g.strokeText('ОБЫСК', s.x, s.y - TILE_SIZE * 1.4 - 5);
    g.fillStyle = `rgb(${tint})`;
    g.fillText('ОБЫСК', s.x, s.y - TILE_SIZE * 1.4 - 5);
    g.restore();
  }
}

/*
 * МЕТКИ НАД ГОЛОВАМИ (слои «б»/«в»), поверх ночи:
 *   страж    «?» — идёт на шум или обыскивает, «!» — гонится (цвет —
 *            его взгляда, vidimost.js guardMark/coneTint);
 *   житель   «!» и пульсирующее кольцо — увидел преступление и бежит
 *            доносить (svideteli.js, witness.state === 'run'): его ещё
 *            можно перехватить;
 *   ты       звёзды над головой и качка — сбит с ног толчком стража
 *            (tolchok.js, player.stun): управление вернётся само.
 * Размер шрифта — в точках экрана, а не мира: метка читается при любом
 * приближении.
 */
export function drawAlertMarks(g, world, zoom) {
  const mark = (text, x, y, colour, size = 15) => {
    g.save();
    g.font = `900 ${size / zoom}px ui-monospace, Menlo, monospace`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = 4 / zoom;
    g.strokeStyle = 'rgba(6,8,14,.9)';
    g.strokeText(text, x, y);
    g.fillStyle = colour;
    g.fillText(text, x, y);
    g.restore();
  };
  if (world.trevoga) {
    for (const e of world.enemies) {
      const m = guardMark(e);
      if (m) mark(m, e.x, e.y - BODY - 14, `rgb(${coneTint(e.state)})`);
    }
  }
  for (const civ of world.civilians || []) {
    if (!civ.alive || !civ.witness || civ.witness.state !== 'run') continue;
    const beat = 0.5 + 0.5 * Math.sin(world.time * 9);
    g.save();
    g.strokeStyle = `rgba(255,140,60,${0.4 + 0.5 * beat})`;
    g.lineWidth = 2;
    g.beginPath();
    g.arc(civ.x, civ.y, BODY + 8 + beat * 3, 0, 6.29);
    g.stroke();
    g.restore();
    mark('!', civ.x, civ.y - BODY - 14, '#ff8c3c', 17);
  }
  const p = world.player;
  if (p.alive && (p.stun || 0) > 0) {
    for (let i = 0; i < 3; i += 1) {
      const a = world.time * 7 + (i * Math.PI * 2) / 3;
      mark('✦', p.x + Math.cos(a) * 11, p.y - BODY - 10 + Math.sin(a) * 4, '#ffe14d', 14);
    }
  }
}

/*
 * ЖИТЕЛИ (слой «г»), поверх ночи — их надо найти и в темноте:
 *   «…» в облачке над головой — житель станет говорить (zhiteli-vid.js,
 *        speechMarks: не видел преступления, не уговорён, нет розыска
 *        и тревоги); ярче и выше — он в дальности разговора, кнопка
 *        ГОВОРИТЬ горит; «»» — с ним сейчас разговор;
 *   подпись под героем «ГОВОРИТЬ (F) · КУЗНЕЦ» (world.talkPrompt — её
 *        кладёт main.js, тот же текст на телефоне без клавиши);
 *   молот кузнеца, пока лежит (world.zhiteli.hammer) — цель «Молота».
 * Размер — в точках экрана, как у «?» и «!» стражи.
 */
export function drawTalkMarks(g, world, zoom) {
  const zh = world.zhiteli;
  if (!zh) return;
  const hammer = zh.hammer;
  if (hammer && !hammer.taken) {
    g.save();
    g.translate(hammer.x, hammer.y + 4);
    g.rotate(-0.55);
    g.fillStyle = '#7a5532';
    g.fillRect(-1.6, -3, 3.2, 15);
    g.fillStyle = '#c9d2d6';
    g.strokeStyle = 'rgba(6,8,14,.9)';
    g.lineWidth = 1.2;
    g.fillRect(-6.5, -7.5, 13, 6);
    g.strokeRect(-6.5, -7.5, 13, 6);
    g.restore();
  }

  for (const m of speechMarks(world, world.talkNear || null)) {
    const bob = m.mode === 'near' ? Math.sin(world.time * 5) * 1.5 : 0;
    const w = (m.mode === 'idle' ? 22 : 27) / zoom;
    const h = (m.mode === 'idle' ? 13 : 16) / zoom;
    const x = m.x;
    const y = m.y - BODY - 19 + bob / zoom - (m.mode === 'idle' ? 0 : 2 / zoom);
    g.save();
    g.globalAlpha = m.mode === 'idle' ? 0.82 : 1;
    g.fillStyle = m.mode === 'talk' ? '#ffe9a8' : '#f2e6c9';
    g.strokeStyle = 'rgba(6,8,14,.92)';
    g.lineWidth = 2 / zoom;
    if (m.mode !== 'idle') { g.shadowColor = '#f2e6c9'; g.shadowBlur = 10; }
    g.beginPath();
    g.roundRect(x - w / 2, y - h / 2, w, h, 4 / zoom);
    g.moveTo(x - 3 / zoom, y + h / 2);
    g.lineTo(x, y + h / 2 + 4 / zoom);
    g.lineTo(x + 3 / zoom, y + h / 2);
    g.fill();
    g.stroke();
    g.shadowBlur = 0;
    g.fillStyle = '#16120c';
    g.font = `900 ${(m.mode === 'idle' ? 11 : 13) / zoom}px ui-monospace, Menlo, monospace`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(m.mode === 'talk' ? '»' : '…', x, y - (m.mode === 'talk' ? 0 : 2 / zoom));
    g.restore();
  }

  const prompt = world.talkPrompt;
  const p = world.player;
  if (prompt && p.alive) {
    g.save();
    g.font = `900 ${12 / zoom}px ui-monospace, Menlo, monospace`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const y = p.y + BODY + 18 / zoom + 6;
    const tw = g.measureText(prompt.text).width + 14 / zoom;
    g.fillStyle = 'rgba(7,11,13,.86)';
    g.fillRect(p.x - tw / 2, y - 9 / zoom, tw, 18 / zoom);
    g.strokeStyle = '#f2e6c9';
    g.lineWidth = 1 / zoom;
    g.strokeRect(p.x - tw / 2, y - 9 / zoom, tw, 18 / zoom);
    g.fillStyle = '#f2e6c9';
    g.fillText(prompt.text, p.x, y);
    g.restore();
  }
}
