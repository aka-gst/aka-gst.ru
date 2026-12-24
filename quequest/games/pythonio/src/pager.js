/* A window longer than the screen is turned by pages, not scrolled: its title and its buttons stay, the rest goes
 * page by page. Inside QueQuest only (layout.js); the code window has its own places for everything. */
(function (g) {
    'use strict';
    const LISTS = '.memory-list,.discovery-grid,.settings-list,.trial-scenarios,.ending-memories,.neighbor-memory,.menu-parts,.help-chains', STAY = 'h2,.buttons,.primary.full,#advance,.eyebrow,.qq-pager';
    function create(doc) {
        const box = doc.getElementById('modalContent'), bar = doc.createElement('nav'); bar.className = 'qq-pager'; bar.setAttribute('aria-label', 'Страницы окна');
        bar.innerHTML = '<button type="button" class="secondary" data-turn="-1" aria-label="Предыдущая страница">←</button><span></span><button type="button" class="secondary" data-turn="1" aria-label="Следующая страница">→</button>';
        let pages = [], at = 0;
        const parts = list => [...list].flatMap(e => e.matches(STAY) ? [] : e.matches(LISTS) ? parts(e.children) : [e]), off = (e, v) => e.classList.toggle('qq-off', v);
        const long = () => box.scrollHeight > box.clientHeight + 1;
        function show(i) {
            at = Math.max(0, Math.min(pages.length - 1, i)); pages.forEach((page, k) => page.forEach(e => off(e, k !== at)));
            bar.querySelector('span').textContent = (at + 1) + ' / ' + pages.length;
            bar.querySelector('[data-turn="-1"]').disabled = !at; bar.querySelector('[data-turn="1"]').disabled = at === pages.length - 1;
        }
        /** Lays the window out anew: whole when it fits, else as many blocks on a page as there is room for. */
        function lay() {
            const all = parts(box.children); all.forEach(e => off(e, false)); bar.remove(); pages = [];
            if (box.querySelector('.python-editor') || !long()) return;
            box.append(bar); all.forEach(e => off(e, true));
            for (const e of all) { off(e, false); if (!pages.length || long()) { if (pages.length) pages[pages.length - 1].forEach(p => off(p, true)); pages.push([e]); } else pages[pages.length - 1].push(e); }
            show(at);
        }
        for (const b of bar.querySelectorAll('[data-turn]')) b.onclick = () => show(at + +b.dataset.turn);
        const seen = new MutationObserver(list => { if (list.some(m => [...m.addedNodes].some(n => n !== bar))) { at = 0; lay(); } });
        seen.observe(box, { childList: true }); addEventListener('resize', lay);
        return { lay };
    }
    g.PythonioPager = { create };
})(globalThis);
