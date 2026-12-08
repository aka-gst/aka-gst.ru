// Большая панель «Подробнее» — одна на «Работу» и «Игры» (Сергей 05.12: «мелко, криво»; 07.12: «для игр — такое же большое
// красивое описание, мб со скринами»). Название, строка сути, пункты, кадры; без прокрутки: не влезло — 16 px, две колонки, 15–14 px, потом меньше
// кадров, потом последние пункты (сколько показано — в data-punktov / data-kadrov, для проверки). Закрытие — ✕ и Esc.
(() => {
  window.arkadaPodr = (hall, { onClose } = {}) => {
    const el = document.createElement('div'); el.className = 'ws-podr'; el.hidden = true; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'false');
    el.innerHTML = '<button class="ws-podr-x" type="button" aria-label="Закрыть">✕</button><h3 class="ws-podr-t"></h3><p class="ws-podr-k"></p><ul class="ws-podr-s"></ul><div class="ws-podr-kadry"></div>';
    hall.append(el);
    const t = el.querySelector('.ws-podr-t'); const k = el.querySelector('.ws-podr-k'); const ul = el.querySelector('.ws-podr-s'); const kd = el.querySelector('.ws-podr-kadry');
    const lishnee = () => el.scrollHeight > el.clientHeight + 1;
    const close = () => { if (el.hidden) return; el.hidden = true; document.documentElement.classList.remove('is-podr'); if (onClose) onClose(); };
    el.querySelector('.ws-podr-x').addEventListener('click', close);
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && !el.hidden) close(); });
    const vlezt = () => {
      el.style.removeProperty('--podr-f');
      const li = [...ul.children]; const im = [...kd.children];
      li.forEach((x) => { x.hidden = false; }); im.forEach((x) => { x.hidden = false; }); kd.hidden = !im.length;
      el.classList.remove('is-2k');
      if (lishnee()) el.style.setProperty('--podr-f', '16px');
      // 08.12 (Рот): все пункты обязаны быть видны — сперва две колонки (если панель широкая), потом шрифт до 14 px, и только потом резать
      if (lishnee() && el.clientWidth >= 560) el.classList.add('is-2k');
      for (const f of [15, 14]) if (lishnee()) el.style.setProperty('--podr-f', `${f}px`);
      for (let i = im.length - 1; i > 0 && lishnee(); i -= 1) im[i].hidden = true; // кадров — до одного
      for (let i = li.length - 1; i > 0 && lishnee(); i -= 1) li[i].hidden = true; // пунктов — до одного
      if (lishnee() && im.length) { im[0].hidden = true; kd.hidden = true; }
      el.dataset.punktov = `${li.filter((x) => !x.hidden).length}/${li.length}`;
      el.dataset.kadrov = `${im.filter((x) => !x.hidden).length}/${im.length}`;
    };
    // items: строки или готовые <li>; kadry: адреса картинок (только кадры с живой версии — их подбирает сборка)
    const open = ({ title = '', kicker = '', items = [], kadry = [], cvet } = {}) => {
      t.textContent = title; k.textContent = kicker; ul.textContent = ''; kd.textContent = '';
      items.forEach((x) => { if (typeof x === 'string') { const li = document.createElement('li'); li.textContent = x; ul.append(li); } else ul.append(x); });
      kadry.forEach((src) => { const img = document.createElement('img'); img.src = src; img.alt = ''; img.decoding = 'async'; img.addEventListener('load', () => { if (!el.hidden) vlezt(); }); kd.append(img); });
      if (cvet) el.style.setProperty('--ws-c', cvet); else el.style.removeProperty('--ws-c');
      el.hidden = false; document.documentElement.classList.add('is-podr'); vlezt();
      el.querySelector('.ws-podr-x').focus({ preventScroll: true });
    };
    addEventListener('resize', () => { if (!el.hidden) vlezt(); });
    return { el, open, close, get otkryto() { return !el.hidden; } };
  };
})();
