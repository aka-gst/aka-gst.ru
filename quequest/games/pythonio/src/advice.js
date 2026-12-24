/* The next thing to do, read off the live floor: one trial file of each kind walks the lines the way the engine
 * would send it, and the first place where it stops names the move. Pure: the screen shows the words and marks the
 * spot, tools/pythonio-sovet.test.mjs plays all the orders by these words alone. */
(function (g, f) { if (typeof module === 'object' && module.exports)
    module.exports = f(require('./data.js'), require('./engine.js'), require('./floor.js'), require('./file-rules.js'));
else
    g.WorkshopAdvice = f(g.WorkshopData, g.WorkshopEngine, g.WorkshopFloor, g.WorkshopFileRules); })(globalThis, function (D, E, floor, R) {
    'use strict';
    const { get, edges, path, reaches, sentTo, place } = floor;
    const kinds = c => c.type === 'mixed' ? ['image', 'text'] : [c.type], word = { image: 'фото', text: 'текст' };
    const all = (s, type) => s.nodes.filter(n => n.type === type), wired = (s, a, b) => s.links.some(l => l.from === a.id && l.to === b.id);
    const last = way => way[way.length - 1], MAKERS = Object.values(R.maker);

    /** Walks one file on; returns the first trouble { way, need, at?, rule? } or null when every branch reaches the end. */
    function walk(s, n, p, way, seen = new Set()) {
        seen.add(n.id);
        if (n.type === 'out') { const m = R.missing(p); return m && { way, at: n, need: m.machine }; }
        const stop = R.obstacle(n.type, p);
        if (stop) return { way, at: n, need: stop.machine || (!MAKERS.includes(n.type) || p.prepared ? null : way.some(v => v.type === 'router') ? R.maker[p.type] : 'router') };
        if (n.type === R.maker[p.type] && p.prepared) return { way, at: n, again: true };
        const q = { ...p }, step = R.STEPS.find(v => v[1] === n.type), here = [...way, n];
        // A returning client is recognised before the work, so every new file has to pass the Memory first.
        if (n.type === R.maker[p.type] && !p.prepared && !p.asked && D.contracts[s.chapter].hits) return { way, at: n, memory: true };
        if (n.type === 'cache' && !p.prepared) q.asked = true;
        if (n.type === R.maker[p.type]) Object.assign(q, { prepared: true, checked: false });
        else if (n.type === 'api') { const fault = R.apiFault(q); if (fault) return { way, at: n, need: fault.machine }; q.sent = true; }
        else if (step) q[step[0]] = true;
        if (q.target === n.type) q.target = null;
        if (n.type === 'router') { q.target = sentTo(s, q); const raw = !q.prepared && q.target !== R.maker[p.type] && !(q.target === 'cache' && reaches(s, n.id, 'cache')); if (!q.target || raw || !q.prepared && R.obstacle(q.target, q)) return { way: here, rule: true, need: R.maker[p.type] }; if (q.prepared && (MAKERS.includes(q.target) || !reaches(s, n.id, q.target))) return { way, at: n, again: true }; }
        if (n.type === 'cache' && !q.prepared) q.target = R.maker[p.type];
        const next = edges(s, n.id).filter(v => !q.target || v.type === q.target || ['router', 'buffer', 'cache'].includes(v.type) && reaches(s, v.id, q.target));
        if (!next.length) return { way: here, need: q.target && !R.obstacle(q.target, q) ? q.target : R.missing(q)?.machine || 'out' };
        for (const v of next) { const bad = walk(s, v, q, here, seen); if (bad) return bad; }
        return null;
    }
    const trouble = (s, type, seen) => walk(s, get(s, 'in'), { type, contract: s.chapter, target: null }, [], seen);
    const other = type => type === 'image' ? 'text' : 'image', OF = { template: 'text', table: 'image', summary: 'image', csv: 'image' };

    // ---- the moves: what to say, where to press
    const names = (a, b) => R.name(a.type) + ' → ' + R.name(b.type);
    /** The machines this order asks for, in the order of a working line. */
    const needs = (s, type) => [R.maker[type], ...R.STEPS.filter(v => R.wants({ type, contract: s.chapter }, v)).map(v => v[1])];
    const clear = (s, n) => ({ kind: 'remove', id: 'aside', node: n.id, title: 'В ' + R.name(n.type) + ' застряли файлы', text: 'В этом заказе она не нужна. Убери её: файлы вернутся на вход, а 75 % цены тебе.', action: 'Открыть ' + R.name(n.type) });
    /** No room left: a machine that no file of this order visits may go. */
    function spare(s) {
        const seen = new Set(['in', 'out']); for (const type of kinds(D.contracts[s.chapter])) trouble(s, type, seen);
        const way = new Set(kinds(D.contracts[s.chapter]).flatMap(type => needs(s, type)));
        return s.nodes.find(n => !seen.has(n.id) && !way.has(n.type) && !['router', 'cache'].includes(n.type)) || s.nodes.find(n => !seen.has(n.id));
    }
    function build(s, type, a, b, why = R.about(type)) {
        // Between two machines already joined it stands in their line; a second one of the same kind stands beside, and after a fork it opens a new road.
        const into = a && b && b.type !== type && !['router', 'cache'].includes(a.type) && wired(s, a, b) ? { from: a.id, to: b.id } : null, m = D.machines[type], short = m.price - s.coins, where = into ? ' Место: в линии ' + names(a, b) + '.' : a ? ' Место: после ' + R.name(a.type) + '.' : '';
        const spot = place(s, a || get(s, 'in'), b, into), need = 'На ' + R.name(type) + ' нужно ' + m.price + ' ¤, есть ' + Math.floor(s.coins) + '. ';
        if (short > 0 && !E.manualBlock(s)) return { kind: 'manual', id: 'money', title: 'Накопи на машину ' + R.name(type), text: need + 'Файл руками приносит 12 ¤.', action: 'Сделать один файл' };
        const old = (short > 0 || !spot) && spare(s), sell = 'в этом заказе не участвует. Убери: вернётся 75 % цены.';
        if (old) return { kind: 'remove', id: 'remove', node: old.id, title: short > 0 ? 'Продай лишнее' : 'На полу тесно', text: (short > 0 ? need : 'Для ' + R.name(type) + ' нет места. ') + R.name(old.type) + ' ' + sell, action: 'Открыть ' + R.name(old.type) };
        if (short > 0) return { kind: 'wait', id: 'money', title: 'Накопи на машину ' + R.name(type), text: need + 'Каждая сданная карточка приносит 8 ¤.', action: 'Посмотреть на линию' };
        return { kind: 'build:' + type, id: 'build', machine: type, from: a?.id, spot, into, title: (into ? 'Встрой ' : 'Поставь машину ') + R.name(type), text: why + where, ask: why, action: 'Взять ' + R.name(type) + ' · ' + m.price + ' ¤' };
    }
    // ask — the same trouble without the answer: what is wrong with the line, not which two machines to press.
    const link = (a, b, why = '', ask = '') => ({ kind: 'link', id: 'link', from: a.id, to: b.id, title: 'Проведи линию', text: names(a, b) + '. ' + (why || 'Зажми первую машину и протяни ко второй.'), action: 'Показать на поле', ask });
    const unlink = (a, b, why, ask) => ({ kind: 'unlink', id: 'unlink', from: a.id, to: b.id, title: 'Убери лишнюю линию', text: names(a, b) + ': ' + why + ' Нажми красный × на ней.', action: 'Открыть ' + R.name(a.type), ask });
    function board(s, type) {
        const i = s.rules.findIndex(r => r.condition && r.action && [type, 'all'].includes(r.condition));
        if (s.program) return { kind: 'code', id: 'code', title: 'Поправь код развилки', text: 'Для сырого файла «' + word[type] + '» функция возвращает ' + (sentTo(s, { type }) ? '"' + sentTo(s, { type }) + '"' : 'None') + ', а нужно "' + R.maker[type] + '".', action: 'Открыть код' };
        const row = i >= 0 ? i : Math.max(0, s.rules.findIndex(r => !r.condition || !r.action)), r = s.rules[row];
        const keep = r.condition === 'all' && r.action === R.maker[other(type)] && kinds(D.contracts[s.chapter]).includes(other(type)), when = keep ? other(type) : type, then = R.maker[when];
        return { kind: 'rule', id: 'rule', row, when, then, title: 'Правило в строке ' + (row + 1), text: 'ЕСЛИ «' + D.conditions[when] + '» → ТО «' + D.actions[then] + '». ' + (keep ? 'Сейчас эта строка забирает и второй вид файлов.' : 'Без него ' + word[type] + ' стоит у развилки.'), action: 'Открыть строку ' + (row + 1), ask: keep ? 'Одна строка забирает и фото, и тексты. Развилка послушна первой подходящей строке.' : 'Развилка не знает, куда послать ' + word[type] + '.' };
    }
    const circle = (a, b, start) => unlink(a, b, 'она ведёт назад, к ' + R.name(start.type) + '.', 'Файлы ходят по кругу и возвращаются к машине ' + R.name(start.type) + '.');
    /** From the place where the trial file stopped to one move on the floor. */
    function repair(s, bad, type) {
        const { way, at, need } = bad; let from = last(way) || get(s, 'in');
        if (bad.rule) return board(s, type);
        if (bad.memory) return memory(s);
        if (bad.again) return unlink(from, at, 'здесь едут готовые карточки, а их делают второй раз.', 'Готовые карточки едут туда, где их делают второй раз.');
        if (!need) return unlink(from, at, 'сюда едет ' + word[type] + ', а ' + R.name(at.type) + ' берёт только ' + word[other(type)] + '.', 'К машине ' + R.name(at.type) + ' едет ' + word[type] + ', а она берёт только ' + word[other(type)] + '.');
        // A machine for one kind of file goes on that kind's own branch, before the two flows meet.
        if (OF[need] && kinds(D.contracts[s.chapter]).length > 1) {
            const common = new Set(); trouble(s, other(type), common);
            from = way.slice().reverse().find(n => !common.has(n.id)) || from;
        }
        const near = (a, b) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y), able = all(s, need).sort(near), raw = need === R.maker[type];
        if (!able.length) return build(s, need, from, way[way.indexOf(from) + 1] || at || edges(s, from.id)[0] || get(s, 'out'));
        // Lead it on: a raw file goes through the fork when there is one.
        const fork = raw && from.type !== 'router' && all(s, 'router').find(m => !path(s, m.id, from.id)), start = fork || from;
        const next = able.find(m => !path(s, m.id, start.id) && !wired(s, start, m)), lead = fork && !wired(s, from, fork) ? link(from, fork) : next && link(start, next);
        if (!at && lead) return lead;
        // The needed machine can be reached from an earlier point of the way: the file took a wrong turn there.
        for (let i = way.length - 1, turn = at; i >= 0; turn = way[i--]) {
            if (!turn || !able.some(m => path(s, way[i].id, m.id))) continue;
            // Past the fork the file keeps to its own branch: there only the rule can turn it.
            if (['router', 'cache'].includes(way[i].type)) { if (raw && sentTo(s, { type }) !== need) return board(s, type); break; }
            return turn.type === 'out' ? unlink(way[i], turn, 'по ней файлы уходят мимо машины ' + R.name(need) + '.', 'Часть файлов уходит мимо машины ' + R.name(need) + '.')
                : unlink(way[i], turn, 'сюда этот файл ещё рано.', 'В машину ' + R.name(turn.type) + ' файл приезжает раньше, чем в машину ' + R.name(need) + '.');
        }
        if (lead) return lead;
        // Both stand on one line, but the other way round: open the circle first.
        for (const m of [...able, ...all(s, 'router')]) { const back = m !== start && edges(s, m.id).find(v => path(s, v.id, start.id)); if (back) return circle(m, back, start); }
        return unlink(...(at ? [last(way), at] : way.slice(-2)), 'она ведёт в обход.', 'Файлы едут в обход.');
    }
    /** The Memory stands first and has two exits: new files to the fork, known ones to the end. */
    function memory(s) {
        const start = get(s, 'in'), k = all(s, 'cache')[0], head = edges(s, 'in').find(n => n.type !== 'cache') || all(s, 'router')[0];
        if (!k) return build(s, 'cache', start, head);
        const late = s.nodes.find(n => !['in', 'buffer'].includes(n.type) && wired(s, n, k));
        if (late) return late.type === 'router' || edges(s, late.id).length > 1 ? unlink(late, k, 'Память стоит до развилки: ей нужен новый файл, а не готовый.', 'Память стоит до развилки: ей нужен новый файл, а не готовый.') : link(late, get(s, 'out'), 'Готовый файл везут мимо Памяти.');
        if (!path(s, 'in', k.id)) return link(start, k);
        if (head && !path(s, k.id, head.id)) return link(k, head, 'Новые файлы идут дальше к работе.', 'Память узнаёт знакомые файлы, а новым из неё дороги нет. Куда их вести?');
        const past = edges(s, 'in').find(n => n.type !== 'cache' && !path(s, n.id, k.id));
        return past ? unlink(start, past, 'по ней файлы идут мимо Памяти.', 'Часть файлов идёт мимо Памяти.') : null;
    }
    /** What the Memory remembers goes past the work by its own short line. */
    const shortcut = s => { const k = all(s, 'cache').find(n => path(s, 'in', n.id)); return k && !edges(s, k.id).some(n => ['out', 'check'].includes(n.type)) && link(k, get(s, 'out'), 'Знакомые файлы пойдут коротко, без новой работы.', 'Память узнаёт знакомый файл, но везёт его через всю работу заново. Ему нужен короткий путь.'); };
    /** Machines that stand on the floor with no way in: the second one beside a busy one. */
    function idleTwin(s, types) {
        for (const type of types) for (const n of all(s, type)) if (!path(s, 'in', n.id)) {
            const twin = all(s, type).find(v => v !== n && path(s, 'in', v.id)), from = twin && s.nodes.find(v => wired(s, v, twin) && path(s, 'in', v.id)), back = from && edges(s, n.id).find(v => path(s, v.id, from.id));
            if (back) return circle(n, back, from);
            if (from) return link(from, n, 'Стоит рядом, но пока не работает: веди к ней вторую линию.', 'Вторая машина ' + R.name(type) + ' стоит рядом, но файлы к ней не едут. Раздели работу на двоих.');
        }
        return null;
    }
    const farthest = goals => goals.filter(g => g.value < g.target).sort((a, b) => a.value / a.target - b.value / b.target)[0];

    /** The very first order goes slower: hands first, then one machine at a time. */
    function firstOrder(s) {
        const first = t => all(s, t)[0], done = s.progress[0].manual, from = get(s, 'in'), end = get(s, 'out');
        if (done < 3) return { kind: 'manual', id: 'manual', title: 'Шаг 1 · сделай один файл руками', text: 'Нажми кнопку и посмотри, что именно приходится повторять. Таких ручных файлов три, готово ' + done + '.', action: 'Сделать один файл' };
        if (!first('router')) return { ...build(s, 'router', from, end), title: 'Шаг 2 · поставь развилку', text: 'Развилка читает правило и выбирает дорогу. Нажми кнопку, затем подсвеченное место на полу.', action: 'Поставить развилку' };
        if (sentTo(s, { type: 'image' }) !== 'photo') return { ...board(s, 'image'), title: 'Шаг 3 · скажи, куда идут фото', action: s.program ? 'Открыть код' : 'Открыть строку правила' };
        if (!first('photo')) return { ...build(s, 'photo', first('router'), end), title: 'Шаг 4 · поставь обработчик фото', text: 'Правило уже указывает дорогу, но на ней пока некому работать. Поставь «Фото → карточка» правее развилки.', action: 'Поставить обработчик' };
        const bad = trouble(s, 'image');
        if (bad) { const g = repair(s, bad, 'image'); return g.kind === 'link' ? { ...g, title: 'Шаг 5 · соедини отрезки', text: 'Приём → Развилка → Фото → Готово. Сейчас не хватает: ' + names(get(s, g.from), get(s, g.to)) + '. Зажми первую машину и протяни ко второй.' } : g; }
        return null;
    }
    /** The nearest trouble of the current order, one press at a time. */
    function single(s) {
        const c = D.contracts[s.chapter], types = kinds(c), slow1 = s.chapter === 0 && firstOrder(s); if (slow1) return slow1;
        if ((c.fork || types.length > 1) && !all(s, 'router').length) return build(s, 'router', get(s, 'in'), get(s, 'out'));
        const seen = new Set(['in', 'out']); for (const type of types) { const bad = trouble(s, type, seen); if (bad) return repair(s, bad, type); }
        if (c.fork && !all(s, 'router').some(r => path(s, 'in', r.id))) return link(get(s, 'in'), all(s, 'router')[0]);
        const m = c.hits && shortcut(s); if (m) return m;
        const way = types.flatMap(type => needs(s, type));
        const twin = (c.tempo || c.goals.includes('parallel')) && idleTwin(s, way); if (twin) return twin;
        if (c.goals.includes('parallel') && all(s, 'photo').length < 2) return build(s, 'photo', get(s, edges(s, 'in')[0]?.id) || get(s, 'in'), all(s, 'photo')[0], 'Одна машина ' + R.name('photo') + ' не успевает. Вторая встаёт рядом, а не следом.');
        // A file left from the former line stands where the new one does not lead: it blocks everybody behind it.
        const stood = s.nodes.find(n => seen.has(n.id) && n.active?.finished && R.stands(n)), file = stood?.active.job;
        const jam = file && walk(s, stood, { ...file, asked: true, defect: false, target: null, prepared: file.prepared && !MAKERS.includes(stood.type) }, []); if (jam && last(jam.way) && !jam.again) return ['router', ...way].includes(stood.type) ? repair(s, jam, file.type) : clear(s, stood);
        const left = farthest(E.goals(s)), slow = c.tempo && s.progress[s.chapter].tempo < c.tempo && busiest(s), stuck = s.nodes.find(n => R.trouble(s, n));
        if (stuck && s.coins < 2 && !E.manualBlock(s)) return { kind: 'manual', id: 'coins', title: 'Кончились монеты', text: 'Машинам нечем платить за работу. Сделай несколько файлов руками: по 12 ¤ за каждый.', action: 'Сделать один файл' };
        if (stuck && !seen.has(stuck.id)) return clear(s, stuck);
        if (stuck) return { kind: 'inspect', id: 'stuck', node: stuck.id, title: R.name(stuck.type) + ' стоит', text: R.trouble(s, stuck), action: 'Открыть ' + R.name(stuck.type) };
        if (slow) return { kind: 'heat', id: 'tempo', node: slow.id, title: 'Найди, кто не успевает', text: 'Темп ' + s.progress[s.chapter].tempo + ' из ' + c.tempo + ' в минуту. Включи «Где тормозит?»: ЗАНЯТ и очередь перед машиной — это она. Поставь рядом вторую' + (slow.level < 4 ? ' или улучши эту.' : '.'), action: 'Показать, кто занят' };
        const rest = left ? 'Осталось: ' + left.label.toLowerCase() + ' ' + left.value + ' из ' + left.target + '. ' : '';
        return { kind: 'watch', id: 'watch', title: 'Линия собрана. Убери руки', text: 'Файлы едут сами. ' + rest + 'Ждать быстрее на ×3.', rest, action: 'Ускорить ×3' };
    }
    /** The next step of the current campaign order. After the first orders two presses at one machine are one move: a line laid and a line taken away there is
     * a line hung over; a line in the way and a new machine after the same one is that machine set into the line. */
    function step(s) {
        const g = single(s), lay = g.kind === 'link'; if (s.chapter < LED || !lay && g.kind !== 'unlink') return g;
        const then = single({ ...s, links: lay ? [...s.links, { from: g.from, to: g.to }] : s.links.filter(l => l.from !== g.from || l.to !== g.to) }), a = get(s, g.from);
        if (then.from !== g.from) return g;
        if (then.kind === (lay ? 'unlink' : 'link')) {
            const [to, instead] = lay ? [g.to, then.to] : [then.to, g.to];
            return { ...g, kind: 'link', id: 'link', to, instead, title: 'Перевесь линию', text: names(a, get(s, to)) + ', а не в ' + R.name(get(s, instead).type) + '.', action: 'Показать на поле', ask: (lay ? then : g).ask };
        }
        const into = !lay && then.machine && build(s, then.machine, a, get(s, g.to), then.ask); return into?.into ? into : g;
    }
    /** The lines that the files of this order can take: only there a new machine is of use. */
    function route(s) {
        const lines = new Set();
        for (const type of kinds(D.contracts[s.chapter])) for (const seen = new Set(['in']), queue = ['in']; queue.length;) {
            const from = queue.pop();
            for (const l of s.links) if (l.from === from && !(MAKERS.includes(get(s, l.to).type) && get(s, l.to).type !== R.maker[type])) { lines.add(l); if (!seen.has(l.to)) { seen.add(l.to); queue.push(l.to); } }
        }
        return [...lines];
    }
    /** The first four orders lead by the hand: every tool is new there. */
    const LED = 4;
    /** Later the step is asked as a riddle: what is wrong, not which two machines to press; which machine, not where. The answer, the step itself, is one press away.
     * lone — the machine the words are about: it is ringed on the floor. tool — what the player holds. */
    function riddle(s, g, tool) {
        if (s.chapter < LED || !('ask' in g)) return g;
        if (g.machine) return g.into ? { ...g, text: g.ask + (tool === g.kind ? ' Нажми плюс на нужной линии. Какая нужна, подскажет письмо.' : ' Куда её встроить, подскажет письмо.'), action: tool === g.kind ? 'Показать место' : g.action, hidden: true } : { ...g, text: g.ask };
        const hide = (title, text, action, lone) => ({ ...g, title, text, action, lone, hidden: true });
        if (g.instead) return hide('Одна линия ведёт не туда', g.ask + ' Найди её: новую протяни куда нужно, старую сними крестиком.', 'Показать на поле');
        if (g.kind === 'rule') return hide('Поправь доску правил', g.ask + ' Что написать на доске?', 'Показать строку');
        if (g.kind === 'unlink') return hide('Одна линия лишняя', g.ask + ' Убрать линию: нажми на машину, потом × посередине линии.', 'Показать линию');
        const a = get(s, g.from), b = get(s, g.to), fresh = b.type !== 'out' && !s.links.some(l => l.to === b.id), dead = a.type !== 'in' && !edges(s, a.id).length, about = fresh || !dead && b.type !== 'out' ? b : a;
        const text = g.ask || (fresh ? R.about(b.type) + ' Откуда вести к ней линию?' : dead ? 'Из машины ' + R.name(a.type) + ' файлам некуда ехать. Куда вести линию дальше?' : 'К машине ' + R.name(b.type) + ' файлам не хватает дороги. Откуда её вести?');
        return hide(fresh || dead ? R.name(about.type) + ' ждёт линию' : 'Не хватает линии', text, 'Показать на поле', about.id);
    }
    /** The machine that holds everyone: busy all the time, a queue in front of it, and the last seconds are too slow. A machine set or improved a moment ago gets time to work. */
    function busiest(s) {
        const seen = E.diagnose(s), tempo = D.contracts[s.chapter].tempo;
        if (seen.some(v => v.observed < 11) || s.recent.filter(r => r.t > s.time - 12).length * 5 >= tempo) return null;
        const d = seen.filter(v => v.kind === 'busy' && v.type !== 'in').sort((a, b) => b.queued / b.capacity - a.queued / a.capacity)[0];
        return d && d.queued >= d.capacity / 2 ? get(s, d.id) : null;
    }
    return { step, riddle, route, trouble, busiest, kinds };
});
