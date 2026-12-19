/*
 * ТЕХНОМАГИЯ — отрисовка. Маг, вид сверху: одежда магов по ролям, выбор листа кадров и сама
 * фигура (mage) — плечи, капюшон, посох, свечение стихии. Её рисуют и
 * игрок, и враги, и тела, и жители операций.
 */

import { BODY } from '../world.js';
import { art, drawDirFrame } from '../art.js';

/* Одежда магов. Игрок светлее всех: его надо находить в свалке мгновенно. */
export const ROBES = {
  player: { robe: '#2b5f86', robeLit: '#59a8cf', trim: '#9df9ff', hood: '#0d1c28' },
  thug:   { robe: '#3a2030', robeLit: '#6b3b53', trim: '#ff6a86', hood: '#1d0f18' },
  caster: { robe: '#2a2340', robeLit: '#4d4175', trim: '#b98cff', hood: '#150f22' },
  carrier:{ robe: '#20323a', robeLit: '#3a5c6c', trim: '#8fe6ff', hood: '#101d22' },
  civil:  { robe: '#4a463d', robeLit: '#817667', trim: '#d7c9a7', hood: '#29261f' },
  hostage:{ robe: '#3c4b45', robeLit: '#678277', trim: '#b9ffe4', hood: '#202a26' },
  dead:   { robe: '#22242a', robeLit: '#2c2f36', trim: '#4a4e57', hood: '#141519' },
};

/* =======================================================
   МАГ
   =======================================================
   Сверху видно плечи, капюшон и посох — и всё. Лица нет
   намеренно: тёмный провал капюшона читается как маг и не
   требует ни одного пикселя мимики.
   ======================================================= */

/*
 * Лист мага под действие. Замах и каст важнее ходьбы: по ним игрок
 * понимает, что сейчас прилетит, и подменять их шагом значило бы прятать
 * единственное предупреждение.
 */
function sheetFor(o) {
  if (!o.sheet) return null;
  if (o.sheet === 'corpse') return art('mage-corpse');

  if ((o.cast || 0) > 0.05 || (o.swing || 0) > 0.05) {
    const strike = art(`mage-${o.sheet}-cast`) || art(`mage-${o.sheet}-swing`);
    if (strike) return strike;
  }
  if (o.moving) {
    const walk = art(`mage-${o.sheet}-walk`);
    if (walk) return walk;
  }
  return art(`mage-${o.sheet}-idle`);
}

/* На экране тело — около двадцати шести пикселей; кадр рисуется крупнее,
   потому что посох и ирокез выходят за пределы фигуры. */
const MAGE_SIZE = 46;

/*
 * Игрок крупнее MAGE_SIZE (найдено 23–25.09: непрозрачная часть кадра
 * mage-player-idle.png занимает 7–9% площади 128×128, то есть при
 * MAGE_SIZE силуэт на экране — около 13×25 px, меньше диаметра вечно
 * горящего кольца под ногами (BODY+8 = 17, то есть 34px). Фигура
 * тонет в кольце и превращается в один нечитаемый кружок, похожий на
 * кружок заложника (диаметр их силуэта около 24px). PLAYER_SIZE=90 даёт
 * фигуре высоту около 49px — заметно выше кольца (34px) и вдвое шире
 * заложника, силуэт торчит из кольца, а не тонет в нём, и по высоте
 * близок к предметам обстановки (бочка, кристалл — 48px), то есть не
 * выглядит игрушечным на их фоне. Врагов и заложника это не касается: у
 * них своих файлов спрайтов ещё нет, mage() рисует их процедурно и
 * MAGE_SIZE не читает.
 */
export const PLAYER_SIZE = 90;

export function mage(g, o) {
  const { x, y } = o;
  const palette = o.palette;
  const dx = Math.cos(o.angle);
  const dy = Math.sin(o.angle);

  /* Тень под фигурой — единственное, что подделывает объём сверху.
     Рисует её игра, а не картинка: у восьми направлений тень одна. */
  g.fillStyle = 'rgba(0,0,0,.4)';
  g.beginPath();
  g.ellipse(x + 1.5, y + 2, BODY + 3, BODY + 2, 0, 0, 6.29);
  g.fill();

  /*
   * Спрайт не вращается: у него восемь готовых сторон. Вращаемая фигура
   * не может иметь ни света сверху, ни ирокеза, ни асимметрии — а ровно
   * из этого и состоит вид законченной игры.
   */
  if (o.corpse) {
    const corpseSheet = art('mage-corpse');
    if (corpseSheet) {
      drawDirFrame(g, corpseSheet, o.angle, 0, x, y, MAGE_SIZE);
    } else {
      g.save();
      g.translate(x, y);
      g.rotate(o.angle);
      g.fillStyle = palette.robe;
      g.beginPath();
      g.ellipse(0, 0, BODY + 5, BODY - 1, 0, 0, 6.29);
      g.fill();
      g.strokeStyle = '#d7cbd7';
      g.globalAlpha = 0.65;
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(-5, -5); g.lineTo(5, 5);
      g.moveTo(5, -5); g.lineTo(-5, 5);
      g.stroke();
      g.restore();
    }
    return;
  }

  if (o.downed) {
    const proneSheet = o.sheet && art(`mage-${o.sheet}-idle`);
    const breath = 1 + Math.sin((o.phase || 0) * 0.7) * 0.025;
    g.save();
    g.translate(x, y);
    g.rotate(o.angle + Math.PI / 2);
    g.scale(1.08, breath * 0.72);
    if (proneSheet) {
      drawDirFrame(g, proneSheet, 0, 0, 0, 0, MAGE_SIZE);
    } else {
      g.fillStyle = palette.robe;
      g.beginPath();
      g.ellipse(0, 0, BODY + 5, BODY - 1, 0, 0, 6.29);
      g.fill();
      g.fillStyle = palette.hood;
      g.beginPath();
      g.arc(BODY + 5, 0, 5, 0, 6.29);
      g.fill();
      g.strokeStyle = palette.trim;
      g.globalAlpha = 0.8;
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(-BODY - 7, -BODY + 2);
      g.lineTo(BODY + 10, -BODY + 2);
      g.stroke();
    }
    g.restore();
    if (o.breathing) {
      const inhale = 0.45 + Math.sin((o.phase || 0) * 0.7) * 0.25;
      g.strokeStyle = `rgba(127,252,255,${inhale})`;
      g.lineWidth = 1.4;
      for (let ring = 0; ring < 2; ring += 1) {
        g.beginPath();
        g.arc(x + BODY + 7, y - 4, 3 + ring * 3, -1.1, 1.1);
        g.stroke();
      }
    }
    return;
  }

  const sheet = sheetFor(o);
  if (sheet) {
    const size = o.size || MAGE_SIZE;

    /*
     * Тёмный контур по силуэту (не заливка, а тень по альфе картинки):
     * тёмно-зелёный плащ на тёмно-зелёной траве иначе почти не отличить
     * по контрасту (найдено 25.09, замер травы и робы — оба в районе
     * 30–60 по каждому каналу). Тень читает только непрозрачные пиксели
     * кадра, поэтому контур повторяет силуэт, а не рамку кадра.
     */
    g.save();
    g.shadowColor = 'rgba(4,10,7,0.9)';
    g.shadowBlur = Math.max(2, size * 0.05);
    drawDirFrame(g, sheet, o.angle, Math.floor((o.phase || 0) * 2), x, y, size);
    g.restore();

    const heat = (o.charging ? 1 : 0) + (o.cast || 0);
    if (heat > 0.05 && o.glow) {
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.fillStyle = o.glow;
      g.globalAlpha = Math.min(0.8, 0.3 * heat);
      g.beginPath();
      g.arc(x + dx * 15, y + dy * 15, 5 + heat * 3, 0, 6.29);
      g.fill();
      g.restore();
    }
    return;
  }

  /* Плащ: круг, вытянутый назад — по нему видно, куда маг повёрнут. */
  const sway = o.phase ? Math.sin(o.phase) * 0.8 : 0;
  g.save();
  g.translate(x - dx * 2, y - dy * 2);
  g.rotate(o.angle);
  const grad = g.createLinearGradient(BODY, 0, -BODY - 4, 0);
  grad.addColorStop(0, palette.robeLit);
  grad.addColorStop(1, palette.robe);
  g.fillStyle = grad;
  g.beginPath();
  g.ellipse(0, 0, BODY + 3 + sway, BODY + 1, 0, 0, 6.29);
  g.fill();

  /* Светящаяся кромка по плечам — та самая «техно» половина техно-мага. */
  g.strokeStyle = o.glow || palette.trim;
  g.globalAlpha = 0.6;
  g.lineWidth = 1.4;
  g.beginPath();
  g.arc(0, 0, BODY + 2, -2.2, 2.2);
  g.stroke();
  g.globalAlpha = 1;
  g.restore();

  /* Капюшон смещён вперёд: сверху это и есть «смотрит туда». */
  g.fillStyle = palette.hood;
  g.beginPath();
  g.arc(x + dx * 3, y + dy * 3, BODY - 3, 0, 6.29);
  g.fill();

  g.fillStyle = o.glow || palette.trim;
  g.globalAlpha = 0.85;
  g.beginPath();
  g.arc(x + dx * 5.5, y + dy * 5.5, 1.6, 0, 6.29);
  g.fill();
  g.globalAlpha = 1;

  /* Посох. Он же показывает замах и выпуск: рука уходит вперёд. */
  const reach = 16 + (o.swing || 0) * 26 + (o.cast || 0) * 6;
  const handX = x + dx * 4 - dy * 7;
  const handY = y + dy * 4 + dx * 7;
  const tipX = handX + dx * reach;
  const tipY = handY + dy * reach;

  g.strokeStyle = '#0d0b12';
  g.lineWidth = 3.4;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(handX - dx * 6, handY - dy * 6);
  g.lineTo(tipX, tipY);
  g.stroke();

  g.strokeStyle = '#6b6274';
  g.lineWidth = 1.4;
  g.stroke();

  const heat = 0.5 + (o.charging ? 0.5 : 0) + (o.cast || 0);
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.fillStyle = o.glow || palette.trim;
  g.globalAlpha = Math.min(1, 0.45 * heat);
  g.beginPath();
  g.arc(tipX, tipY, 4 + heat * 2.4, 0, 6.29);
  g.fill();
  g.globalAlpha = 1;
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.arc(tipX, tipY, 1.5 + heat * 0.8, 0, 6.29);
  g.fill();
  g.restore();
}
