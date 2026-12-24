/* Three small puzzles on a ready floor: what is wrong there and what counts as solved.
 * Pure: tools/pythonio-ekran.test.mjs solves them the right way and the wrong way. */
(function (g, f) { if (typeof module === 'object' && module.exports)
    module.exports = f(require('./engine.js'));
else
    g.WorkshopPuzzles = f(g.WorkshopEngine); })(globalThis, function (E) {
    'use strict';
    const list = [
        { name: 'Одно лишнее слово', description: 'Машины исправны, но фото застряли. На доске ошиблись одним словом. Измени правило и получи 5 автоматических карточек.', target: 5 },
        { name: 'Проверка — не украшение', description: 'Архиву возвращают непроверенные карточки. Проверка уже стоит, но не на пути. Измени линии и сдай 8 проверенных карточек подряд. Лишнюю линию убирает × в карточке машины.', target: 8 },
        { name: 'Соседний компьютер', description: 'Вторая машина «Фото» стоит без дела. Подключи её к потоку. Обе должны обработать хотя бы 5 новых фото: готовое из первой не считается.', target: 5 }
    ];
    /** A ready workshop with two branches; the demonstration grows out of it too. */
    function preset(ch = 0) {
        const s = E.create(917); s.started = true; s.paused = false; s.coins = 1400; s.chapter = ch;
        s.unlocked = ['router', 'photo', 'writer', 'buffer', 'check', 'cache'];
        const add = (t, x, y) => E.build(s, t, x, y).id, r = add('router', 390, 410), p = add('photo', 675, 325), w = add('writer', 675, 610);
        for (const [a, b] of [['in', r], [r, p], [r, w], [p, 'out'], [w, 'out']]) E.connect(s, a, b);
        E.rule(s, 0, 'image', 'photo'); E.rule(s, 1, 'text', 'writer');
        return { s, r, p, w, add };
    }
    function make(i) {
        const { s, add } = preset(i === 1 ? 3 : 0);
        s.mode = 'puzzle'; s.puzzle = { index: i, ...list[i] };
        if (i === 0) E.rule(s, 0, 'text', 'photo');
        if (i === 1) add('check', 1000, 620);
        if (i === 2) add('photo', 890, 490);
        s.coins = 500;
        return s;
    }
    /** The workshop that shows how far it all grows: Memory, four working machines, one inspection. */
    function grown() {
        const { s, r, p, w, add } = preset(4), p2 = add('photo', 875, 325), q = add('check', 1060, 605), k = add('cache', 200, 660);
        for (const [a, b] of [['in', r], [p, 'out'], [w, 'out']]) E.disconnect(s, a, b);
        for (const [a, b] of [['in', k], [k, r], [k, 'out'], [r, p2], [p, q], [p2, q], [w, q], [q, 'out']]) E.connect(s, a, b);
        Object.assign(s, { mode: 'sandbox', demand: 1.8, rep: 17, claimed: [0, 1, 2, 3, 4], decor: ['garden', 'terrace', 'sign'] });
        for (let i = 0; i < 1400; i++) E.tick(s, .05);
        return s;
    }
    /** Cards that came since the last return: eight good ones by luck between two bad ones do not count. */
    const inARow = s => { const back = s.log.find(l => l.text.startsWith('Возврат №')); return s.recent.filter(r => !back || r.t > back.t).length; };
    function goals(s) {
        if (!s.puzzle) return [];
        const { index, target } = s.puzzle;
        if (index === 1) return [{ label: 'Проверено и сдано подряд, без возвратов', value: Math.min(s.progress[3].checked, inARow(s)), target }];
        if (index === 2) { const all = s.nodes.filter(n => n.type === 'photo'); return [{ label: 'Машины «Фото» распознали по 5 новых фото', value: all.filter(n => (n.raw || 0) >= target).length, target: Math.max(2, all.length) }]; }
        return [{ label: 'Автоматические результаты', value: s.total.auto, target }];
    }
    const ready = s => goals(s).every(g => g.value >= g.target);
    return { list, make, grown, goals, ready };
});
