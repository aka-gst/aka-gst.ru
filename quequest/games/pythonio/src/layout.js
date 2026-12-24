/* The screen of the workshop inside QueQuest: the floor and one page beside it, nothing to scroll (styles: layout.css).
 * wide — the floor stays on the left, the pages change on the right; flat and tall are a phone: one page at a time.
 * The town and the yard are drawn on the same canvas as the floor, so their page always stands beside it. */
(function (g) {
    'use strict';
    const PAGES = [['task', 'ЗАКАЗ'], ['map', 'ПОЛЕ'], ['tools', 'МАШИНЫ'], ['rule', 'ДОСКА'], ['look', 'ОСМОТР']];
    const shapeOf = (w, h) => w >= 900 && h >= 520 ? 'wide' : w > h ? 'flat' : 'tall';
    /** leave: the player turns from the town back to a page of the workshop. */
    function create(doc, leave = () => {}) {
        const root = doc.documentElement, workspace = doc.querySelector('.workspace'), pages = {};
        const box = (cls, parent, ...content) => { const e = doc.createElement('section'); e.className = cls; e.append(...content.map(s => typeof s === 'string' ? doc.querySelector(s) : s)); parent.append(e); return e; };
        const nav = doc.createElement('nav'); nav.className = 'qq-tabs'; nav.setAttribute('aria-label', 'Страницы мастерской'); workspace.prepend(nav);
        for (const [id, label] of [...PAGES, ['town', '']]) {
            pages[id] = box('qq-page', workspace); pages[id].dataset.page = id; if (!label) continue;
            const b = doc.createElement('button'); b.type = 'button'; b.dataset.qqTab = id; b.textContent = label; b.onclick = () => show(id); nav.append(b);
        }
        nav.append(doc.querySelector('#menuButton'));
        const hand = doc.querySelector('#manual'), handNote = hand.nextElementSibling, chooser = doc.createElement('div'); chooser.id = 'nodeChooser';
        box('qq-story', pages.task, box('qq-head', pages.task, '#chapterLabel', '#reward'), '.letter-header', '#letter');
        box('qq-need', pages.task, '#goals');
        box('qq-now', pages.task, '#coach', hand, handNote, '#guideAction', '#claim');
        pages.map.append(doc.querySelector('.center-panel'));
        doc.querySelector('.command-bar').append(doc.querySelector('.zoom'));
        pages.tools.append(doc.querySelector('.tools-title'), doc.querySelector('#buildTools'));
        pages.rule.append(doc.querySelector('#ruleDock'), doc.querySelector('#pythonConcept'));
        pages.look.append(chooser, doc.querySelector('#inspector'), doc.querySelector('#machinePulse'));
        box('qq-whole', pages.look, '.diagnostic', '#advancedTools', '#heatLegend', '#pulseList', '.journal');
        box('qq-places', pages.town, '.topbar nav', '#sceneActions', '#albumButton', '#endDay');
        let page = 'task', shape = '';
        function show(id) {
            if (!pages[id] || (id === 'map' && shape === 'wide')) return; // there the floor is always in sight
            const home = page === 'town' && id !== 'town'; page = id; root.dataset.qqPage = id;
            for (const [k, p] of Object.entries(pages)) p.hidden = k !== id && !(k === 'map' && (shape === 'wide' || id === 'town'));
            for (const b of nav.querySelectorAll('[data-qq-tab]')) b.setAttribute('aria-pressed', String(b.dataset.qqTab === id));
            if (home) leave();
        }
        function reshape() {
            const next = shapeOf(innerWidth, innerHeight); if (next === shape) return;
            shape = next; root.dataset.qqLayout = next;
            const wide = next === 'wide';
            (wide ? doc.querySelector('.center-panel') : doc.querySelector('.qq-whole')).prepend(doc.querySelector('.scorebar'));
            doc.querySelector('.journal').open = wide;
            show(wide && page === 'map' ? 'task' : page);
        }
        addEventListener('resize', reshape); reshape(); g.PythonioPager.create(doc);
        /** Is there room beside the floor to say in a line what each of n machines does? */
        const roomy = n => shape !== 'flat' && n * 74 < innerHeight - (shape === 'wide' ? 100 : 160);
        /** The next step waits on that page: its tab says so — unless the player is there, or at the order, where the one big button leads to it. A riddle is solved without the button: then the tab speaks there too. */
        const call = (id, riddle) => { for (const b of nav.querySelectorAll('[data-qq-tab]')) b.classList.toggle('call', b.dataset.qqTab === id && page !== id && (page !== 'task' || riddle)); };
        return { show, call, roomy, get page() { return page; }, get wide() { return shape === 'wide'; } };
    }
    g.PythonioLayout = { create, shapeOf };
})(globalThis);
