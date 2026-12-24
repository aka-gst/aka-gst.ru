/* Save parser: every field is checked before a workshop is opened. Older versions are extended, never rebuilt from guesses. */
(function (g, f) { if (typeof module === 'object' && module.exports)
    module.exports = f(require('./data.js'), require('./python-mini.js'), require('./memories.js'), require('./floor.js'));
else
    g.WorkshopSave = f(g.WorkshopData, g.WorkshopPython, g.WorkshopMemories, g.WorkshopFloor); })(globalThis, function (D, P, M, floor) {
    'use strict';
    const { progress, get, path } = floor;
    /** Every order from the first one this player took to the last: a visitor may come in at the fifth. */
    const allDone = claimed => claimed.length > 0 && D.contracts.every((_, i) => i < Math.min(...claimed) || claimed.includes(i));
    function parseSave(text) {
        if (typeof text !== 'string' || text.length > 2000000)
            throw Error('Слишком большой файл.');
        const s = JSON.parse(text), bad = message => { throw Error(message); }, num = (v, lo, hi) => Number.isFinite(v) && v >= lo && v <= hi;
        const int = (v, lo, hi) => Number.isInteger(v) && num(v, lo, hi), str = (v, max) => typeof v === 'string' && v.length <= max;
        const unique = (a, max, predicate) => Array.isArray(a) && a.length <= max && new Set(a).size === a.length && a.every(predicate);
        if (!s || ![6, 7, 10].includes(s.version))
            bad('Нужно сохранение 0.6, 0.7 или 1.0. Более ранние версии имеют другую модель.');
        const legacy = s.version < 10;
        // 1.2 adds two contracts. Old 1.0/1.1 saves had six progress slots,
        // so extend every valid historical save instead of treating it as corrupt.
        if (!Array.isArray(s.progress) || s.progress.length < 5 || s.progress.length > D.contracts.length) bad('Повреждён прогресс.');
        while (s.progress.length < D.contracts.length) s.progress.push(progress());
        if (legacy) {
            s.ending = null; s.program = null; s.codeDraft = ''; s.discoveries = [];
        }
        if (!num(s.coins, 0, 1e12) || !num(s.time, 0, 1e10) || !int(s.chapter, 0, D.contracts.length - 1) || !int(s.nextJob, 1, 1e12) || !int(s.nextNode, 1, 1e6) || ![1, 2, 3].includes(s.speed) || !['campaign', 'sandbox', 'puzzle'].includes(s.mode))
            bad('Повреждены параметры.');
        if (!int(s.day, 1, 1e9) || !int(s.seed, 0, 4294967295) || typeof s.started !== 'boolean' || typeof s.paused !== 'boolean' || !['day', 'night'].includes(s.phase) || !num(s.spawnClock, 0, 2) || !num(s.dayStart, 0, s.time) || !num(s.demand, .01, 10) || !num(s.rep, 0, 1e12))
            bad('Повреждён день или режим игры.');
        if (!Array.isArray(s.nodes) || s.nodes.length < 2 || s.nodes.length > 32 || !Array.isArray(s.links) || s.links.length > 80 || !Array.isArray(s.transit) || s.transit.length > 256 || !Array.isArray(s.quarantine) || s.quarantine.length > 256 || !Array.isArray(s.rules) || s.rules.length !== 4 || !Array.isArray(s.progress) || s.progress.length !== D.contracts.length)
            bad('Повреждена структура.');
        const ids = new Set(), jobs = new Set();
        function checkJob(p) {
            if (!p || !int(p.id, 1, s.nextJob - 1) || jobs.has(p.id) || !['image', 'text'].includes(p.type) || !int(p.contract, 0, D.contracts.length - 1) || !num(p.born, 0, s.time + .1) || !str(p.key, 80) || !/^(image|text)-\d+$/.test(p.key) || !Array.isArray(p.trace) || !p.trace.every(t => str(t, 300)))
                bad('Повреждён файл заказа.');
            // A file that went round for half an hour has a long trace, not a broken one.
            if (p.trace.length > 100) p.trace = [p.trace[0], ...p.trace.slice(-99)];
            if (p.returned === undefined) p.returned = false;
            if (p.why !== undefined && !str(p.why, 400)) delete p.why;
            if (p.personalized === undefined) p.personalized = false;
            if (p.tabulated === undefined) p.tabulated = false;
            if (p.summarized === undefined) p.summarized = false;
            if (p.scheduled === undefined) p.scheduled = false;
            if (p.exported === undefined) p.exported = false;
            if (p.sent === undefined) p.sent = false;
            if (p.foldered === undefined) p.foldered = false;
            if (p.jsoned === undefined) p.jsoned = false;
            if (p.emailed === undefined) p.emailed = false;
            if (p.resilient === undefined) p.resilient = false;
            if (p.idempotent === undefined) p.idempotent = false;
            if (p.monitored === undefined) p.monitored = false;
            if (p.apiFailed === undefined) p.apiFailed = false;
            for (const k of ['prepared', 'checked', 'personalized', 'tabulated', 'summarized', 'scheduled', 'exported', 'sent', 'foldered', 'jsoned', 'emailed', 'resilient', 'idempotent', 'monitored', 'apiFailed', 'cached', 'defect', 'returned'])
                if (typeof p[k] !== 'boolean')
                    bad('Повреждено состояние файла.');
            if (p.target !== null && !Object.hasOwn(D.machines, p.target))
                bad('Неизвестный маршрут файла.');
            jobs.add(p.id);
        }
        for (const n of s.nodes) {
            if (!n || !str(n.id, 40) || !(/^(in|out|n[1-9]\d*)$/.test(n.id)) || ids.has(n.id) || !Object.hasOwn(D.machines, n.type) || !int(n.level, 1, 4) || !num(n.x, 0, 1380) || !num(n.y, 240, 810) || !Array.isArray(n.queue) || n.queue.length > 40 || !num(n.spent, 0, 1e12) || !num(n.done, 0, 1e12) || !num(n.busy, 0, 1e10) || !str(n.status, 500))
                bad('Повреждена машина.');
            if (n.id.startsWith('n') && Number(n.id.slice(1)) >= s.nextNode)
                bad('Повторится номер следующей машины.');
            ids.add(n.id);
            n.queue.forEach(checkJob);
            if (n.active) {
                checkJob(n.active.job);
                if (!num(n.active.left, 0, 60) || !num(n.active.duration, .01, 60) || typeof n.active.finished !== 'boolean')
                    bad('Повреждена обработка.');
            }
            if (n.pulse === undefined)
                n.pulse = [];
            // The sign on a machine is only words for the player: a strange one is dropped, the workshop opens.
            if (n.sign && !(str(n.sign.why, 400) && num(n.sign.since, 0, s.time + .1) && num(n.sign.t, 0, s.time + .1))) n.sign = null;
            if (n.raw !== undefined && !num(n.raw, 0, 1e12)) bad('Повреждена машина.');
            if (!Array.isArray(n.pulse) || n.pulse.length > 13 || n.pulse.some(b => !b || !int(b.second, 0, Math.floor(s.time)) || !['work', 'blocked', 'idle'].every(k => num(b[k], 0, 1.1))))
                bad('Повреждены измерения нагрузки.');
        }
        if (get(s, 'in')?.type !== 'in' || get(s, 'out')?.type !== 'out' || s.nodes.filter(n => n.type === 'in' || n.type === 'out').length !== 2)
            bad('Нужны ровно один «Приём файлов» и одно «Готово».');
        const linkIds = new Set();
        for (const l of s.links) {
            const key = l?.from + '>' + l?.to;
            if (!l || linkIds.has(key))
                bad('Повторная линия.');
            linkIds.add(key);
            if (!ids.has(l.from) || !ids.has(l.to) || l.from === l.to || l.from === 'out' || l.to === 'in' || path(s, l.to, l.from))
                bad('Неверные или замкнутые линии.');
        }
        for (const t of s.transit) {
            checkJob(t.job);
            if (!ids.has(t.from) || !ids.has(t.to) || !num(t.left, 0, 3) || !num(t.duration, .01, 3))
                bad('Повреждена передача.');
        }
        s.quarantine.forEach(checkJob);
        if (s.feed === undefined)
            s.feed = null;
        if (s.feed !== null) {
            if (!s.feed || !int(s.feed.offered, 0, 1e12) || !Array.isArray(s.feed.waiting) || s.feed.waiting.length > 256)
                bad('Повреждён поток испытания.');
            s.feed.waiting.forEach(checkJob);
        }
        if (jobs.size > 256)
            bad('Слишком много заказов.');
        for (const r of s.rules)
            if (!r || (r.condition !== null && !Object.hasOwn(D.conditions, r.condition)) || (r.action !== null && !Object.hasOwn(D.actions, r.action)))
                bad('Неверное правило.');
        if (!unique(s.unlocked, 24, t => Object.hasOwn(D.machines, t)) || !unique(s.claimed, D.contracts.length, i => int(i, 0, D.contracts.length - 1)) || !unique(s.decor, 3, id => D.decor.some(d => d.id === id)))
            bad('Повреждены открытия или награды.');
        // A legitimate 1.1 save may contain the old six-contract ending.
        // Re-open it at contract seven rather than deleting the workshop or rejecting the save.
        if (s.version === 10 && s.ending && s.claimed.length < D.contracts.length && s.claimed.every((v,i) => v === i)) {
            s.ending = null;
            s.chapter = s.claimed.length;
            s.mode = 'campaign';
            s.spawnClock = 0;
        }
        for (const [key, max] of [['log', 24], ['recent', 2000], ['events', 32]])
            if (!Array.isArray(s[key]) || s[key].length > max)
                bad('Повреждён журнал.');
        if (s.log.some(v => !v || !num(v.t, 0, s.time + .1) || !str(v.text, 1000)) || s.recent.some(v => !v || !num(v.t, 0, s.time + .1) || !num(v.latency, 0, 1e10)))
            bad('Повреждён журнал или время результата.');
        if (s.events.some(v => !v || v.kind !== 'delivery' || !num(v.t, 0, s.time + .1) || !['image', 'text'].includes(v.type) || typeof v.manual !== 'boolean'))
            bad('Повреждены события.');
        const validCounterObject = (obj, keys) => obj && typeof obj === 'object' && keys.every(k => num(obj[k], 0, 1e12));
        for (const p of s.progress) { if (p.personalized === undefined) p.personalized = 0; if (p.tabulated === undefined) p.tabulated = 0; if (p.summarized === undefined) p.summarized = 0; if (p.scheduled === undefined) p.scheduled = 0; if (p.exported === undefined) p.exported = 0; if (p.sent === undefined) p.sent = 0; if (p.foldered === undefined) p.foldered = 0; if (p.jsoned === undefined) p.jsoned = 0; if (p.emailed === undefined) p.emailed = 0; if (p.resilient === undefined) p.resilient = 0; if (p.idempotent === undefined) p.idempotent = 0; if (p.monitored === undefined) p.monitored = 0; if (p.tempo === undefined) p.tempo = 0; }
        for (const p of s.progress)
            if (!validCounterObject(p, Object.keys(progress())))
                bad('Повреждён прогресс.');
        if (!validCounterObject(s.total, ['delivered', 'auto', 'manual', 'rejected', 'hits', 'cost', 'income']) || !validCounterObject(s.dayStats, ['auto', 'manual', 'income', 'cost']))
            bad('Повреждён баланс.');
        if (!validCounterObject(s.metrics, ['rulesChanged', 'builds', 'claims']) || !['firstAuto', 'firstRule'].every(k => s.metrics[k] === null || num(s.metrics[k], 0, s.time + .1)))
            bad('Повреждены открытия.');
        if (!s.memory || typeof s.memory !== 'object' || Array.isArray(s.memory) || Object.keys(s.memory).length > 200 || Object.entries(s.memory).some(([k, v]) => !/^(image|text)-\d+$/.test(k) || !v || typeof v.checked !== 'boolean' || (v.personalized !== undefined && typeof v.personalized !== 'boolean') || (v.tabulated !== undefined && typeof v.tabulated !== 'boolean') || (v.summarized !== undefined && typeof v.summarized !== 'boolean') || (v.scheduled !== undefined && typeof v.scheduled !== 'boolean') || (v.exported !== undefined && typeof v.exported !== 'boolean') || (v.foldered !== undefined && typeof v.foldered !== 'boolean') || (v.jsoned !== undefined && typeof v.jsoned !== 'boolean')))
            bad('Повреждена память.');
        if (s.mode === 'puzzle' && (!s.puzzle || !int(s.puzzle.index, 0, 2) || !str(s.puzzle.name, 200) || !str(s.puzzle.description, 2000)))
            bad('Повреждена головоломка.');
        if (!num(s.peak, 0, 2000))
            bad('Повреждён рекорд.');
        if (!str(s.codeDraft, 12000) || !unique(s.discoveries, 16, id => typeof id === 'string' && /^(python|puzzle-[0-2]|lab-(rush|mixed|archive|repeats)|lesson-[0-2])$/.test(id))) bad('Повреждены открытия или черновик.');
        if (s.program !== null) {
            if (!s.program || !str(s.program.source, 12000)) bad('Повреждена программа.');
            let compiled;
            try { compiled = P.compileRouter(s.program.source); }
            catch (e) { bad('Программа в сохранении не проходит проверку: ' + e.message); }
            // Never trust an externally supplied dispatch table.
            if (!s.program.table || Object.keys(compiled.table).length !== Object.keys(s.program.table).length || Object.keys(compiled.table).some(k => compiled.table[k] !== s.program.table[k])) bad('Таблица маршрутов не соответствует программе.');
            s.program = { source: s.program.source, table: compiled.table };
        }
        if (s.ending !== null && (!s.ending || !num(s.ending.at, 0, s.time) || !num(s.ending.automatic, 0, s.total.auto) || !num(s.ending.manual, 0, s.total.manual) || !num(s.ending.coins, 0, 1e12) || !int(s.ending.machines, 0, 30) || !allDone(s.claimed))) bad('Повреждён финал.');
        M.validate(s);
        s.version = 10;
        return s;
    }
    return { parseSave, allDone };
});
