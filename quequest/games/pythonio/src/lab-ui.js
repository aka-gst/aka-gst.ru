/* Trial shift on the screen: a copy of the floor, one measured minute, before and after. The rules live in lab.js. */
(function (g) {
    'use strict';
    const D = g.WorkshopData, E = g.WorkshopEngine, L = g.WorkshopLab;
    function mount(app) {
        const { $, esc, ru, toast } = app;
        const blueprint = s => JSON.stringify(L.capture(s)), saveBlueprint = () => app.download('pythonio-blueprint.json', JSON.stringify(L.capture(app.S), null, 2), 'application/json');
        /** A rebuilt copy that has not passed yet is somebody's work: do not drop it without a word. */
        const unsaved = () => app.lab && !app.lab.last?.passed && blueprint(app.S) !== JSON.stringify(app.lab.initial);
        const mayLeave = () => !app.lab || !(app.lab.phase === 'running' || unsaved()) || confirm(app.lab.phase === 'running' ? 'Опыт ещё идёт. Прервать его и уйти?' : 'Перестроенная схема испытания пропадёт. Уйти?');
        function show() {
            const done = app.main().discoveries;
            app.openModal(`<div class="eyebrow">ПОПРОБУЙ ГИПОТЕЗУ, А НЕ СВОЮ УДАЧУ</div><h2>Что, если сделать иначе?</h2><p>Проверим <b>копию</b> цеха на одной игровой минуте. После первого замера перестрой её и повтори: файлы придут в том же порядке. Свою мастерскую и монеты ты не потеряешь.</p><div class="trial-scenarios">${L.scenarios.map((c, i) => `<article class="trial-card"><div class="eyebrow">${done.includes('lab-' + c.id) ? '✓ УСЛОВИЯ ВЫПОЛНЕНЫ' : `0${i + 1} / ${c.tag}`}</div><h3>${c.name}</h3><p>${c.story}</p><div class="trial-card-goal">${c.goals[0].label} · 60 с</div><button class="primary full" data-trial="${c.id}" data-source="template">На учебной цепочке →</button><button class="text-button full" data-trial="${c.id}" data-source="current">Испытать мой цех</button></article>`).join('')}</div><div class="lab-footnote"><b>Это не дедлайн.</b> В основной игре по-прежнему можно думать сколько угодно. В испытании время нужно только для честного сравнения. Память и очереди каждый раз начинают с нуля.</div><div class="buttons"><button class="secondary" id="labImport">Открыть чертёж .json</button><button class="secondary" id="labExport">Скачать чертёж текущего цеха</button></div>`);
            $('modalContent').querySelectorAll('[data-trial]').forEach(b => b.onclick = () => { const id = b.dataset.trial, plan = b.dataset.source === 'current' ? L.capture(app.main()) : L.template(id); if (!mayLeave()) return; app.closeModal(); launch(id, plan); });
            $('labImport').onclick = () => $('blueprintFile').click();
            $('labExport').onclick = saveBlueprint;
        }
        function launch(id, plan) {
            let next;
            try { next = L.prepare(plan, id); }
            catch (e) { toast('Не удалось открыть чертёж: ' + e.message); return; }
            if (app.lab) app.leavePreview();
            app.stash();
            app.lab = { id, initial: L.capture(next), phase: 'edit', baseline: null, last: null, runs: 0 };
            next.paused = true; next.speed = 3;
            app.S = next; app.preview = true; app.view.heat = true;
            app.fresh(); app.setTab('factory'); app.view.fit(); app.panel('map'); app.render(true);
            toast('Это учебная копия. Начни с исходного замера — потом меняй схему.');
        }
        function start() {
            if (!app.lab || app.lab.phase === 'running') return;
            let next;
            try { next = L.prepare(L.capture(app.S), app.lab.id); }
            catch (e) { toast(e.message); return; }
            next.speed = app.S.speed; next.paused = false;
            app.S = next; app.lab.phase = 'running';
            app.fresh(); app.setTool('select'); app.panel('map'); app.render(true);
        }
        function halt() { app.S.paused = true; app.lab.phase = 'edit'; app.fresh(); }
        function stop() { if (!app.lab) return; halt(); app.render(true); toast('Опыт остановлен. При следующем запуске поток начнётся с нуля.'); }
        function finish() {
            if (!app.lab || app.lab.phase !== 'running') return;
            halt();
            try {
                const r = L.result(app.S, app.lab.id);
                app.lab.runs++; app.lab.last = r; app.lab.baseline ||= r;
                if (r.passed) app.discover('lab-' + app.lab.id);
                app.render(true); compare(); app.beep(r.passed ? 'win' : 'done');
            }
            catch (e) { toast(e.message); }
        }
        function compare() {
            if (!app.lab?.last) return;
            const { baseline: a, last: b, runs, id } = app.lab, d = L.compare(a, b), c = L.scenario(id), first = runs === 1, max = Math.max(a.auto, b.auto, 1);
            const delta = (n, suffix = '') => n === null ? '—' : (n > 0 ? '+' : '') + ru(n) + suffix;
            const row = (name, v1, v2, unit = '') => `<tr><th scope="row">${name}</th><td>${ru(v1)}${unit}</td><td>${ru(v2)}${unit}</td></tr>`;
            const title = b.passed ? 'Условия выполнены.' : first ? 'Вот твоя точка отсчёта.' : d.auto > 0 ? 'Твоё решение даёт больше.' : d.auto === 0 ? 'Скорость та же. Почему?' : 'Не каждая перестройка помогает.';
            const text = first ? (b.passed ? 'С первого замера. Попробуй получить то же дешевле.' : 'Теперь измени одну вещь и запусти снова. ' + c.hint) : `За ту же минуту: <b>${delta(d.auto)} карточек</b>. Стоимость оборудования изменилась на ${delta(d.investment, ' ¤')}. Смотри не только на скорость, но и на возвраты и расходы.${b.passed ? '' : ' ' + c.hint}`;
            app.openModal(`<div class="eyebrow">${c.name.toUpperCase()} · ОПЫТ ${runs} · УСЛОВИЯ ОДИНАКОВЫ</div><h2>${title}</h2><p>${text}</p><div class="trial-goals">${b.goals.map(g => `<div class="goal ${g.passed ? 'done' : ''}"><span>${g.passed ? '✓' : '○'} ${g.label}</span><b>${ru(g.value)}</b></div>`).join('')}</div><div class="comparison-bars"><div><span>Исходно</span><i style="width:${Math.max(1, a.auto / max * 72)}%"></i><b>${a.auto}</b></div><div><span>Сейчас</span><i style="width:${Math.max(1, b.auto / max * 72)}%"></i><b>${b.auto}</b></div></div><table class="trial-table"><thead><tr><th>За 60 игровых секунд</th><th>Исходно</th><th>Сейчас</th></tr></thead><tbody>${row('Поступило файлов', a.offered, b.offered)}${row('Сдано автоматически', a.auto, b.auto)}${row('Возвраты', a.rejected, b.rejected)}${row('Расходы / сданную карточку', a.unitCost, b.unitCost, ' ¤')}${row('Стоимость всех машин', a.investment, b.investment, ' ¤')}${row('Ожидают внутри и перед входом', a.backlog, b.backlog)}${row('Среднее время готового файла', a.meanSeconds, b.meanSeconds, ' с')}</tbody></table><p class="small">Расходы включают начатую обработку ещё не сданных файлов. Скорость ×3 сокращает ожидание, но не меняет длину опыта.</p><div class="buttons"><button class="primary" id="changeTrial">${b.passed ? 'К схеме →' : 'Изменить одну вещь →'}</button><button class="secondary" id="exportTrial">Скачать сравнение .json</button><button class="secondary" id="exportBlueprint">Скачать этот чертёж</button></div>`);
            $('changeTrial').onclick = app.closeModal;
            $('exportTrial').onclick = () => app.download('pythonio-experiment.json', JSON.stringify({ format: 'zhivoy-tsekh.comparison/1', version: D.version, baseline: a, current: b, delta: d, blueprint: L.capture(app.S) }, null, 2), 'application/json');
            $('exportBlueprint').onclick = saveBlueprint;
        }
        /** Everything on the screen that differs while a trial copy is open. */
        function render() {
            const { lab, S } = app, on = !!lab, running = lab?.phase === 'running', labels = document.querySelectorAll('.scorebar small');
            $('claim').hidden = on; $('trialBar').hidden = !on;
            document.body.classList.toggle('in-trial', on);
            labels[0].textContent = on ? 'Сдано за этот опыт' : 'Сделано машинами';
            labels[2].textContent = on ? 'Учебные монеты' : 'Твои монеты';
            labels[3].textContent = on ? 'Расход / готовую' : 'Репутация';
            if (!on) return;
            // panels.js sets these on every frame; a trial copy only takes them away
            for (const b of [$('manual'), $('endDay'), ...document.querySelectorAll('.quick-manual')]) b.disabled = true;
            $('pause').disabled = !running;
            const c = L.scenario(lab.id);
            $('rep').innerHTML = (S.total.auto ? ru(S.total.cost / S.total.auto) : '—') + ' <em>¤</em>';
            if (!running) $('pause').textContent = 'Время не идёт';
            $('trialTitle').textContent = c.name;
            $('trialStatus').textContent = running ? `Идёт опыт · ${Math.min(60, Math.floor(S.time))} / 60 с` : 'Планирование · время не идёт';
            $('trialFill').style.width = (running ? Math.min(100, S.time / 60 * 100) : lab.last ? 100 : 0) + '%';
            $('runTrial').textContent = lab.baseline ? 'Повторить с тем же потоком' : 'Замерить исходную схему';
            $('runTrial').disabled = running; $('stopTrial').hidden = !running; $('resetTrial').disabled = running;
            $('trialResults').hidden = !lab.last; $('trialResults').disabled = running;
            $('chapterLabel').textContent = 'ИСПЫТАТЕЛЬНАЯ КОПИЯ · БЕЗ РИСКА';
            $('contractName').textContent = c.name; $('letter').textContent = c.story;
            $('clientPlace').textContent = c.client + ' · одинаковые условия'; $('avatar').textContent = c.client[0];
            $('reward').textContent = 'Учебные монеты · награды не переносятся';
            app.renderHTML('goals', c.goals.map(g => `<div class="goal"><span>${g.label}</span></div>`).join(''));
            app.renderHTML('coach', `<strong>${running ? 'Наблюдай за причиной задержки.' : 'Одна гипотеза — одно изменение.'}</strong><br>${esc(c.hint)}`);
            $('guideAction').textContent = running ? 'Подсветить задержки' : lab.baseline ? 'Повторить замер' : 'Сделать исходный замер';
            $('mapCaption').textContent = 'ИСПЫТАТЕЛЬНАЯ СМЕНА · ТВОЁ ПРОХОЖДЕНИЕ НЕ МЕНЯЕТСЯ';
            $('dayLabel').textContent = 'ОПЫТ ' + (lab.runs + (running ? 1 : 0));
            $('saveState').textContent = '◌ Учебная копия · основная мастерская сохранена отдельно';
            app.renderHTML('mapMessage', esc(running ? 'Сейчас измеряем. Останови опыт, чтобы менять схему.' : app.toolWords() || (lab.last ? 'Перестрой схему и повтори замер: память и очереди начнут с нуля.' : 'Сначала замерь, затем измени одну вещь.')));
        }
        /** The one button of the coach: it measures, or shows where the time goes while the minute runs. */
        function guide() { if (app.lab.phase === 'running') { app.view.heat = true; app.render(true); } else start(); }
        function bind() {
            $('labButton').onclick = show; $('runTrial').onclick = start; $('stopTrial').onclick = stop; $('trialResults').onclick = compare;
            $('leaveTrial').onclick = () => { if (mayLeave()) app.leavePreview(); };
            $('resetTrial').onclick = () => {
                if (!app.lab || !confirm('Вернуть первоначальный чертёж испытания? Результаты замеров останутся.')) return;
                const speed = app.S.speed, s = L.prepare(app.lab.initial, app.lab.id); s.speed = speed; s.paused = true;
                app.S = s; app.fresh(); app.render(true);
            };
            $('blueprintFile').onchange = async e => {
                const f = e.target.files[0]; e.target.value = ''; if (!f) return;
                try {
                    if (f.size > 200000) throw Error('Чертёж слишком большой.');
                    const plan = L.readBlueprint(await f.text()); if (!mayLeave()) return;
                    app.closeModal(); launch(app.lab?.id || 'rush', plan);
                }
                catch (err) { toast('Чертёж не открыт: ' + err.message + ' Твоя игра не изменена.'); }
            };
        }
        return { show, launch, start, stop, finish, compare, render, guide, bind, mayLeave };
    }
    g.WorkshopLabUI = { mount };
})(globalThis);
