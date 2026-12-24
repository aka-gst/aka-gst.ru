/* What the floor says by itself: which machine stands and why, where the next step goes, and × on the lines of the
 * chosen machine. The letters keep their size on the screen, so they can be read when the whole map is small. */
(function (g) {
    'use strict';
    const D = g.WorkshopData, R = g.WorkshopFileRules, RED = '#ff9b8a', GOLD = '#ffd36b', DARK = '#101820f2';
    const still = () => g.document?.body.classList.contains('calm') || g.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const beat = () => still() ? 1 : .6 + .4 * Math.sin(performance.now() / 220);
    function wrap(c, text, max) {
        const lines = ['']; for (const word of text.split(' ')) { const line = (lines[lines.length - 1] + ' ' + word).trim(); if (c.measureText(line).width > max && lines[lines.length - 1]) lines.push(word); else lines[lines.length - 1] = line; }
        return lines;
    }
    /** A plate of words over (or, without room, under) a machine; never past the edge of the map. */
    function plate(v, text, x, top, bottom, color, size = 13) {
        const c = v.ctx, k = 1 / v.scale(), o = v.origin(), font = (/^[А-ЯЁ ]+$/.test(text) ? 800 : 600) + ' ' + size * k + 'px system-ui,sans-serif';
        c.font = font; const lines = wrap(c, text, Math.min(270, v.w - 24) * k), w = Math.max(...lines.map(l => c.measureText(l).width)) + 14 * k, h = (lines.length * (size + 4) + 8) * k;
        const left = Math.max(4 * k - o.x * k, Math.min((v.w - 4) * k - o.x * k - w, x - w / 2)), up = (top - h - 6 * k + o.y * k) > 0, y = up ? top - h - 6 * k : bottom + 6 * k;
        c.beginPath(); c.roundRect(left, y, w, h, 5 * k); c.fillStyle = DARK; c.fill(); c.strokeStyle = color; c.lineWidth = 1.5 * k; c.stroke();
        c.fillStyle = color; c.textAlign = 'left'; c.textBaseline = 'middle'; lines.forEach((l, i) => c.fillText(l, left + 7 * k, y + (4 + (i + .5) * (size + 4)) * k));
    }
    function frame(v, x, y, w, h, color, alpha = 1) { const c = v.ctx; c.save(); c.globalAlpha = alpha; c.beginPath(); c.roundRect(x, y, w, h, 12); c.strokeStyle = color; c.lineWidth = Math.max(5, 3 / v.scale()); c.stroke(); c.restore(); }
    function curve(v, p, color, dash, offset = 0) { const c = v.ctx; c.save(); c.setLineDash(dash); c.lineDashOffset = offset; c.beginPath(); c.moveTo(p[0].x, p[0].y); c.bezierCurveTo(p[1].x, p[1].y, p[2].x, p[2].y, p[3].x, p[3].y); c.strokeStyle = color; c.lineWidth = Math.max(5, 3 / v.scale()); c.stroke(); c.restore(); }
    const ring = (v, n, color) => frame(v, n.x - 83, n.y - 67, 166, 132, color, beat());
    /** Red round the machine that waits for the player; the words go to the one he looks at, or to the first.
     * A line that is still being laid is not broken: a machine without its next line stays quiet while the gold step leads there. */
    function standing(v, s, hint) {
        const laying = hint && ['manual', 'build', 'rule', 'link'].includes((hint.of || hint.kind).split(':')[0]);
        const all = s.nodes.filter(n => R.trouble(s, n) && !(laying && !s.links.some(l => l.from === n.id))); if (!all.length) return;
        const told = all.find(n => n.id === v.selected) || all.find(n => n.id === hint?.node) || all[0];
        for (const n of all) { frame(v, n.x - 80, n.y - 64, 160, 126, RED); if (n !== told) plate(v, 'СТОИТ', n.x, n.y - 64, n.y + 62, RED, 12); }
        plate(v, 'Стоит. ' + R.trouble(s, told), told.x, told.y - 64, told.y + 90, RED);
    }
    /** On a small screen the name on a machine is four points high: there it is written over its foot once more, to be read. Not lower: the next row begins at once. */
    function names(v, s) {
        const c = v.ctx, k = 1 / v.scale(); if (k < 2) return;
        c.font = '700 ' + 10.5 * k + 'px system-ui,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
        for (const n of s.nodes) { const name = D.machines[n.type].short, w = Math.max(152, c.measureText(name).width + 4 * k), y = n.y + 58 - 7 * k; c.beginPath(); c.roundRect(n.x - w / 2, y - 7 * k, w, 14 * k, 4 * k); c.fillStyle = DARK; c.fill(); c.fillStyle = '#e8f2fa'; c.fillText(name, n.x, y); }
    }
    /** The place of a sign on each of these lines: nearest to the middle, but on the screen, off the machines and off the other signs; where lines run together, one under another. */
    function signs(v, s, lines) {
        const z = v.scale(), o = v.origin(), room = 26 / z, set = [], node = id => s.nodes.find(n => n.id === id), shown = (at, size) => at > 12 && at < size - 12;
        const covered = q => !shown(q.x * z + o.x, v.w) || !shown(q.y * z + o.y, v.h) || s.nodes.some(n => Math.abs(n.x - q.x) < 86 && Math.abs(n.y - q.y) < 72);
        const clear = q => set.every(o => Math.hypot(o.q.x - q.x, o.q.y - q.y) >= room);
        for (const l of lines) {
            const p = v.curve(node(l.from), node(l.to)), at = [...Array(17).keys()].map(i => (i + 2) / 20).sort((a, b) => Math.abs(a - .5) - Math.abs(b - .5)).map(t => v.bez(p, t)), open = at.filter(q => !covered(q));
            const aside = open.flatMap(q => [room, -room, 2 * room, -2 * room].map(d => ({ x: q.x, y: q.y + d, root: q }))).filter(q => !covered(q));
            set.push({ l, p, q: open.find(clear) || aside.find(clear) || open[0] || at[0] });
        }
        return set;
    }
    /** A round button on a line: × takes the line away, + lets a machine in. Its size is the same on any screen; a finger reaches it from 22 points. */
    function button(v, { l, q }, kind, big, fill, edge, ink, alpha = 1) {
        const c = v.ctx, k = 1 / v.scale(), r = (big ? 15 : 11) * k, a = r * .55, reach = Math.max(r, 22 * k);
        if (q.root) v.line([[q.root.x, q.root.y], [q.x, q.y]], edge, 2 * k);
        c.save(); c.globalAlpha = alpha; c.translate(q.x, q.y); c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.fillStyle = fill; c.fill(); c.strokeStyle = edge; c.lineWidth = 2 * k; c.stroke();
        if (kind === 'unlink') c.rotate(Math.PI / 4);
        c.beginPath(); c.moveTo(-a, 0); c.lineTo(a, 0); c.moveTo(0, -a); c.lineTo(0, a); c.strokeStyle = ink; c.lineWidth = 2.5 * k; c.stroke(); c.restore();
        v.hits.push({ kind, from: l.from, to: l.to, r, x: q.x - reach, y: q.y - reach, w: reach * 2, h: reach * 2 });
    }
    /** × in the middle of every line of the chosen machine, and, whatever tool is taken, on the one that is in the way. */
    function crosses(v, s, hint) {
        const extra = l => hint?.kind === 'unlink' && l.from === hint.from && l.to === hint.to, r = 15 / v.scale();
        for (const at of signs(v, s, s.links.filter(l => extra(l) || v.tool === 'select' && [l.from, l.to].includes(v.selected)))) {
            const lit = extra(at.l); if (lit) curve(v, at.p, '#ff7a66', [18, 8]);
            button(v, at, 'unlink', lit, lit ? '#c8402f' : DARK, RED, '#fff', lit ? beat() * .4 + .6 : 1);
            if (lit) plate(v, 'УБЕРИ ЛИНИЮ', at.q.x, at.q.y - r, at.q.y + r, RED);
        }
    }
    /** A machine in hand: + on every line where it can stand. The line that will take it here and now shines. */
    function pluses(v, s, hint) {
        const type = v.tool.startsWith('build:') && v.tool.slice(6), told = hint?.kind === v.tool && hint; if (!type || told && !told.into) return;
        const same = into => l => l.from === into?.from && l.to === into?.to, set = signs(v, s, (told ? s.links.filter(same(told.into)) : v.lines).filter(l => g.WorkshopFloor.takes(s, l, type)));
        for (const at of set) button(v, at, 'into', false, DARK, GOLD, '#fff');
        const into = told ? told.into : v.mouse && v.landing(s, type).into, lit = set.find(at => same(into)(at.l)); // asked when all the pluses stand: the one under the pointer answers for its own line
        if (lit) { curve(v, lit.p, GOLD, []); button(v, lit, 'into', true, GOLD, GOLD, '#101820'); }
    }
    /** The next step on the floor itself: a place for a machine, a line to draw, a row of the board, a machine to open. */
    function next(v, s, hint) {
        const node = id => s.nodes.find(n => n.id === id), c = v.ctx;
        if (hint.spot && ['select', hint.kind].includes(v.tool)) {
            const [x, y] = hint.spot; frame(v, x - 76, y - 60, 152, 118, GOLD, beat());
            c.save(); c.globalAlpha = .55; v.machineIcon(hint.machine, x - 8, y - 6, false, s.time); c.restore();
            plate(v, 'СЮДА: ' + D.machines[hint.machine].name + ' · ' + D.machines[hint.machine].price + ' ¤', x, y - 60, y + 58, GOLD);
            v.hits.push({ kind: 'hint', x: x - 76, y: y - 60, w: 152, h: 118 });
        }
        else if (hint.kind === 'link' && node(hint.from) && node(hint.to)) {
            const a = node(hint.from), b = node(hint.to), p = v.curve(a, b), run = still() ? 0 : -performance.now() / 40 % 26;
            if (node(hint.instead)) curve(v, v.curve(a, node(hint.instead)), '#ff7a66', [18, 8]); // the old line goes away with this press
            curve(v, p, GOLD, [14, 12], run);
            ring(v, a, GOLD); ring(v, b, GOLD);
            plate(v, v.linkFrom === a.id ? 'ВЗЯТО' : 'ОТСЮДА', a.x, a.y - 67, a.y + 66, GOLD, 12); plate(v, 'СЮДА', b.x, b.y - 67, b.y + 66, GOLD, 12);
        }
        else if (hint.kind === 'rule') frame(v, 284, 91 + hint.row * 38, 566, 40, GOLD, beat());
        else if (hint.kind === 'code') frame(v, 198, 36, 950, 231, GOLD, beat());
        else if (node(hint.node)) ring(v, node(hint.node), hint.kind === 'inspect' ? RED : GOLD);
    }
    g.WorkshopMarks = { draw(v, s) { const c = v.ctx; c.save(); names(v, s); pluses(v, s, v.hint); if (v.hint) next(v, s, v.hint); standing(v, s, v.hint); crosses(v, s, v.hint); c.restore(); } };
})(globalThis);
