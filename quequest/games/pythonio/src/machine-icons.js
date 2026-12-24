/* A picture of its own on every machine: on a floor of twenty the eye looks for a key or an envelope, not for a word.
 * v is the view: its rect, line, circle and text already know the colours of the host. */
(function (g) {
    'use strict';
    const INK = '#26323a', PAPER = '#eadfc2', EDGE = '#fff4d8';
    const arc = (r, from, to) => Array.from({ length: 25 }, (_, i) => { const a = (from + (to - from) * i / 24) * Math.PI / 180; return [r * Math.cos(a), r * Math.sin(a)]; });
    function computer(v, color, screen) {
        v.rect(-23, -25, 46, 31, '#d4cfb3', 4, '#e6dfc7'); v.rect(-18, -21, 36, 22, color, 2); screen();
        v.rect(-4, 6, 8, 8, '#8f947b', 2); v.rect(-18, 12, 36, 5, '#b9b79d', 2); v.rect(29, -22, 21, 40, '#3a5848', 4, '#67816b');
        for (let j = 0; j < 3; j++) v.rect(33, -15 + j * 10, 13, 3, '#94ae8c');
    }
    function papers(v, sign) { for (let i = 0; i < 3; i++) v.rect(-25 + i * 5, -20 + i * 7, 44, 29, i % 2 ? '#b4935e' : '#ccb078', 3, '#f0d397'); v.text(sign, 0, 3, 26, '#44533b', 850, 'center'); }
    const DRAW = {
        in: v => papers(v, '↓'), out: v => papers(v, '✓'),
        photo: (v, active) => { computer(v, '#426a62', () => { v.line([[-13, -4], [-4, -14], [5, -5], [11, -10], [16, -4]], '#9ccdc1', 2); v.circle(10, -16, 3, '#e7d17e'); }); v.circle(44, 13, 2, active ? '#d9dd83' : '#638a69'); },
        writer: (v, active) => { computer(v, '#675978', () => { for (let i = 0; i < 3; i++) v.line([[-12, -16 + i * 6], [12 - i * 4, -16 + i * 6]], '#d1badd', 2); }); v.circle(44, 13, 2, active ? '#d9dd83' : '#638a69'); },
        router: v => {
            v.rect(-28, -21, 58, 41, '#766a40', 5, '#b7a264'); for (let i = 0; i < 3; i++) v.rect(-19, -13 + i * 10, 39, 5, ['#e8cb7c', '#92c9b4', '#d2aed8'][i], 2);
            v.line([[-39, 0], [-29, 0]], '#d9c588', 3); for (const y of [-12, 12]) v.line([[29, 0], [38, y], [49, y]], '#d9c588', 3);
        },
        // files that stand one after another and wait
        buffer: v => { for (const [x, h, c] of [[-33, 18, '#56648c'], [-17, 24, '#6f7fae'], [2, 30, '#93a4d6']]) v.rect(x, 16 - h, h * .62, h, c, 3, '#c9d3ea'); v.line([[-35, 21], [34, 21]], '#c9d3ea', 3); v.line([[25, -6], [33, 1], [25, 8]], '#c9d3ea', 4); },
        cache: (v, active) => { for (let i = 2; i >= 0; i--) { v.rect(-27, -20 + i * 13, 56, 15, '#aa7a58', 4, '#b9b496'); v.circle(20, -12 + i * 13, 2, i === 0 && active ? '#f2db7d' : '#d8debd'); } v.text('↻', 0, -7, 24, '#f4dec1', 800, 'center'); },
        check: v => { v.rect(-24, -22, 50, 42, '#758458', 5, '#b4c17b'); v.line([[-12, 0], [-3, 9], [16, -11]], '#e3edc6', 5); },
        // a letter with an empty place where the name goes
        template: v => { v.rect(-26, -25, 52, 48, PAPER, 4, EDGE); v.line([[-18, -16], [10, -16]], '#a89b7c', 3); v.rect(-19, -9, 38, 16, '#d9487e', 4); v.text('ИМЯ', 0, -.5, 9, '#ffffff', 850, 'center'); v.line([[-18, 14], [18, 14]], '#a89b7c', 3); },
        table: v => { v.rect(-28, -23, 56, 45, '#dfe7ea', 3, '#ffffff'); v.rect(-28, -23, 56, 12, '#3f9d86', 3); for (const y of [0, 11]) v.line([[-28, y], [28, y]], '#8ca4a6', 1.5); for (const x of [-9, 10]) v.line([[x, -23], [x, 22]], '#8ca4a6', 1.5); },
        summary: v => { [[-27, 14], [-12, 25], [3, 18], [18, 40]].forEach(([x, h], i) => v.rect(x, 20 - h, 11, h, i === 3 ? '#f2c14e' : '#6fc0a2', 2)); v.line([[-31, 21], [33, 21]], EDGE, 3); },
        schedule: v => { v.circle(0, -2, 25, EDGE); v.circle(0, -2, 21, INK); for (const [x, y] of [[0, -19], [17, -2], [0, 15], [-17, -2]]) v.circle(x, y, 2, '#f0bd68'); v.line([[0, -15], [0, -2], [-11, -2]], '#f0bd68', 4); },
        csv: v => { v.rect(-25, -25, 40, 48, PAPER, 3, EDGE); for (let i = 0; i < 4; i++) for (const x of [-19, -8, 3]) v.line([[x, -16 + i * 10], [x + 7, -16 + i * 10]], '#a89b7c', 3); v.circle(18, 10, 14, '#2f86a8'); v.line([[18, 2], [18, 17]], '#ffffff', 4); v.line([[11, 11], [18, 18], [25, 11]], '#ffffff', 4); },
        api: v => { for (const [x, y, r] of [[-15, -6, 11], [0, -13, 14], [16, -6, 11]]) v.circle(x, y, r, '#dfe7f2'); v.rect(-26, -8, 53, 13, '#dfe7f2', 6); v.line([[0, 25], [0, -8]], '#d2583a', 5); v.line([[-9, 0], [0, -10], [9, 0]], '#d2583a', 5); },
        retry: v => { v.line(arc(19, -50, 230), '#f0a04b', 7); v.line([[-24, -19], [-11, -16], [-14, -3]].map(([x, y]) => [x + 1, y]), '#f0a04b', 6); v.text('3', 0, 0, 17, EDGE, 850, 'center'); },
        idempotency: v => { v.circle(-15, -3, 15, '#e8c84f'); v.circle(-15, -3, 7, INK); v.rect(-2, -7, 36, 8, '#e8c84f', 2); v.rect(17, 0, 6, 11, '#e8c84f', 1); v.rect(27, 0, 6, 8, '#e8c84f', 1); },
        monitor: v => { v.rect(-31, -24, 62, 46, '#0d1a22', 5, '#7ec6b7'); v.line([[-26, 2], [-12, 2], [-6, -14], [3, 14], [9, 2], [26, 2]], '#8fe3c8', 3); },
        folder: v => { v.rect(-28, -20, 24, 14, '#4f6ea8', 3); v.rect(-28, -13, 57, 35, '#4f6ea8', 3); v.rect(-12, -27, 34, 30, PAPER, 2, EDGE); v.line([[-5, -19], [15, -19]], '#a89b7c', 2); v.line([[-5, -13], [15, -13]], '#a89b7c', 2); v.rect(-28, -4, 57, 26, '#8fb0ec', 3); },
        json: v => { v.rect(-31, -24, 62, 46, '#33264a', 6, '#c7a0ef'); v.text('{ }', 0, -2, 28, '#d9bcf7', 800, 'center'); },
        mail: v => { v.rect(-30, -21, 60, 41, '#f6e2d8', 4, '#ffffff'); v.line([[-28, 18], [-7, 0]], '#d9a596', 2); v.line([[28, 18], [7, 0]], '#d9a596', 2); v.line([[-29, -19], [0, 6], [29, -19]], '#c4503d', 4); }
    };
    /** The turning wheel in the corner: the machine is at work. */
    function wheel(v, time) { const c = v.ctx; c.save(); c.translate(42, 28); c.rotate(time * 2); for (let i = 0; i < 4; i++) { c.rotate(Math.PI / 2); v.rect(-2, -10, 4, 20, '#bec495', 1); } v.circle(0, 0, 6, '#324c3a'); c.restore(); }
    const made = {};
    /** The very same picture for the list of machines: there the player meets it first, by it he finds the machine on the floor. */
    function picture(type) {
        if (made[type]) return made[type];
        const c = g.document.createElement('canvas'), v = Object.create(g.WorkshopView.prototype); c.width = 184; c.height = 116; v.ctx = c.getContext('2d'); v.ctx.setTransform(2, 0, 0, 2, 84, 58); DRAW[type](v, false);
        return made[type] = c.toDataURL();
    }
    g.WorkshopIcons = { types: Object.keys(DRAW), picture, draw(v, type, x, y, active, time) { const c = v.ctx; c.save(); c.translate(x, y); DRAW[type](v, active); if (active) wheel(v, time); c.restore(); } };
})(globalThis);
