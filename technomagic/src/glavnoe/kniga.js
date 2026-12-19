/*
 * ТЕХНОМАГИЯ — книга заклинаний на экране (часть бывшего src/main.js).
 */

import { bookPages, bookCount, elementMarks, vidimyeVeshchestva } from '../book.js';
import { OTKRYTIYA, tekstOtkrytiya } from '../zhurnal-mira.js';
import { iconTag } from '../icons.js';
import { pulse } from '../pulse.js';
import { ui, book } from './osnova.js';
import { S } from './sostoyanie.js';
import { formatTime } from './etazh.js';
import { vseSkhemy } from '../vvod/skhema.js';
import { ustroystvo, semyaPada } from './ekran.js';
import { dostizheniyaStranica, pometitKnigu } from './dostizheniya.js';
import { mehanikaPonyata } from './mehaniki.js';
import { renderNavyki, pokazatVkladku } from './navyki.js';

/* =========================================================
   КНИГА
   ========================================================= */

function renderTome() {
  const pages = bookPages(book);
  const count = bookCount(book);
  /* Деревня: сколько рук в этом прохождении — столько стихий в связке
     доступно (book.js, vidimyeVeshchestva; п.41). Счётчик — от доступного. */
  const ruk = S.level && S.level.derevnya ? (S.level.stack || 1) : null;
  const vidno = vidimyeVeshchestva(pages.substances, ruk);
  if (Number.isFinite(ruk)) {
    count.substances = vidno.filter((e) => e.known).length;
    count.substancesTotal = vidno.length;
    const imen = pages.signatures.filter((e) => e.elements.length <= ruk);
    count.signatures = imen.filter((e) => e.known).length;
    count.signaturesTotal = imen.length;
  }

  const dost = dostizheniyaStranica();
  count.observations = (book.otkrytiya ? book.otkrytiya.size : 0) + count.observations;
  count.observationsTotal = OTKRYTIYA.length + count.observationsTotal;
  ui.tomeCount.textContent =
    `${count.substances}/${count.substancesTotal} · ИМЕННЫХ ${count.signatures}/${count.signaturesTotal}`
    + ` · МИР ${count.observations}/${count.observationsTotal} · ДОСТ ${dost.n}/${dost.total}`;

  /* Счёт попытки — те же числа, что в HUD (updateHud); на телефоне стоя
     в объёмном виде HUD со счётом спрятан, и видны они здесь. */
  if (ui.tomeStats && S.world) {
    /* Деревня (шлифовка 13.10, п.2): без ВЫРЕЗАНО и СЧЁТ — цель там не бой. */
    ui.tomeStats.textContent = (S.level && S.level.derevnya
      ? `ВРЕМЯ ${formatTime(S.world.time)}`
      : `ВЫРЕЗАНО ${S.world.kills}/${S.world.total} · ВРЕМЯ ${formatTime(S.world.time)} · СЧЁТ ${S.score ? S.score.state.score : 0}`)
      + (S.world.systemic ? ` · СВЯЗЕЙ ${S.world.systemic.actions}` : '');
  }

  /* Связки — только когда игрок о них уже знает (book.js, vidimyeVeshchestva). */
  ui.tomeSubstances.innerHTML = vidno.map((entry) => {
    const marks = elementMarks(entry.elements)
      .map((element) => `<i style="background:${entry.known ? element.colour : '#4a4358'}"></i>`)
      .join('');

    /* Неоткрытое показывает размер состава: это и есть подсказка, где
       искать, — и единственная, какую книга даёт. */
    const name = entry.known
      ? `<b class="tome-name" style="color:${entry.colour}">${entry.name}</b>`
      : `<b class="tome-name">${'?'.repeat(entry.size + 2)}</b>`;
    const note = entry.known && entry.note
      ? `<span class="tome-note">${entry.note}</span>`
      : '';

    /* Значок только у открытого: закрытая клетка обязана оставаться
       вопросом, а картинка выдала бы ответ раньше времени. */
    const icon = entry.known ? iconTag(entry.name) : '';

    return `<div class="tome-cell" data-known="${entry.known ? 1 : 0}">`
      + `<span class="tome-marks">${marks}</span>${icon}${name}${note}</div>`;
  }).join('');

  /*
   * Заклинание попадает в список, как только известно его вещество: игрок
   * должен видеть, что в ЛАВЕ что-то есть, и искать порядок, а не гадать,
   * существует ли то, что он ищет. Остальные сворачиваются в одну строку —
   * десять одинаковых «???» подряд не сообщают ничего, кроме длины списка.
   */
  const dostupnye = Number.isFinite(ruk) ? pages.signatures.filter((e) => e.elements.length <= ruk) : pages.signatures;
  const shown = dostupnye.filter((entry) => entry.known || entry.hinted);
  const rest = dostupnye.length - shown.length;

  ui.tomeSignatures.innerHTML = shown.map((entry) => {
    if (entry.known) {
      return `<li data-known="1" style="border-left-color:${entry.colour}">`
        + iconTag(entry.name)
        + `<b class="tome-sign" style="color:${entry.colour}">${entry.name}</b> `
        + `<span class="tome-recipe">${entry.substance} · ${entry.form}</span>`
        + `<br><span class="tome-note">${entry.note}</span></li>`;
    }

    return `<li data-known="0" style="border-left-color:${entry.colour}">`
      + `<b class="tome-sign">???</b> `
      + `<span class="tome-recipe">${entry.substance} · ${entry.form}</span>`
      + `<br><span class="tome-note">${entry.formHint}</span></li>`;
  }).join('')
    + (rest
      ? `<li data-known="0"><span class="tome-note">`
        + `ещё ${rest} — их вещества пока не открыты</span></li>`
      : '');

  /* «ЧТО Я УЗНАЛ О МИРЕ» (27.10): только то, что игрок сам сделал и мир
     ответил (src/zhurnal-mira.js); остальное — числом, без подсказок. */
  const uznal = [...(book.otkrytiya || [])].filter((id) => tekstOtkrytiya(id));
  const nabl = pages.observations.filter((entry) => entry.known);
  const ostalos = OTKRYTIYA.length - uznal.length;
  ui.tomeObservations.innerHTML = uznal.map((id) => `<li data-known="1" data-otkrytie="${id}"><b class="tome-sign">${tekstOtkrytiya(id)}</b></li>`).join('')
    + nabl.map((entry) => `<li data-known="1"><b class="tome-sign">${entry.name}</b><br><span class="tome-note">${entry.note}</span></li>`).join('')
    + `<li data-known="0"><span class="tome-note">${uznal.length ? `ещё ${ostalos} — проверяй сам` : 'пока пусто — пробуй стихии на всём, что видишь'}</span></li>`;
}

function showTome() {
  /* Книга — половина игры, и до сих пор неизвестно, открывает ли её
     кто-нибудь вообще. Считаем только сам факт открытия и сколько к тому
     моменту найдено: что именно найдено — это уже про человека. */
  pulse('kniga-otkryta', { naydeno: bookCount(book).substances });
  pometitKnigu(false);
  mehanikaPonyata('kniga');

  renderTome();
  /* Вкладка «НАВЫКИ» (src/glavnoe/navyki.js): открывается на «КНИГА». */
  renderNavyki();
  pokazatVkladku('kniga');
  /* Страница «КАК УПРАВЛЯТЬ»: все три устройства, первым — чем играют;
     в «Проще» раскрыта сразу. */
  const skhema = document.getElementById('tomeSkhema');
  const body = document.getElementById('tomeSkhemaBody');
  if (body) body.innerHTML = vseSkhemy(ustroystvo(), semyaPada());
  if (skhema && S.proshe.on) skhema.open = true;
  ui.tome.hidden = false;
  S.tomeVisible = true;
}

export function hideTome() {
  ui.tome.hidden = true;
  S.tomeVisible = false;
}

export function toggleTome() {
  if (S.tomeVisible) hideTome();
  else showTome();
}
