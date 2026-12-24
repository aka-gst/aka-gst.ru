/* Pure deterministic, bounded simulation. No DOM, wall clock, eval, network or AI API. */
(function (g, f) { if (typeof module === 'object' && module.exports)
    module.exports = f(require('./data.js'), require('./python-mini.js'), require('./memories.js'), require('./floor.js'), require('./file-rules.js'), require('./diagnose.js'), require('./save.js'), require('./factory.js'));
else
    g.WorkshopEngine = f(g.WorkshopData, g.WorkshopPython, g.WorkshopMemories, g.WorkshopFloor, g.WorkshopFileRules, g.WorkshopDiagnose, g.WorkshopSave, g.WorkshopFactory); })(globalThis, function (D, P, M, floor, R, watch, save, withFactory) {
    'use strict';
    const { onFloor, roomFor, near, sentTo, node, progress, get, contract, inFlight, full, incoming, space, edges, path, reaches } = floor, { sample, diagnose } = watch, { parseSave, allDone } = save;
    const fail = message => ({ ok: false, message }), ok = (message = '', extra = {}) => ({ ok: true, message, ...extra });
    function rng(s) { s.seed = (Math.imul(1664525, s.seed) + 1013904223) >>> 0; return s.seed / 4294967296; }
    function note(s, text) { s.log.unshift({ t: s.time, text }); s.log = s.log.slice(0, 24); }
    function job(s) { const c = contract(s), id = s.nextJob++, type = c.type === 'mixed' ? (id % 2 ? 'image' : 'text') : c.type; return { id, type, contract: s.chapter, born: s.time, key: type + '-' + (c.repeats ? ((c.repeatOffset || 0) + id % 6) : id), prepared: false, checked: false, personalized: false, tabulated: false, summarized: false, scheduled: false, exported: false, sent: false, foldered: false, jsoned: false, emailed: false, resilient: false, idempotent: false, monitored: false, apiFailed: false, cached: false, target: null, returned: false, defect: !!c.checked && rng(s) < .25, trace: ['Приём файлов'] }; }
    function create(seed = 20260910) { const s = { version: 10, seed: seed >>> 0, started: false, paused: false, speed: 1, time: 0, day: 1, phase: 'day', dayStart: 0, mode: 'campaign', chapter: 0, coins: 140, rep: 0, unlocked: ['router', 'photo'], rules: Array.from({ length: 4 }, () => ({ condition: null, action: null })), nodes: [node('in', 'in', 120, 410), node('out', 'out', 1230, 410)], links: [], transit: [], quarantine: [], memory: {}, nextNode: 1, nextJob: 1, spawnClock: 0, demand: .72, progress: D.contracts.map(progress), claimed: [], total: { delivered: 0, auto: 0, manual: 0, rejected: 0, hits: 0, cost: 0, income: 0 }, recent: [], events: [], log: [], decor: [], dayStats: { auto: 0, manual: 0, income: 0, cost: 0 }, metrics: { firstAuto: null, firstRule: null, rulesChanged: 0, builds: 0, claims: 0 }, peak: 0, puzzle: null, feed: null, ending: null, program: null, codeDraft: "", discoveries: [], memories: [] }; for (let i = 0; i < 3; i++)
        s.nodes[0].queue.push(job(s)); note(s, 'Лида оставила три фотографии на входящем столе.'); return s; }
    function connect(s, from, to) { const a = get(s, from), b = get(s, to); if (!a || !b)
        return fail('Выбери две машины.'); if (from === to)
        return fail('Нельзя соединить машину с самой собой.'); if (a.type === 'out' || b.type === 'in')
        return fail('«Приём файлов» — начало цепочки, «Готово» — её конец.'); if (s.links.some(l => l.from === from && l.to === to))
        return fail('Эта линия уже есть.'); if (path(s, to, from))
        return fail('Получится круг. Строй цепочки без циклов.'); if (s.links.length >= 80)
        return fail('Предел этой мастерской: 80 линий.'); s.links.push({ from, to }); note(s, D.machines[a.type].name + ' → ' + D.machines[b.type].name); setOffAgain(s); return ok('Линия готова.'); }
    function disconnect(s, from, to) { if (!s.links.some(l => l.from === from && l.to === to))
        return fail('Линия уже отсутствует.'); s.links = s.links.filter(l => !(l.from === from && l.to === to)); setOffAgain(s); return ok('Линия убрана. Файлы, уже отправленные по ней, доедут.'); }
    function build(s, type, x, y) { if(s.factory&&s.nodes.some(n=>n.type==='router'))return fail('Для этой партии нужна одна развилка. Переставь существующую.'); const m = D.machines[type]; if (!m || ['in', 'out'].includes(type) || !s.unlocked.includes(type))
        return fail('Машина пока не открыта.'); if (s.nodes.length >= 32)
        return fail('Предел этой мастерской: 30 своих машин.'); if (s.coins < m.price)
        return fail('Не хватает ' + (m.price - s.coins) + ' монет. ' + (manualBlock(s) ? 'Дай линии поработать или убери лишнюю машину: вернётся 75 %.' : 'Сделай несколько заказов самому.')); if (!onFloor(x, y))
        return fail('Поставь на пол ниже доски правил.'); if (!roomFor(s, x, y))
        return fail('Здесь тесно. Выбери свободное место.'); const n = node('n' + s.nextNode++, type, x, y); s.nodes.push(n); s.coins -= m.price; s.metrics.builds++; note(s, 'Поставлено: ' + m.name); return ok('Проведи к машине входящую и исходящую линии.', { id: n.id }); }
    /** A machine set onto a line stands in it: a → b becomes a → the machine → b, in one move. */
    function insert(s, type, x, y, from, to) {
        if (!s.links.some(l => l.from === from && l.to === to)) return build(s, type, x, y);
        if (s.links.length >= 80) return fail('Предел этой мастерской: 80 линий.');
        const r = build(s, type, x, y); if (!r.ok) return r;
        for (const t of s.transit) if (t.from === from && t.to === to) t.to = r.id; // files on the way meet the new machine too
        disconnect(s, from, to); connect(s, from, r.id); connect(s, r.id, to);
        return ok('Встроена в линию: ' + [from, r.id, to].map(id => R.name(get(s, id).type)).join(' → ') + '.', { id: r.id });
    }
    /** A line hung over: a → was becomes a → to, together with the files that are on it. */
    function rehang(s, from, was, to) { const r = connect(s, from, to); if (!r.ok) return r; for (const t of s.transit) if (t.from === from && t.to === was) t.to = to; disconnect(s, from, was); return ok('Линия перевешена: ' + [from, to].map(id => R.name(get(s, id).type)).join(' → ') + '.'); }
    function upgrade(s, id) { const n = get(s, id); if (!n || ['in', 'out'].includes(n.type))
        return fail('Эта машина не улучшается.'); if (n.level >= 4)
        return fail('Максимальный уровень.'); const price = Math.ceil(D.machines[n.type].price * .65 * n.level); if (s.coins < price)
        return fail('Нужно ' + price + ' монет.'); s.coins -= price; n.spent += price; n.level++; n.pulse = []; return ok('Уровень ' + n.level + '. Новые файлы обрабатываются быстрее.'); }
    function move(s, id, x, y) { const n = get(s, id); if (!n)
        return fail('Нет машины.'); if (!onFloor(x, y))
        return fail('Выбери свободный пол.'); if (!roomFor(s, x, y, id))
        return fail('Слишком близко к другой машине.'); n.x = x; n.y = y; return ok(); }
    // A copy contains configuration, never live jobs, links, counters or warmed memory.
    function configurationCost(type, level = 1) { let value = D.machines[type].price; for (let i = 1; i < level; i++)
        value += Math.ceil(D.machines[type].price * .65 * i); return value; }
    function duplicate(s, id, x, y) {
        const original = get(s, id);
        if (!original || ['in', 'out'].includes(original.type))
            return fail('Копировать можно только своё оборудование.');
        const price = configurationCost(original.type, original.level);
        if (s.coins < price)
            return fail('Копия уровня ' + original.level + ' стоит ' + price + ' монет.');
        const result = build(s, original.type, x, y);
        if (!result.ok)
            return result;
        const copy = get(s, result.id);
        s.coins -= price - D.machines[original.type].price;
        copy.level = original.level;
        copy.spent = price;
        return ok('Копия готова. Подключи обе линии — без них она не работает.', { id: copy.id });
    }
    function returnJobs(s, jobs) { const input = get(s, 'in'); for (const j of jobs.map(R.wipe)) {
        if (input.queue.length < 40)
            input.queue.push(j);
        else
            s.quarantine.push(Object.assign(j, { again: true })); // no room on the input yet: it follows as that frees
    } }
    // The file leaves the line with its reason. Same reasons in a row share one line of the journal.
    function giveBack(s, p, why) {
        if (p.old) return returnJobs(s, [p]);
        s.total.rejected++; p.returned = true; p.target = null; p.why = why; s.quarantine.push(p);
        const last = s.log[0];
        if (last?.why === why) { last.t = s.time; last.n++; last.text = 'Возврат №' + p.id + ' и ещё ' + (last.n - 1) + ': ' + why; }
        else { note(s, 'Возврат №' + p.id + ': ' + why); s.log[0].why = why; s.log[0].n = 1; }
    }
    const sign = (s, n, p, why, id = null) => { if (!p.old) n.sign = n.sign?.why === why && n.sign.id === id ? { ...n.sign, t: s.time } : { why, id, since: s.time, t: s.time }; };
    // The player changed the way: returned files, and files a machine refuses, start again from the input by the new way.
    // Those caught on the road are «old»: they would ask for what the player has just put right, so they say nothing and, if refused, start again too.
    function setOffAgain(s) {
        if (s.factory) return;
        const back = s.quarantine.splice(0);
        for (const n of s.nodes) if (n.sign) {
            n.sign = null; back.push(...n.queue.filter(p => R.refusal(n.type, p))); n.queue = n.queue.filter(p => !back.includes(p));
        }
        returnJobs(s, back);
        for (const p of [...s.transit.map(t => t.job), ...s.nodes.flatMap(n => n.id === 'in' ? [] : [...n.queue, ...(n.active ? [n.active.job] : [])])]) p.old = true;
    }
    function remove(s, id) { const n = get(s, id); if (!n || ['in', 'out'].includes(n.type))
        return fail('«Приём файлов» и «Готово» снести нельзя.'); const jobs = [...n.queue, ...(n.active ? [n.active.job] : []), ...s.transit.filter(t => t.from === id || t.to === id).map(t => t.job)]; s.transit = s.transit.filter(t => t.from !== id && t.to !== id); s.links = s.links.filter(l => l.from !== id && l.to !== id); s.nodes = s.nodes.filter(v => v.id !== id); returnJobs(s, jobs); setOffAgain(s); const amount = Math.floor(n.spent * .75); s.coins += amount; return ok('Вернулось ' + amount + ' монет. Все файлы сохранены.'); }
    function rule(s, row, condition, action) { if (!Number.isInteger(row) || row < 0 || row > 3)
        return fail('Нет такой строки.'); if (condition !== null && !D.conditions[condition] || action !== null && !D.actions[action])
        return fail('Неизвестное слово.'); s.program = null; s.rules[row] = { condition, action }; setOffAgain(s); s.metrics.rulesChanged++; if (condition && action && s.metrics.firstRule === null)
        s.metrics.firstRule = s.time; note(s, 'Правило ' + (row + 1) + ': ' + (D.conditions[condition] || '…') + ' → ' + (D.actions[action] || '…')); return ok('Новое правило уже действует.'); }
    function choose(s, n, p) {
        let dest = edges(s, n.id), target = p.target;
        if (!dest.length)
            return { reason: 'Нет исходящей линии' };
        if (n.type === 'router') {
            target = sentTo(s, p);
            if (!target) {
                const what = p.color ? (p.color === 'white' ? 'белого ящика' : 'красного ящика') : p.type === 'image' ? 'фото' : 'текста';
                return { reason: s.program ? 'Нет правила в коде: функция вернула None для ' + what : 'Нет правила для ' + what };
            }
        }
        // A new file goes on to the work, a known one by the short way: straight to the end, or to the Check. A card made before just passes by.
        if (n.type === 'cache') {
            const near = p.cached && (R.missing(p) ? ['check', 'out'] : ['out', 'check']).find(t => dest.some(v => v.type === t));
            target = p.prepared ? near || null : R.maker[p.type]; if (near) dest = dest.filter(v => v.type === near);
        }
        if (target) {
            dest = dest.filter(v => v.type === target || (['buffer', 'cache', 'router'].includes(v.type) && reaches(s, v.id, target)));
            if (!dest.length)
                return { reason: !s.factory && R.refusal(target, p) || 'Нужна линия: ' + (p.color ? { photo: 'к левому выходу', writer: 'к правому выходу' }[target] : D.machines[target].name) };
        }
        dest = dest.filter(v => space(s, v));
        if (!dest.length)
            return { reason: 'Следующая машина заполнена' };
        dest.sort((a, b) => (a.queue.length + !!a.active + incoming(s, a.id)) - (b.queue.length + !!b.active + incoming(s, b.id)) || a.id.localeCompare(b.id));
        return { node: dest[0], target };
    }
    // Game seconds a refused file stands at the machine: the player sees it, and a wrong machine does not swallow the whole flow.
    const HOLD = 8;
    function startJob(s, n) {
        if (n.active || !n.queue.length) return;
        const p = n.queue[0], why = R.refusal(n.type, p), cost = { photo: 2, in: 0, out: 0, router: 0, buffer: 0, cache: 0 }[n.type] ?? 1;
        if (why && (n.type === 'photo' || n.type === 'writer')) {
            // QueQuest 27.11 (Fable): a file of the wrong kind goes back to the input, the log says why, the player repairs the rule.
            n.status = (p.type === 'image' ? 'Фото' : 'Текст') + ' приехал' + (p.type === 'image' ? 'о' : '') + ' в «' + D.machines[n.type].name + '» — вернул на вход. Поправь правило или линию.';
            if (p.old) n.status = 'Ожидает файл'; else if (n.sign?.why !== n.status) note(s, n.status);
            sign(s, n, p, n.status); n.queue.shift(); returnJobs(s, [p]); s.total.stray = (s.total.stray || 0) + 1;
            return;
        }
        if (why) {
            n.status = p.old ? 'Ожидает файл' : why; sign(s, n, p, why, p.id);
            if (p.old || s.time - n.sign.since >= HOLD) { n.queue.shift(); giveBack(s, p, why); }
            return;
        }
        if (s.coins < cost) {
            n.status = 'Нет монет на обработку. ' + (manualBlock(s) ? 'Убери лишнюю машину: вернётся 75 %.' : 'Сделай несколько файлов самому.');
            return;
        }
        s.coins -= cost; s.total.cost += cost; s.dayStats.cost += cost; n.queue.shift();
        const duration = D.machines[n.type].seconds / n.level;
        n.active = { job: p, left: duration, duration, finished: false }; n.status = 'Обрабатывает';
    }
    const TRACE = { template: () => 'Персонализировано', table: () => 'Записано в таблицу', summary: () => 'Сведено по категориям', schedule: () => 'Поставлено на ежедневный запуск', csv: () => 'Выгружено в CSV', retry: () => 'Настроены 3 попытки с паузой',
        idempotency: p => 'Добавлен устойчивый ключ операции: request_id=' + p.id, monitor: p => 'LOG: внешняя операция зафиксирована · status=ok · request_id=' + p.id, folder: () => 'Разложено по папкам', json: () => 'Собрано в JSON', mail: () => 'Отправлено по email', check: () => 'Проверено' };
    function process(s, n, a) { const p = a.job; if (p.target === n.type)
        p.target = null; if (TRACE[n.type]) {
        p[R.STEPS.find(step => step[1] === n.type)[0]] = true;
        if (n.type === 'check') p.defect = false;
        p.trace.push(TRACE[n.type](p));
    } else switch (n.type) {
        case 'photo':
        case 'writer':
            // Only new work counts and the old check no longer vouches for a card made again.
            if (!p.prepared) n.raw = (n.raw ?? n.done) + 1;
            else sign(s, n, p, p.cached ? 'Файл уже взят из Памяти, а его делают второй раз. Проведи от Памяти короткую линию в «Готово».' : 'Сюда едут уже готовые карточки. Ставь вторую машину рядом с первой, а не следом за ней.');
            p.prepared = true; p.cached = false; p.checked = false;
            p.trace.push(n.type === 'photo' ? 'Фото распознано' : 'Текст оформлен');
            break;
        case 'api': {
            const c = R.order(p), fault = R.apiFault(p);
            p.sent = !fault; p.apiFailed = Boolean(fault);
            p.trace.push(fault ? 'API: ' + fault.why : c.ambiguous ? 'API: ответ потерян → повтор с тем же request_id → сервер вернул тот же результат без дубля' : c.resilient ? 'API: 503 → пауза → повтор → успех' : 'Отправлено во внешнюю CRM');
            break;
        }
        case 'cache':
            if (p.prepared) {
                p.trace.push('Память: файл уже готов, узнавать нечего');
                if (contract(s).hits && !p.cached) sign(s, n, p, 'Сюда едут уже готовые карточки. Поставь Память перед Развилкой: узнавать надо новый файл, до работы.');
            }
            else if (R.covers(s.memory[p.key], p)) {
                Object.assign(p, R.remember(s.memory[p.key]), { prepared: true, cached: true, defect: false });
                s.total.hits++;
                p.trace.push('Взято из памяти');
            }
            else
                p.trace.push('Новое: нужен обработчик');
            break;
    } a.finished = true; n.done++; }
    const stands = s => type => s.nodes.some(n => n.type === type);
    function delivery(s, p, manual = false) {
        const why = R.returnWords(p, stands(s));
        if (why) { giveBack(s, p, why); return; }
        const pay = manual ? 12 : 8; s.coins += pay; s.total.income += pay; s.dayStats.income += pay; s.total.delivered++; const q = s.progress[p.contract]; if (manual) {
        s.total.manual++;
        s.dayStats.manual++;
        q.manual++;
    }
    else {
        s.total.auto++;
        s.dayStats.auto++;
        q.auto++;
        q[p.type]++;
        if (p.checked)
            q.checked++;
        if (p.cached)
            q.hits++;
        for (const k of R.MARKS) if (k !== 'checked' && p[k]) q[k]++;
        s.recent.push({ t: s.time, latency: s.time - p.born });
        if (s.metrics.firstAuto === null) {
            s.metrics.firstAuto = s.time;
            note(s, 'Первый автоматический результат! Машины сделали это сами.');
            M.record(s, 'first-auto', p.contract, p.id);
        }
        if (p.returned) M.record(s, 'repair-' + p.contract, p.contract, p.id);
        if (p.cached) M.record(s, 'first-cache', p.contract, p.id);
    } s.memory[p.key] = R.remember(p); const keys = Object.keys(s.memory); if (keys.length > 200)
        delete s.memory[keys[0]]; s.events.push({ kind: 'delivery', t: s.time, type: p.type, manual }); s.events = s.events.slice(-32); }
    /** What the hand cannot do for the first file on the table, or null. */
    const manualBlock = s => { const p = get(s, 'in').queue[0] || get(s, 'in').active?.job || { type: contract(s).type === 'image' ? 'image' : 'text', contract: s.chapter }; return R.byHand(p); };
    /** The hand takes the nearest raw file: from the table, or off the running line when the table is empty. */
    function takeRaw(s) {
        const n = get(s, 'in'), raw = p => !p.prepared; if (n.queue.length) return n.queue.shift();
        if (n.active) { const p = n.active.job; n.active = null; return p; }
        const v = s.nodes.find(v => v.queue.some(raw)); if (v) return v.queue.splice(v.queue.findIndex(raw), 1)[0];
        const i = s.transit.findIndex(t => raw(t.job)); return i < 0 ? null : s.transit.splice(i, 1)[0].job;
    }
    function manual(s) { if (!s.started || s.paused || s.phase !== 'day')
        return fail('На паузе заказы не обрабатываются.'); const block = manualBlock(s); if (block)
        return fail(block); const p = takeRaw(s); if (!p) return fail('Стол пуст. Дождись следующего заказа.'); p.prepared = true; p.checked = true; p.defect = false; delivery(s, p, true); return ok('Готово. +12 монет.'); }
    function rework(s) { returnJobs(s, s.quarantine.splice(0)); return ok('Файлы возвращены на вход. Исправь маршрут.'); }
    function tick(s, dt) {
        if (s.factory) return crates.factoryTick(s, dt);
        if (!s.started || s.paused || s.phase !== 'day' || !Number.isFinite(dt) || dt <= 0)
            return;
        dt = Math.min(dt, .1);
        s.time += dt;
        const input = get(s, 'in');
        s.spawnClock += dt * (s.mode === 'sandbox' ? s.demand : contract(s).demand);
        if (s.spawnClock >= 1) {
            s.spawnClock = Math.min(s.spawnClock - 1, 1);
            if (s.feed) {
                if (!full(s)) {
                    s.feed.waiting.push(job(s));
                    s.feed.offered++;
                }
            }
            else if (space(s, input) && !full(s))
                input.queue.push(job(s));
        }
        if (s.feed)
            while (s.feed.waiting.length && space(s, input))
                input.queue.push(s.feed.waiting.shift());
        const waiting = space(s, input) ? s.quarantine.findIndex(p => p.again) : -1;
        if (waiting >= 0) input.queue.push(Object.assign(s.quarantine.splice(waiting, 1)[0], { again: false }));
        const arrived = [];
        for (const t of s.transit) {
            t.left -= dt;
            if (t.left <= 0)
                arrived.push(t);
        }
        s.transit = s.transit.filter(t => t.left > 0);
        for (const t of arrived) {
            const n = get(s, t.to);
            if (n)
                n.queue.push(t.job);
            else
                returnJobs(s, [t.job]);
        }
        for (const n of s.nodes) {
            sample(s, n, dt);
            startJob(s, n);
            if (!n.active) {
                n.status = n.queue.length ? n.status : 'Ожидает файл';
                continue;
            }
            const a = n.active;
            if (a.left > 0) {
                a.left = Math.max(0, a.left - dt);
                n.busy += dt;
                if (a.left > 0)
                    continue;
            }
            if (!a.finished)
                process(s, n, a);
            if (a.job.apiFailed) {
                // The outside service did not take it: the file comes back from the API itself, not from the far end of the line.
                const why = R.apiFault(a.job).why; sign(s, n, a.job, why); giveBack(s, a.job, why); n.active = null; n.status = 'Запрос не прошёл';
                continue;
            }
            if (n.type === 'out') {
                delivery(s, a.job);
                n.active = null;
                continue;
            }
            const c = choose(s, n, a.job);
            if (!c.node) {
                n.status = c.reason;
                continue;
            }
            const p = a.job;
            p.target = c.target || null;
            const travel = Math.max(.25, Math.min(.9, Math.hypot(n.x - c.node.x, n.y - c.node.y) / 650));
            s.transit.push({ from: n.id, to: c.node.id, job: p, left: travel, duration: travel });
            n.active = null;
            n.status = 'Передал файл';
        }
        s.recent = s.recent.filter(r => r.t >= s.time - 60);
        s.peak = Math.max(s.peak, s.recent.length);
        const q = s.progress[s.chapter]; q.tempo = Math.max(q.tempo, s.recent.length);
    }
    const forkWorks = s => s.nodes.some(n => n.type === 'router' && path(s, 'in', n.id) && path(s, n.id, 'out')) ? (sentTo(s, { type: 'image' }) === 'photo') + (sentTo(s, { type: 'text' }) === 'writer') : 0;
    function goals(s) {
        const c = contract(s), p = s.progress[s.chapter], r = [], goal = (when, label, value, target = c.need) => { if (when) r.push({ label, value, target }); };
        goal(c.manual, 'Пробные фото вручную', p.manual, c.manual);
        goal(c.fork, 'Развилка сама разводит фото и тексты', forkWorks(s), 2);
        goal(c.image, 'Автоматически обработать фото', p.image, c.image);
        goal(c.text, 'Автоматически оформить тексты', p.text, c.text);
        goal(c.checked, 'Сдать проверенные карточки автоматически', p.checked);
        goal(!c.image && !c.checked, 'Сдать без ручных кликов', p.auto);
        goal(c.mix, 'Из них фото', p.image, c.mix);
        goal(c.mix, 'Из них тексты', p.text, c.mix);
        goal(c.hits, 'Взять готовое из памяти', p.hits, c.hits);
        goal(c.personalized || c.personalizedText, 'Персонализировать автоматически', p.personalized, c.personalized ? c.need : c.text || Math.ceil(c.need / 2));
        goal(c.tabulated || c.tabulatedImage, 'Записать в таблицу автоматически', p.tabulated, c.tabulated ? c.need : c.image || Math.floor(c.need / 2));
        goal(c.summarized, 'Собрать сводку по категориям', p.summarized);
        goal(c.scheduled, 'Поставить обработку на расписание', p.scheduled);
        goal(c.exported, 'Выгрузить структурированный CSV', p.exported);
        goal(c.sent, 'Отправить проверенные заявки в API', p.sent);
        goal(c.foldered, 'Разложить результат по папкам', p.foldered);
        goal(c.jsoned, 'Собрать структурированный JSON', p.jsoned);
        goal(c.emailed, 'Отправить письма наружу', p.emailed);
        goal(c.resilient, 'Пережить временный сбой через retry', p.resilient);
        goal(c.idempotent, 'Повторять запрос безопасно с ID KEY', p.idempotent);
        goal(c.monitored, 'Оставить наблюдаемый след в журнале', p.monitored);
        goal(c.goals.includes('parallel'), 'Две машины «Фото» сделали по 4 новых фото', s.nodes.filter(n => n.type === 'photo' && (n.raw ?? n.done) >= 4).length, 2);
        goal(c.tempo, 'Темп: карточек за игровую минуту', p.tempo, c.tempo);
        return r;
    }
    const ready = s => !s.claimed.includes(s.chapter) && goals(s).every(g => g.value >= g.target);
    function claim(s) { if (!ready(s))
        return fail('Заказ ещё не готов или уже сдан.'); const c = contract(s); s.claimed.push(s.chapter); s.coins += c.reward; s.rep += c.rep; s.metrics.claims++; M.record(s, 'order-' + s.chapter); note(s, c.client + ': ' + c.thanks); return ok('Награда ' + c.reward + ' монет.', { letter: c.thanks }); }
    function closeClaimedIntake(s, chapter) {
        // Once the client accepts an order, stop producing obsolete leftovers from that order.
        // This keeps a newly rebuilt pipeline from being jammed by stale file types from the previous brief.
        let removed = 0;
        for (const n of s.nodes) {
            const before = n.queue.length;
            n.queue = n.queue.filter(p => p.contract !== chapter);
            removed += before - n.queue.length;
            if (n.active?.job?.contract === chapter) { n.active = null; removed++; }
            if (!n.active && !n.queue.length) n.status = 'Ожидает файл';
        }
        const beforeTransit = s.transit.length;
        s.transit = s.transit.filter(t => t.job.contract !== chapter); removed += beforeTransit - s.transit.length;
        const beforeQ = s.quarantine.length;
        s.quarantine = s.quarantine.filter(p => p.contract !== chapter); removed += beforeQ - s.quarantine.length;
        if (s.feed) {
            const beforeFeed = s.feed.waiting.length;
            s.feed.waiting = s.feed.waiting.filter(p => p.contract !== chapter); removed += beforeFeed - s.feed.waiting.length;
        }
        if (removed) note(s, 'Заказ закрыт: лишние файлы клиента сняты с линии (' + removed + ').');
    }
    function advance(s) { if (!s.claimed.includes(s.chapter))
        return fail('Сначала сдай заказ.'); if (s.chapter >= D.contracts.length - 1) {
        return s.ending ? ok('Мастерская остаётся твоей.') : finish(s);
    } closeClaimedIntake(s, s.chapter); s.chapter++; s.mode = 'campaign'; s.recent = []; for (const n of s.nodes) { n.raw = 0; n.sign = null; } for (const t of contract(s).unlock)
        if (!s.unlocked.includes(t))
            s.unlocked.push(t); s.spawnClock = 0; note(s, 'Новый заказ: ' + contract(s).name); return ok(); }

    // Finishing is a one-off snapshot. Free play never rewrites the ending.
    function finish(s) {
        if (s.ending) return fail('Эта история уже завершена.');
        if (s.chapter !== D.contracts.length - 1 || !allDone(s.claimed)) return fail('Сначала помоги всем соседям и сдай финальный заказ.');
        s.ending = { at: s.time, automatic: s.total.auto, manual: s.total.manual, coins: s.coins, machines: s.nodes.length - 2, memories: s.memories.map(m => ({...m})) };
        s.mode = 'sandbox'; s.demand = 1.5;
        note(s, 'Все соседи пришли на праздник. История завершена; мастерская остаётся.');
        return ok('История завершена. Свободное время теперь твоё.');
    }
    /** `answers` is for a line with its own exits (the crate batch): only those words are taken there. */
    function setProgram(s, source, answers) {
        let compiled; try { compiled = P.compileRouter(source, answers); }
        catch (e) { return fail('Строка ' + (e.line || 1) + ': ' + e.message); }
        s.program = { source, table: compiled.table }; s.codeDraft = source; setOffAgain(s);
        if (!s.discoveries.includes('python')) s.discoveries.push('python');
        note(s, 'Развилка исполняет проверенную программу. Изменение слова вернёт управление доске.');
        return ok('Код установлен. Следующие файлы пойдут по его решениям.');
    }
    function discovery(s, id) {
        if (!/^(python|puzzle-[0-2]|lab-(rush|mixed|archive|repeats)|lesson-[0-2])$/.test(id)) return fail('Неизвестное открытие.');
        if (!s.discoveries.includes(id)) s.discoveries.push(id);
        return ok();
    }
    function newDay(s) { s.day++; s.phase = 'day'; s.paused = false; s.dayStart = s.time; s.dayStats = { auto: 0, manual: 0, income: 0, cost: 0 }; return ok('Доброе утро. Всё построенное осталось.'); }
    function decorate(s, id) { const d = D.decor.find(d => d.id === id); if (!d || s.decor.includes(id))
        return fail('Уже построено.'); if (s.coins < d.cost)
        return fail('Пока не хватает монет.'); s.coins -= d.cost; s.decor.push(id); return ok('Двор стал уютнее. Скорость машин не изменилась.'); }
    function metrics(s) { const r = s.recent.filter(r => r.t >= s.time - 60), den = s.total.delivered + s.total.rejected; return { rate: r.length, queue: inFlight(s), accuracy: den ? Math.round(s.total.delivered / den * 100) : null, latency: r.length ? r.reduce((a, b) => a + b.latency, 0) / r.length : 0, autoShare: s.total.delivered ? Math.round(s.total.auto / s.total.delivered * 100) : 0 }; }
    const serialize = s => JSON.stringify(s);
    const crates = withFactory({ create, rule, setProgram, choose });
    return { ...crates, compileProgram: P.compileRouter, finish, setProgram, discovery, create, tick, build, insert, upgrade, move, remove, duplicate, configurationCost, diagnose, connect, disconnect, rehang, manual, rule, rework, goals, ready, claim, advance, newDay, decorate, metrics, serialize, parseSave, inFlight, get, contract, note, manualBlock };
});
