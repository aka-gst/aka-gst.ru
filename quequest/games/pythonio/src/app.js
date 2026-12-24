/* Local-first UI core: the state, the tools, the save, the clock. The panels are drawn by panels.js, the windows by
 * book.js, the trial shift by lab-ui.js; the next step comes from advice.js. Saves are explicit JSON. */
(function () {
    'use strict';
    const D = WorkshopData, E = WorkshopEngine, M = WorkshopMemories, A = WorkshopAdvice, P = WorkshopPuzzles, name = WorkshopFileRules.name, $ = id => document.getElementById(id);
    const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const ru = x => x === null || x === undefined ? '—' : typeof x === 'number' ? x.toLocaleString('ru-RU', { maximumFractionDigits: 2 }) : String(x);
    let S, labSession = null, preview = false, previewStack = [], modalPause = null, storageOK = true, history = [];
    let activeRow = 0, tab = 'factory', tool = 'select', selected = null, linkFrom = null, layout = null;
    let sound = false, audio = null, toastTimer, lastSave = 0, lastRender = 0, lastFrame = 0, accumulator = 0, lastAuto = 0, warned = false, shown = '';
    const htmlCache = new Map();
    /** The player's own workshop, also while a demonstration, a puzzle or a trial copy is on the screen. */
    const main = () => previewStack[0]?.state || S;
    const demoOrder = PythonioDemoEntry.orderFromSearch(location.search, globalThis.PythonioHost?.embedded());
    const storage = PythonioDemoEntry.isolatedStorage({ getItem: key => localStorage.getItem(key), setItem: (key, value) => localStorage.setItem(key, value) }, demoOrder, () => main()?.chapter ?? demoOrder);
    const store = WorkshopStorage.create(storage, E), restored = store.load(), loaded = restored.loaded, calmStart = demoOrder > 2 && !loaded;
    S = restored.state; storageOK = restored.usable;
    if (demoOrder !== null && !loaded) S = PythonioDemoEntry.initialState(E, D, demoOrder);
    if (demoOrder > 0) {
        $('welcome').querySelector('h2').textContent = 'Заказ ' + (demoOrder + 1) + ' · ' + D.contracts[demoOrder].client;
        $('welcome').querySelector('.welcome-body>p').textContent = 'Начальные условия уровня: предыдущая линия уже собрана, есть стартовый запас монет. Это не пройденные заказы. Теперь реши задачу нового соседа.' + (calmStart ? ' Время стоит: построй линию и нажми «Продолжить».' : '');
        $('start').textContent = 'Открыть заказ →';
    }
    if (restored.warning) setTimeout(() => toast(restored.warning), 150);
    try { const p = JSON.parse(localStorage.getItem('zhivoy-tsekh-preferences') || '{}'); sound = !!p.sound; document.body.classList.toggle('calm', !!p.calm); document.body.classList.toggle('large-text', !!p.large); } catch (_) { }
    const view = new WorkshopView($('world'), { click: onMap, connect: join, move: g => act(() => E.move(S, g.id, ...spot(g.x, g.y, g.id))), swap: swapWords, drop: applyWord });

    /** A block is not rewritten under a finger: with files on the move the button was gone before it was released, and the press with it. */
    let pressed = null;
    function renderHTML(id, html) { if (htmlCache.get(id) === html || pressed && $(id).contains(pressed)) return; $(id).innerHTML = html; htmlCache.set(id, html); }
    function toast(text) { if (!text) return; $('toast').textContent = text; $('toast').classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('show'), 4200); }
    function beep(kind = 'click') {
        if (!sound) return;
        try {
            audio = audio || new (window.AudioContext || window.webkitAudioContext)();
            if (audio.state === 'suspended') audio.resume();
            const now = audio.currentTime, osc = audio.createOscillator(), gain = audio.createGain();
            osc.type = 'sine'; osc.frequency.value = { done: 660, bad: 170, win: 880 }[kind] || 440;
            gain.gain.setValueAtTime(.0001, now); gain.gain.exponentialRampToValueAtTime(.035, now + .008); gain.gain.exponentialRampToValueAtTime(.0001, now + .18);
            osc.connect(gain); gain.connect(audio.destination); osc.start(now); osc.stop(now + .19);
        }
        catch (_) { sound = false; }
    }
    function download(file, content, mime) { const url = URL.createObjectURL(new Blob([content], { type: mime })), a = document.createElement('a'); a.href = url; a.download = file; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 3000); }

    // ---- the state: one way to save it, to change it, to leave it
    /** An open window stops the clock; that pause belongs to the window and never gets into a save. */
    function steady(fn) { const p = S.paused; if (modalPause !== null) S.paused = modalPause; try { return fn(S); } finally { S.paused = p; } }
    const text = s => s === S ? steady(E.serialize) : E.serialize(s);
    function save() {
        if (labSession || preview || S.mode === 'puzzle' || !S.started) return;
        storageOK = steady(store.save).ok;
        $('menuButton').classList.toggle('alarm', !storageOK);
        if (!storageOK && !warned) { warned = true; toast('Мастерская не сохраняется: браузер не даёт места. Скачай сохранение в меню ☰.'); }
        $('saveState').textContent = storageOK ? '● Сохранено на этом устройстве' : '! Автосохранение недоступно — выгрузи JSON через меню';
    }
    function act(fn, undoable = true) {
        if (labSession?.phase === 'running') { toast('Останови испытание, прежде чем менять схему.'); return { ok: false, message: 'Опыт идёт' }; }
        const before = undoable ? steady(E.serialize) : null, asked = layout && guide(); let r;
        try { r = fn(); } catch (e) { toast('Действие не выполнено: ' + e.message); return; }
        if (r?.ok === false) { toast(r.message); beep('bad'); return r; }
        if (undoable) { history.push(before); if (history.length > 12) history.shift(); }
        if (r?.message) toast(r.message);
        if (asked) follow(asked);
        beep(); save(); render(true); return r;
    }
    /** Handing an order over is final: «Назад» does not take the reward and the next order away. */
    function settle(fn) { const r = act(fn, false); if (r && r.ok !== false) { history = []; render(true); } return r; }
    const select = id => { selected = id || null; view.selected = selected; };
    /** Away from the machine: its card gives place to the order again. */
    function unselect() { select(null); if (layout?.wide && layout.page === 'look') layout.show('task'); render(true); }
    function fresh() { history = []; accumulator = 0; lastAuto = S.total.auto; select(null); }
    function replace(next) {
        labSession = null; preview = false; previewStack = []; S = next; S.started = true;
        fresh(); view.fit(); setTab('factory'); save(); render(true);
    }
    function stash() { save(); previewStack.push({ state: S, preview, labSession, heat: view.heat }); setTool('select'); }
    function leavePreview() {
        const old = previewStack.pop(); if (!old) return;
        labSession = old.labSession; S = old.state; preview = old.preview; view.heat = old.heat;
        fresh(); setTab('factory'); view.fit(); if (!S.started) $('welcome').showModal(); render(true);
    }
    function discover(id) { const s = main(); E.discovery(s, id); if (s === S) save(); else store.save(s); }

    // ---- the tools
    function setTool(t) {
        if (t !== 'select') layout?.show('map');
        tool = t; view.tool = t; linkFrom = null; view.linkFrom = null; render(true);
        view.follow(S);
    }
    function takeLine(id) { linkFrom = view.linkFrom = id; render(true); view.follow(S); }
    function setTab(t) { tab = t; view.tab = t; if (t !== 'factory') layout?.show('town'); else if (layout?.page === 'town') layout.show('task'); view.fit(); document.querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('active', b.dataset.tab === t)); render(true); }
    /** What the chosen tool waits for, in the line under the map; empty for the plain pointer. */
    function toolWords() {
        const g = view.hint, of = id => name(E.get(S, id).type), next = g?.kind === 'link';
        if (tab !== 'factory') return 'Нажимай на здания. Машины продолжают работать, пока ты гуляешь.';
        if (tool === 'link' && !linkFrom) return next ? 'Следующая линия: ' + of(g.from) + ' → ' + of(g.to) + '. Сначала нажми на ' + of(g.from) + '.' : 'Выбери источник, затем получателя. Линии бесплатны.';
        if (tool === 'link') return next && g.from === linkFrom ? 'Теперь нажми на ' + of(g.to) + '.' + (g.instead ? ' Старая линия к ' + of(g.instead) + ' снимется сама.' : '') : 'Выбери получателя. Стрелка покажет направление.';
        if (tool === 'move') return 'Перетащи машину: её линии и файлы сохранятся. Пустое место карты можно двигать рукой.';
        if (tool.startsWith('build:')) return D.machines[tool.slice(6)].name + ': нажми ' + (g?.kind === tool ? 'светящееся место' : S.links.length ? 'плюс на нужной линии или свободный пол' : 'свободный пол') + '. ' + WorkshopFileRules.about(tool.slice(6));
        return tool.startsWith('copy:') ? 'Копия с теми же настройками: нажми свободный пол. Очередь и линии не копируются.' : '';
    }
    /** Where a machine will stand: the free place nearest to the pointer. */
    const spot = (x, y, id) => WorkshopFloor.near(S, x, y, id) || [x, y];
    /** A new machine: to the glowing place of the step, or where the pointer shows. On a line it stands in it, on the bare floor it waits for its lines. */
    function put(type, p, step) {
        const { into, spot } = step || view.landing(S, type, p), at = spot || [p.x, p.y];
        placed(act(() => into ? E.insert(S, type, ...at, into.from, into.to) : E.build(S, type, ...at)));
    }
    function placed(r) { if (r?.ok) { select(r.id); setTool('select'); } }
    /** A line drawn by hand; the one the step asks to hang over takes the old line away with it. */
    function join(from, to) { const h = view.hint; return act(() => h?.instead && h.from === from && h.to === to ? E.rehang(S, from, h.instead, to) : E.connect(S, from, to)); }
    function onNode(id, event) {
        select(id);
        if (event.shiftKey) { act(() => E.remove(S, id)); unselect(); }
        else if (tool === 'link' && !linkFrom) takeLine(id);
        else if (tool === 'link') {
            const from = linkFrom; linkFrom = view.linkFrom = null;
            // The tool is put down when the task needs no more lines; the next pair comes near otherwise.
            if (join(from, id)?.ok) { if (view.hint && (view.hint.of || view.hint.kind) !== 'link') setTool('select'); else view.follow(S); }
        }
        else if (tool === 'select' && layout?.wide) layout.show('look');
        render(true);
    }
    function onMap(hit, p, event) {
        const kind = hit?.kind, hint = view.hint;
        if (kind === 'codeOpen') return codePanel.show();
        if (kind === 'ending') return app.book.ending();
        if (kind === 'cat') { toast('Мур. Кот ничего не ускоряет. Просто рад тебя видеть.'); return beep('done'); }
        if (kind === 'neighbor') return app.book.neighbor(hit.chapter);
        if (tab !== 'factory') return;
        if (kind === 'rule') { activeRow = hit.row; app.panels.pickWord(hit); return render(true); }
        if (kind === 'unlink') return act(() => E.disconnect(S, hit.from, hit.to));
        if (kind === 'node') return onNode(hit.id, event);
        if (kind === 'hint' && hint?.spot && (tool === 'select' || tool === hint.kind)) return put(hint.machine, p, hint);
        if (tool.startsWith('build:')) return put(tool.slice(6), p);
        if (tool.startsWith('copy:')) return placed(act(() => E.duplicate(S, tool.slice(5), ...spot(p.x, p.y))));
        if (tool === 'select') unselect();
    }
    function applyWord(word, hit) {
        if (hit?.kind !== 'rule' || word.part !== hit.part) { toast('Это слово подходит в другую ячейку: слева — файл, справа — действие.'); return; }
        const r = { ...S.rules[hit.row], [word.part]: word.value }; activeRow = hit.row; act(() => E.rule(S, hit.row, r.condition, r.action));
    }
    function swapWords(a, b) {
        const ra = { ...S.rules[a.row], [a.part]: b.value }, rb = { ...S.rules[b.row], [b.part]: a.value };
        act(() => { const r = E.rule(S, a.row, ra.condition, ra.action); return r.ok ? E.rule(S, b.row, rb.condition, rb.action) : r; });
    }
    function openModal(content) {
        $('modal').classList.remove('ending-window', 'code-window', 'story-window');
        if (!$('modal').open) { modalPause = S.paused; S.paused = true; }
        $('modalContent').innerHTML = content; $('modal').showModal(); render(true);
    }
    function closeModal() { if (!$('modal').open) return; $('modal').close(); if (modalPause !== null) { S.paused = modalPause; modalPause = null; } render(true); }

    // ---- what to do now
    function guide() {
        if (labSession) return { kind: 'trial', title: 'Испытание', text: '', action: '' };
        if (S.mode === 'puzzle') return P.ready(S) ? { kind: 'claim', title: 'Решено!', text: 'Цель выполнена. Открытие уйдёт в твою мастерскую.', action: 'Забрать открытие' } : { kind: 'puzzle', title: 'Маленькая задача, настоящее правило', text: S.puzzle.description, action: 'Показать условие' };
        if (preview) return { kind: 'return', title: 'Это демонстрация', text: 'Цех уже собран, чтобы показать масштаб. Ничего отсюда не перезапишет твоё прохождение.', action: 'Вернуться к своей мастерской' };
        if (S.mode === 'sandbox' && S.ending) return { kind: 'lab', title: 'Ты уже построил работающую систему.', text: 'Теперь проверь гипотезу: меньше расходов, больше выпуск или ни одного возврата. Испытательная смена не тронет твой цех.', action: 'Выбрать испытание' };
        if (S.claimed.includes(S.chapter)) return { kind: 'advance', title: 'Заказ сдан', text: 'Нажми «Следующий заказ →». Цех останется твоим, сосед принесёт новую задачу.', action: 'Следующий заказ →' };
        if (E.ready(S)) return { kind: 'claim', title: 'Заказ готов. Сосед ждёт!', text: 'Сдай готовую работу и прочитай ответ. Мастерская останется: следующий заказ расширит её.', action: 'Отдать готовый заказ' };
        const step = A.step(S), held = tool === step.kind, g = shown !== key(step) ? A.riddle(S, step, tool) : held && step.machine ? { ...step, action: 'Показать на поле' } : step, waits = S.paused && modalPause === null && ['watch', 'wait', 'manual'].includes(g.kind);
        return waits ? { kind: 'resume', title: 'ПАУЗА · нажми «Продолжить»', text: 'Время стоит, файлы не едут. ' + (g.rest ?? g.text), action: '▶ Продолжить' } : g;
    }
    /** One and the same step, whatever words it is told in. */
    const key = g => [g.kind, g.row, g.from, g.to, g.node].join();
    /** The page where a step is made; what is not here is made on the floor. */
    const PANE = { rule: 'rule', code: 'rule', inspect: 'look', remove: 'look', unlink: 'look', heat: 'look', manual: 'task', claim: 'task', advance: 'task' };
    function openCard(g) { setTab('factory'); setTool('select'); select(g.node || g.from); render(true); $('inspector').scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }
    const MOVES = {
        trial: () => app.labUI.guide(), lab: () => app.labUI.show(), 'return': leavePreview, puzzle: showPuzzleGoal, claim: onClaim, advance: next, code: () => codePanel.show(),
        manual: () => act(() => E.manual(S), false), resume: () => $('pause').click(), wait: () => setTab('factory'), inspect: openCard, remove: openCard, unlink: openCard,
        heat: g => { view.heat = true; openCard(g); }, watch: () => { S.speed = 3; S.paused = false; save(); render(true); },
        build: g => { setTab('factory'); setTool(g.kind); },
        rule: g => { activeRow = g.row; render(true); $('ruleDock').scrollIntoView({ behavior: 'smooth', block: 'nearest' }); $('condition').focus(); },
        link: g => { setTab('factory'); setTool('link'); takeLine(g.from); }
    };
    /** The step the player has just made closes its page: the next one is on the order page, or on the floor of a phone. */
    function follow(asked) {
        const page = layout.page;
        if ((page === 'tools' || page === 'rule') && (PANE[asked.kind] || 'tools') === page && key(asked) !== key(guide())) layout.show(layout.wide ? 'task' : 'map');
    }
    /** The player is to find the answer himself; the big button only tells it. */
    const asks = g => !!g.hidden && (!g.machine || tool === g.kind);
    /** The big button: tells the answer of a riddle, opens the page of the step and begins it. */
    function runGuide() { const g = guide(); if (asks(g)) shown = key(g); layout?.show(PANE[g.kind] || 'map'); MOVES[g.kind.split(':')[0]](g); }
    function render() { app.panels.render(); }

    // ---- the orders and the side rooms
    function next() { view.heat = false; shown = ''; const r = settle(() => E.advance(S)); if (S.ending) app.book.ending(); return r; }
    function onClaim() {
        if (labSession) return;
        if (S.mode === 'puzzle') {
            if (!P.ready(S)) return;
            const id = 'puzzle-' + S.puzzle.index; beep('win'); leavePreview(); discover(id); render(true);
            toast('Получилось! Открытие записано. Твоя основная мастерская не изменилась.'); return;
        }
        if (S.mode === 'sandbox' && !preview && S.ending) return app.book.ending();
        if (S.claimed.includes(S.chapter)) return next();
        const r = settle(() => { const done = E.claim(S); if (done.ok) done.message = ''; return done; }), c = E.contract(S); if (!r?.ok) return; beep('win'); // the window of the answer names the reward itself
        if (!preview && globalThis.PythonioHost) PythonioHost.orderDone(S.chapter, c, S.program ? 'def' : 'rules');
        if (c.finale) { settle(() => E.finish(S)); app.book.ending(); return; }
        const last = S.chapter === D.contracts.length - 2, reply = M.reply(S, S.chapter);
        openModal(`<div class="eyebrow">ПИСЬМО В ОТВЕТ · ${esc(c.client)}</div><h2>${last ? 'Осталась одна общая просьба.' : 'У кого-то появился свободный вечер.'}</h2><p>${esc(r.letter)}</p>${reply ? `<blockquote class="claim-memory">${esc(reply)}</blockquote>` : ''}<div class="badge">+${c.reward} монет · +${c.rep} репутации</div><p>${last ? 'Соседи готовят праздник. Применишь всё, чему уже научилась мастерская?' : 'Твоя цепочка остаётся. Следующий сосед принесёт новую задачу — расширь то, что уже работает.'}</p><button id="advance" class="primary full">${last ? 'Взять финальный заказ →' : 'Открыть следующий заказ →'}</button>`);
        $('advance').onclick = () => { closeModal(); next(); };
    }
    /** A ready workshop to look at or to solve; the player's own one waits in the stack. */
    function visit(s, isPreview) { if (S.mode === 'puzzle') leavePreview(); stash(); S = s; preview = isPreview; fresh(); setTab('factory'); view.fit(); layout?.show('map'); render(true); }
    function launchDemo() { visit(P.grown(), true); toast('Демонстрация. Можно разбирать и менять всё — твой прогресс не затрагивается.'); }
    function launchPuzzle(i) { visit(P.make(i), false); showPuzzleGoal(); }
    function showPuzzles() {
        if (labSession) { toast('Сначала вернись из испытательной смены.'); return; }
        openModal(`<div class="eyebrow">ДРУГОЙ СПОСОБ ПОНЯТЬ ПРАВИЛО</div><h2>Маленькие открытия.</h2><p>Это отдельные задачки на готовом цехе. Твоё прохождение сохранится.</p>${P.list.map((p, i) => `<div class="puzzle-card"><h3>${main().discoveries.includes('puzzle-' + i) ? '✓ ' : ''}${i + 1}. ${p.name}</h3><p>${p.description}</p><button class="secondary" data-puzzle="${i}">Попробовать</button></div>`).join('')}`);
        $('modalContent').querySelectorAll('[data-puzzle]').forEach(b => b.onclick = () => { closeModal(); launchPuzzle(+b.dataset.puzzle); });
    }
    function showPuzzleGoal() {
        openModal(`<div class="eyebrow">ГОЛОВОЛОМКА · ПРОГРЕСС В БЕЗОПАСНОСТИ</div><h2>${esc(S.puzzle.name)}</h2><p>${esc(S.puzzle.description)}</p><div class="buttons"><button id="beginPuzzle" class="primary">К схеме →</button><button id="returnPuzzle" class="secondary">Вернуться к своей мастерской</button></div>`);
        $('beginPuzzle').onclick = closeModal; $('returnPuzzle').onclick = () => { closeModal(); leavePreview(); };
    }

    const app = {
        $, esc, ru, toast, beep, download, renderHTML, text, save, act, main, select, unselect, fresh, replace, stash, leavePreview, discover, setTool, setTab, toolWords, onNode, applyWord, openModal, closeModal, guide, runGuide, render, onClaim,
        view, demoOrder, asks, pane: g => g.machine ? (tool === g.kind ? 'map' : 'tools') : g.kind === 'unlink' && g.hidden ? 'map' : PANE[g.kind] || 'map', puzzles: showPuzzles, demo: launchDemo, python: () => codePanel.show(), panel: id => layout?.show(id),
        get S() { return S; }, set S(s) { S = s; }, get lab() { return labSession; }, set lab(v) { labSession = v; }, get preview() { return preview; }, set preview(v) { preview = v; },
        get tab() { return tab; }, get tool() { return tool; }, get selected() { return selected; }, get linkFrom() { return linkFrom; }, get layout() { return layout; },
        get row() { return activeRow; }, set row(i) { activeRow = i; }, get sound() { return sound; }, set sound(v) { sound = v; }, get storageOK() { return storageOK; }, get canUndo() { return history.length > 0; }
    };
    const codePanel = WorkshopCodePanel.mount({
        state: () => S, open: content => { openModal(content); $('modal').classList.add('code-window'); }, close: closeModal, save, toast, download, act, discovery: discover,
        done: id => main().discoveries.includes(id), locked: () => labSession?.phase === 'running', install: source => { const r = act(() => E.setProgram(S, source)); if (r?.ok) discover('python'); return r; }
    });
    app.book = WorkshopBook.mount(app); app.labUI = WorkshopLabUI.mount(app); app.panels = WorkshopPanels.mount(app);

    function undo() {
        if (labSession?.phase === 'running' || !history.length) return;
        try { S = E.parseSave(history.pop()); lastAuto = S.total.auto; select(null); save(); render(true); toast('Вернулись к состоянию перед последним изменением, включая время и деньги.'); }
        catch (e) { toast(e.message); }
    }
    function onKey(e) {
        const at = document.activeElement;
        if (['INPUT', 'TEXTAREA', 'SELECT'].includes(at?.tagName) || $('modal').open || $('welcome').open) return;
        if (e.code === 'Escape') setTool('select');
        // A button reached with Tab keeps its own Space; after a click the space bar stays the pause.
        if (e.code === 'Space' && !at?.matches('button:focus-visible,summary:focus-visible,a:focus-visible')) { e.preventDefault(); $('pause').click(); }
        if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') { e.preventDefault(); undo(); }
    }
    function init() {
        const press = {
            closeModal, guideAction: runGuide, undo, claim: onClaim, pythonButton: () => codePanel.show(), helpButton: app.book.help, menuButton: app.book.menu, endDay: app.book.day, albumButton: app.book.album, discoveriesButton: app.book.discoveries,
            manual: () => act(() => E.manual(S), false), rework: () => act(() => E.rework(S)), zoomIn: () => view.zoomBy(1.25), zoomOut: () => view.zoomBy(.8), fit: () => view.fit(), heatButton: () => { view.heat = !view.heat; render(true); },
            pause: () => { if (labSession && labSession.phase !== 'running') { toast('При планировании время стоит. Запусти замер верхней кнопкой.'); return; } S.paused = !S.paused; render(true); save(); },
            start: () => { $('welcome').close(); S.started = true; S.paused = calmStart; preview = false; save(); render(true); }, demo: () => { $('welcome').close(); launchDemo(); }
        };
        for (const [id, fn] of Object.entries(press)) $(id).onclick = () => fn();
        $('modal').addEventListener('cancel', e => { e.preventDefault(); closeModal(); });
        // Esc on the greeting starts the game as the button does: a workshop that was never started is not saved.
        $('welcome').addEventListener('cancel', e => { e.preventDefault(); $('start').click(); });
        $('importFile').onchange = app.book.importSave;
        document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => setTab(b.dataset.tab));
        document.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => setTool(b.dataset.mode));
        document.querySelectorAll('[data-speed]').forEach(b => b.onclick = () => { const v = +b.dataset.speed; S.speed = layout && !layout.wide && S.speed === v ? v % 3 + 1 : v; render(true); save(); });
        const quick = document.createElement('button'); quick.className = 'secondary quick-manual'; quick.textContent = '✋ Сделать самому'; quick.onclick = press.manual;
        document.querySelector('.command-bar').prepend(quick);
        document.addEventListener('keydown', onKey);
        addEventListener('pointerdown', e => { pressed = e.target; }, true);
        for (const end of ['click', 'change', 'pointercancel']) addEventListener(end, () => { pressed = null; }, true);
        addEventListener('pointerup', () => setTimeout(() => { pressed = null; }, 60), true); // a finger's click comes a little later than its release
        app.panels.bind(); app.labUI.bind();
        window.addEventListener('beforeunload', save);
        document.addEventListener('visibilitychange', () => { if (document.hidden) save(); lastFrame = 0; accumulator = 0; });
        if (globalThis.PythonioHost?.embedded()) layout = PythonioLayout.create(document, () => { if (tab !== 'factory') setTab('factory'); });
        if (globalThis.PythonioHost) {
            PythonioHost.onHello(h => { const note = document.querySelector('#welcome .welcome-body p.small'); if (note && h.known.length) note.textContent = (h.player ? h.player + ', ' : '') + 'ты уже знаешь ' + h.known.join(', ') + '. Лекций про это не будет: здесь эти приёмы сразу работают с файлами, таблицами и API.'; render(true); });
            PythonioHost.start();
        }
        lastAuto = S.total.auto;
        if (!loaded || !S.started) $('welcome').showModal();
        render(true); requestAnimationFrame(frame);
    }
    function frame(now) {
        const dt = Math.min(.15, (now - (lastFrame || now)) / 1000); lastFrame = now;
        if (!document.hidden) {
            accumulator += dt * S.speed;
            for (let ticks = 0; accumulator >= .05 && ticks < 10; ticks++) {
                if (!labSession || labSession.phase === 'running') E.tick(S, .05);
                accumulator -= .05;
                if (labSession?.phase === 'running' && S.time >= 60 - .00001) { app.labUI.finish(); break; }
            }
        }
        if (S.total.auto > lastAuto) {
            if (S.metrics.firstAuto !== null && S.total.auto === 1 && !preview && S.mode !== 'puzzle') toast('Получилось! Первую карточку машины сделали сами.');
            beep('done'); lastAuto = S.total.auto;
        }
        view.draw(S);
        if (now - lastRender > 250) { render(); lastRender = now; }
        if (now - lastSave > 2000) { save(); lastSave = now; }
        requestAnimationFrame(frame);
    }
    window.Workshop = {
        get state() { return S; }, get labSession() { return labSession; }, get step() { return guide(); }, get tool() { return tool; }, panel: id => layout?.show(id), engine: E, view, render, save, leavePreview, launchDemo, launchPuzzle, runGuide, openRow: i => { if (activeRow !== i) { activeRow = i; render(true); } }, select: id => { if (selected !== id) { select(id); render(true); } },
        showLab: app.labUI.show, launchLab: app.labUI.launch, startTrial: app.labUI.start, stopTrial: app.labUI.stop, finishTrial: app.labUI.finish, showComparison: app.labUI.compare,
        showEnding: app.book.ending, showDiscoveries: app.book.discoveries, showAlbum: app.book.album, showNeighbor: app.book.neighbor, showPython: () => codePanel.show()
    };
    init();
})();
