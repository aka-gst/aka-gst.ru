/* The workshop floor: machines, lines, free places. Shared by the engine, the save parser and the diagnosis. */
(function (g, f) { if (typeof module === 'object' && module.exports)
    module.exports = f(require('./data.js'), require('./python-mini.js'));
else
    g.WorkshopFloor = f(g.WorkshopData, g.WorkshopPython); })(globalThis, function (D, P) {
    'use strict';
    const node = (id, type, x, y) => ({ id, type, x, y, level: 1, spent: D.machines[type].price, queue: [], active: null, status: 'Ожидает файл', sign: null, done: 0, raw: 0, busy: 0, pulse: [] });
    const progress = () => ({ manual: 0, auto: 0, image: 0, text: 0, checked: 0, hits: 0, personalized: 0, tabulated: 0, summarized: 0, scheduled: 0, exported: 0, sent: 0, foldered: 0, jsoned: 0, emailed: 0, resilient: 0, idempotent: 0, monitored: 0, tempo: 0 });
    const get = (s, id) => s.nodes.find(n => n.id === id), contract = s => D.contracts[Math.min(s.chapter, D.contracts.length - 1)];
    const inFlight = s => s.nodes.reduce((v, n) => v + n.queue.length + !!n.active, 0) + s.transit.length + s.quarantine.length + (s.feed?.waiting.length || 0);
    // Files on the floor, on the lines and on the returns table together. At the limit the input stops.
    const full = s => inFlight(s) >= 256;
    const incoming = (s, id) => s.transit.filter(t => t.to === id).length;
    const space = (s, n) => n.queue.length + !!n.active + incoming(s, n.id) < D.machines[n.type].capacity;
    const edges = (s, id) => s.links.filter(l => l.from === id).map(l => get(s, l.to)).filter(Boolean);
    function path(s, a, b, seen = new Set()) { if (a === b)
        return true; if (seen.has(a))
        return false; seen.add(a); return edges(s, a).some(n => path(s, n.id, b, seen)); }
    function reaches(s, id, type, seen = new Set()) { const n = get(s, id); if (!n || seen.has(id))
        return false; if (n.type === type)
        return true; seen.add(id); return edges(s, id).some(v => reaches(s, v.id, type, seen)); }
    const matches = (p, c) => c === 'all' || c === 'ready' && p.prepared || c === p.type;
    // Where the fork sends this file: the player's function, or the first fitting row of the board.
    const sentTo = (s, p) => (s.program ? s.program.table[P.key({ type: p.type, ready: p.prepared, checked: p.checked })] : s.rules.find(r => r.condition && r.action && matches(p, r.condition))?.action) || null;
    // Room for a machine: on the floor below the board, and clear of the others.
    const onFloor = (x, y) => Number.isFinite(x) && Number.isFinite(y) && x >= 70 && x <= 1310 && y >= 325 && y <= 730;
    const roomFor = (s, x, y, but) => onFloor(x, y) && s.nodes.every(n => n.id === but || Math.abs(n.x - x) >= 132 || Math.abs(n.y - y) >= 112);
    // A line between two machines, as it is drawn: the engine, the hint and the pointer measure the same curve.
    const curve = (a, b) => [{ x: a.x + 72, y: a.y + 6 }, { x: a.x + 130, y: a.y + 6 }, { x: b.x - 130, y: b.y + 6 }, { x: b.x - 72, y: b.y + 6 }];
    const bez = (p, t) => { const u = 1 - t, at = k => u * u * u * p[0][k] + 3 * u * u * t * p[1][k] + 3 * u * t * t * p[2][k] + t * t * t * p[3][k]; return { x: at('x'), y: at('y') }; };
    const along = (s, l) => { const p = curve(get(s, l.from), get(s, l.to)); return Array.from({ length: 21 }, (_, i) => bez(p, i / 20)); };
    /** The free place nearest to a point of the map, not farther than one machine away; null when there is none. It steps a little aside from a line: what stands on a line looks wired to it. */
    function near(s, x, y, but) {
        const tens = v => Math.round(v / 10) * 10, x0 = tens(x), y0 = tens(Math.max(330, y)), dots = s.links.filter(l => l.from !== but && l.to !== but).flatMap(l => along(s, l)), free = [];
        for (let dy = -130; dy <= 130; dy += 10) for (let dx = -190; dx <= 190; dx += 10) if (roomFor(s, x0 + dx, y0 + dy, but)) free.push([x0 + dx, y0 + dy, Math.hypot(dx, dy)]);
        free.sort((a, b) => a[2] - b[2]); const clear = free.find(p => dots.every(q => Math.abs(q.x - p[0]) >= 80 || Math.abs(q.y - p[1]) >= 64)), best = clear && clear[2] < free[0][2] + 90 ? clear : free[0];
        return best ? best.slice(0, 2) : null;
    }
    const steps = (from, to, step) => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step), every = (xs, ys) => xs.flatMap(x => ys.map(y => [x, y]));
    // Four rows and five columns between the first machine and the last one, and two places under each of them: 24 machines stand without touching.
    const TIDY = [...every(steps(305, 1045, 185), steps(346, 718, 124)), ...every([120, 1230], [534, 658])], under = (n, line) => line.some(p => Math.abs(n.x - p.x) < 80 && Math.abs(n.y - p.y) < 64);
    /** A place for a machine between a and b (or right after a): a tidy one while they last, then any gap.
     * The best one is near and hides the fewest lines: neither its body nor its own two lines cross the others. */
    function place(s, a, b, into) {
        const x0 = b ? (a.x + b.x) / 2 : a.x + 185, y0 = b ? (a.y + b.y) / 2 : a.y, lines = s.links.filter(l => !into || l.from !== into.from || l.to !== into.to).map(l => along(s, l));
        const cost = ([x, y]) => {
            const at = { x, y }, own = [[a, at], ...(b ? [[at, b]] : [])].map(([p, q]) => Array.from({ length: 21 }, (_, i) => bez(curve(p, q), i / 20)));
            return Math.hypot(x - x0, y - y0) + 160 * (lines.filter(l => under(at, l)).length + own.reduce((sum, l) => sum + s.nodes.filter(n => n !== a && n !== b && under(n, l)).length, 0));
        };
        for (const [spots, w, h] of [[TIDY, 152, 118], [every(steps(80, 1300, 20), steps(330, 730, 20)), 152, 118], [every(steps(80, 1300, 10), steps(330, 730, 10)), 132, 112]]) {
            const free = spots.filter(([x, y]) => s.nodes.every(n => Math.abs(n.x - x) >= w || Math.abs(n.y - y) >= h));
            if (free.length) return free.map(p => [p, cost(p)]).sort((p, q) => p[1] - q[1])[0][0];
        }
        return null;
    }
    /** Can a machine of this type stand in this line? The second one of a kind works beside the first, not after it. */
    const takes = (s, l, type) => get(s, l.from).type !== type && get(s, l.to).type !== type;
    /** Where a machine taken for this point will stand: in the nearest of these lines within reach, or else on the free floor. */
    function landing(s, type, x, y, lines = s.links, reach = 58) {
        let into = null, least = reach;
        for (const l of lines) if (takes(s, l, type)) for (const p of along(s, l)) { const d = Math.hypot(p.x - x, p.y - y); if (d < least) { least = d; into = l; } }
        return { into, spot: into ? place(s, get(s, into.from), get(s, into.to), into) : near(s, x, y) };
    }
    return { curve, bez, place, takes, landing, onFloor, roomFor, near, sentTo, node, progress, get, contract, inFlight, full, incoming, space, edges, path, reaches };
});
