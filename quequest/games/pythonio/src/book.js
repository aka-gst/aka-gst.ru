/* The windows of the workshop that are not work: help, album, neighbours, the day, discoveries, the ending, menu, settings. */
(function (g) {
    'use strict';
    const D = g.WorkshopData, E = g.WorkshopEngine, L = g.WorkshopLab, M = g.WorkshopMemories;
    function mount(app) {
        const { $, esc, toast } = app;
        const memoryCards = (list, compact = false) => '<div class="memory-list ' + (compact ? 'compact' : '') + '">' + list.map(m => {
            const d = M.describe(m), c = D.contracts[m.chapter];
            return `<article class="memory-card" data-memory="${esc(m.id)}"><div class="memory-meta">ДЕНЬ ${m.day} · ${esc(c.client)} · ЗАКАЗ ${m.chapter + 1}</div><h3>${esc(d.title)}</h3><p>${esc(d.text)}</p>${compact ? '' : `<div class="memory-evidence">К этому моменту в заказе: ${m.auto} автоматически · ${m.checked} проверено · ${m.hits} из памяти</div>`}</article>`;
        }).join('') + '</div>';
        /** The step of the order in hand comes first; every name here is the name written on the machine. */
        function help() {
            const step = app.guide(), chains = ['Первый заказ:\nПриём → Развилка → Фото → Готово\nЕСЛИ ФОТО → ТО В ФОТО', 'Две ветки:\nРазвилка → Фото  → Готово\n         → Текст → Готово', 'Проверка:\nФото и Текст → Проверка → Готово', 'Память:\nПриём → Память → Развилка → Фото, Текст\n               → Готово (для знакомых)'];
            app.openModal(`<div class="eyebrow">КОРОТКАЯ ПАМЯТКА</div><h2>Пусть работают машины.</h2><p class="story-notice"><b>Сейчас: ${esc(step.title.replace(/\.$/, ''))}.</b> ${esc(step.text)}</p><p><b>Поставить:</b> выбери машину в «Оборудовании», затем свободное место на полу.<br><b>Соединить:</b> зажми машину и протяни к следующей. Или «Линия» → откуда → куда. Линий от машины может быть несколько.<br><b>Убрать линию:</b> нажми на машину, потом × рядом с линией.<br><b>Изменить правило:</b> нажми на ячейку доски и выбери слово.<br><b>Понять остановку:</b> над стоящей машиной написано СТОИТ. Нажми на неё и прочитай причину.</p><div class="help-chains">${chains.map(c => `<pre class="code">${c}</pre>`).join('')}</div><p><b>«Очередь»</b> добавляет места, но не скорость. <b>Вторая машина</b> ускорит работу только с линией на входе и на выходе. <b>«Готово»</b> не примет сырой файл.</p><p class="small">Пробел — пауза; Esc — отменить инструмент; Ctrl/⌘+Z — вернуться к состоянию перед изменением. На телефоне всё доступно кнопками. Карту можно двигать по пустому месту.</p>`);
        }
        function album() {
            const s = app.main(), outside = s !== app.S;
            app.openModal(`<div class="eyebrow">АЛЬБОМ МАСТЕРСКОЙ · ${s.memories.length} ВОСПОМИНАНИЙ</div><h2>Это случилось <br><em>в твоём цехе.</em></h2><p>Не список обязательных заданий. Здесь остаются первые результаты, исправленные возвраты и встречи с соседями.</p>${outside ? '<p class="story-notice">Это альбом основной мастерской. Учебная копия его не меняет.</p>' : ''}${s.memories.length ? memoryCards([...s.memories].reverse()) : '<div class="memory-empty"><span aria-hidden="true">▧</span><h3>Первая страница ещё впереди.</h3><p>Доведи файл до «Готово» машинами — и здесь появится настоящее событие. У старых сохранений альбом начинается с обновления: прошлое не выдумывается.</p></div>'}<p class="small">Записи входят в сохранение JSON. Здесь нет наград за ежедневный вход и штрафов за отсутствие. «Назад» возвращает и альбом к выбранному состоянию мира.</p><button id="albumExport" class="secondary full">Сохранить мастерскую вместе с альбомом .json</button>`);
            $('modal').classList.add('story-window');
            $('albumExport').onclick = () => app.download('my-workshop-with-memories.json', app.text(s), 'application/json');
        }
        function neighbor(ch) {
            const { S } = app; ch = M.neighborChapter(S, ch);
            const c = D.contracts[ch], reply = M.reply(S, ch), memories = M.forNeighbor(S, ch), helped = S.claimed.includes(ch);
            app.openModal(`<div class="eyebrow">${esc(c.place)} · ${esc(c.client)}</div><h2>${esc(c.name)}</h2><p>${esc(helped ? c.thanks : c.letter)}</p><div class="badge">${helped ? '✓ Ты уже помог' : ch === S.chapter ? 'Этот заказ у тебя в работе' : 'Познакомитесь дальше по истории'}</div>${reply ? `<section class="neighbor-memory"><div class="eyebrow">А ЕЩЁ Я ПОМНЮ…</div><blockquote>${esc(reply)}</blockquote></section>` : ''}${memories.length ? memoryCards(M.highlights(memories), true) : '<p class="small">Совместные воспоминания появятся после настоящих событий в мастерской.</p>'}<button id="neighborAlbum" class="secondary full">Открыть весь альбом →</button>`);
            $('neighborAlbum').onclick = album;
        }
        function day() {
            const { S } = app;
            app.openModal(`<div class="eyebrow">ДЕНЬ ${S.day} · МОЖНО ВЫДОХНУТЬ</div><h2>Вот что сделали твои решения.</h2><div class="summary-grid"><div><small>Машины сделали сами</small><strong>${S.dayStats.auto}</strong></div><div><small>Сделано руками</small><strong>${S.dayStats.manual}</strong></div><div><small>Доход от карточек</small><strong>${S.dayStats.income} ¤</strong></div><div><small>Расходы на обработку</small><strong>${S.dayStats.cost} ¤</strong></div></div><p>Ничего не пропадёт. Цех, правила, очереди и незаконченный заказ дождутся утра. В сводке — только обработка, без наград и покупок.</p><button id="nextDay" class="primary full">Новое утро →</button>`);
            $('nextDay').onclick = () => { app.closeModal(); app.act(() => E.newDay(app.S), false); };
        }
        function discoveries() {
            const s = app.main(), has = v => s.discoveries.includes(v), all = (name, n) => Array.from({ length: n }, (_, i) => name + i);
            const count = list => { const n = list.filter(has).length; return n < list.length ? ' Сделано ' + n + ' из ' + list.length + '.' : ''; };
            const entries = [
                ['Первый свободный вдох', 'Получить результат без ручного клика.', s.total.auto > 0],
                ['Две дорожки', 'Разделить фотографии и тексты.', s.claimed.includes(1)],
                ['Работать шире', 'Вторая машина действительно помогает.', s.claimed.includes(2)],
                ['Можно доверять', 'Сдать семейный архив с проверкой.', s.claimed.includes(3)],
                ['Помнить лучше', 'Перестать делать одинаковую работу.', s.claimed.includes(4)],
                ['Свободный вечер', 'Помочь всем соседям и прийти на праздник.', !!s.ending],
                ['Написано мной', 'Проверить и установить исполняемый учебный код.', has('python')],
                ['Три открытия в словах', 'Пройти все три урока кода.' + count(all('lesson-', 3)), all('lesson-', 3).every(has)],
                ['Смотрю на причину', 'Решить три головоломки.' + count(all('puzzle-', 3)), all('puzzle-', 3).every(has)],
                ['Не угадываю — измеряю', 'Выполнить условия хотя бы одного испытания.', s.discoveries.some(v => v.startsWith('lab-'))],
                ['Здесь хорошо', 'Обустрой свой двор всеми тремя украшениями.', s.decor.length === 3]
            ];
            app.openModal(`<div class="eyebrow">ТВОИ ОТКРЫТИЯ · ${entries.filter(e => e[2]).length} / ${entries.length}</div><h2>Не уровни. Понятые идеи.</h2><p>Никаких ежедневных серий и штрафов за отсутствие. Это память о том, что ты попробовал.</p><div class="discovery-grid">${entries.map(([title, text, done]) => `<article class="discovery ${done ? 'done' : ''}"><span>${done ? '✓' : '○'}</span><div><h3>${title}</h3><p>${text}</p></div></article>`).join('')}</div>`);
        }
        function ending() {
            const { S } = app, e = S.ending;
            if (!e) { toast('Праздник откроется после последнего заказа.'); return; }
            app.openModal(`<div class="ending-sky" aria-hidden="true"><span>✦</span><i>⌂</i><span>✧</span><i>⌂</i><span>✦</span></div><div class="eyebrow">ИСТОРИЯ ЗАВЕРШЕНА · МАСТЕРСКАЯ ОСТАЁТСЯ</div>
             <h2>У города появился <br><em>свободный вечер.</em></h2>
             <p>${esc(D.contracts[D.contracts.length - 1].thanks)}</p>
             <div class="summary-grid"><div><small>Машины сделали сами</small><strong>${e.automatic}</strong></div><div><small>Твоих ручных действий</small><strong>${e.manual}</strong></div><div><small>Историй завершено</small><strong>${S.claimed.length} / ${D.contracts.length}</strong></div><div><small>Машин в мастерской</small><strong>${e.machines}</strong></div></div>
             ${e.memories?.length ? `<section class="ending-memories"><div class="eyebrow">ТО, ЧТО МЫ БУДЕМ ВСПОМИНАТЬ</div>${memoryCards(M.highlights(e.memories), true)}</section>` : ''}
             <p class="small">Это итог на момент финала. Новые результаты свободной игры его не переписывают. Ты можешь продолжать, испытывать схемы и учиться коду — или спокойно закончить здесь.</p>
             <div class="buttons"><button id="visitFestival" class="primary">Выйти к соседям →</button><button id="continueFree" class="secondary">Продолжить мастерскую</button><button id="endingSave" class="secondary">Сохранить мой мир .json</button></div>
             <div class="ending-credit">ЖИВОЙ ЦЕХ · 1.1<br><small>Для aka-gst. Про решения, которые возвращают время людям.</small></div>`);
            $('modal').classList.add('ending-window');
            for (const [id, tab] of [['visitFestival', 'town'], ['continueFree', 'factory']]) $(id).onclick = () => { app.closeModal(); app.setTab(tab); app.save(); };
            $('endingSave').onclick = () => app.download('my-workshop-finished.json', app.text(app.S), 'application/json');
        }
        function settings() {
            const body = document.body.classList, rows = [
                ['prefSound', 'Звук', () => app.sound, () => { app.sound = !app.sound; app.beep(); }, ['включён', 'выключен']],
                ['prefMotion', 'Спокойные эффекты', () => body.contains('calm'), () => body.toggle('calm'), ['включены', 'выключены']],
                ['prefText', 'Крупные подписи', () => body.contains('large-text'), () => { body.toggle('large-text'); app.view.resize(); }, ['включены', 'выключены']]
            ], label = ([, name, on, , words]) => name + ': ' + words[on() ? 0 : 1];
            app.openModal(`<div class="eyebrow">СВОЙ ТЕМП · НЕТ ОБЯЗАТЕЛЬНОЙ ГОНКИ</div><h2>Как тебе удобнее?</h2><div class="settings-list">${rows.map(r => `<button class="secondary" id="${r[0]}">${label(r)}</button>`).join('')}</div><p class="small">Пауза доступна всегда. Диалоги останавливают цех. Скрытая вкладка не добывает доход и не теряет заказы. Эти настройки сохраняются отдельно от мастерской, когда браузер разрешает хранилище.</p>`);
            for (const r of rows) $(r[0]).onclick = () => { r[3](); try { localStorage.setItem('zhivoy-tsekh-preferences', JSON.stringify({ sound: app.sound, calm: body.contains('calm'), large: body.contains('large-text') })); } catch (_) { } $(r[0]).textContent = label(r); };
        }
        function menu() {
            const { S } = app, side = app.main() !== S, parts = [
                ['Посмотреть', ['menuHelp', 'Как играть'], ['menuTown', 'Соседи и мой двор'], ['menuAlbum', 'Альбом мастерской'], ['menuDiscoveries', 'Мои открытия'], S.ending && ['viewEnding', '✦ Вспомнить финал']],
                ['Попробовать', ['puzzles', 'Три маленькие головоломки'], ['menuLab', '⚗ Испытательная смена'], ['menuCode', 'Учебный Python'], ['showDemo', side ? 'Вернуться к своей мастерской' : 'Посмотреть выросшую мастерскую']],
                ['Сохранение', ['exportSave', 'Скачать сохранение'], ['importSave', 'Загрузить сохранение'], ['newGame', 'Начать новую игру', 'danger']],
                ['Ещё', ['preferences', 'Звук и подписи'], ['menuBlueprint', 'Скачать чертёж цеха'], ['exportReport', 'Скачать отчёт']]
            ];
            app.openModal(`<div class="eyebrow">ЖИВОЙ ЦЕХ · ЗАКОНЧЕННЫЙ ВЫПУСК 1.1</div><h2>Твоё место. Твои файлы.</h2>
             <div class="menu-parts">${parts.map(([name, ...rows]) => `<section class="menu-part"><h3>${name}</h3>${rows.filter(Boolean).map(([id, label, style = '']) => `<button id="${id}" class="secondary ${style}">${label}</button>`).join('')}</section>`).join('')}</div>
             <p class="small">Автосохранение ${app.storageOK ? 'доступно' : 'недоступно в этом браузере'}. Перенос на другой компьютер — JSON. Принимаются сохранения 0.6, 0.7 и 1.0. Экспорт из демонстрации или испытания сохраняет основную мастерскую, а не учебную копию.</p>`);
            const press = { menuTown: () => { app.closeModal(); app.setTab('town'); }, menuHelp: help, menuAlbum: album, menuDiscoveries: discoveries, menuCode: app.python, menuLab: app.labUI.show, puzzles: app.puzzles, preferences: settings, viewEnding: ending, importSave: () => $('importFile').click(),
                exportSave: () => app.download('pythonio-save.json', app.text(app.main()), 'application/json'),
                menuBlueprint: () => app.download('pythonio-blueprint.json', JSON.stringify(L.capture(app.S), null, 2), 'application/json'),
                exportReport: () => app.download('pythonio-run.json', JSON.stringify({ version: D.version, simulationSeconds: S.time, metrics: S.metrics, totals: S.total, chapter: S.chapter, machines: S.nodes.length - 2, links: S.links.length, progress: S.progress, discoveries: S.discoveries, memories: S.memories, ending: S.ending }, null, 2), 'application/json'),
                showDemo: () => { if (!app.labUI.mayLeave()) return; app.closeModal(); if (side) app.leavePreview(); else app.demo(); },
                newGame: () => { if (!confirm('Начать заново? Сначала скачай JSON, если мастерскую нужно оставить.')) return; app.closeModal(); app.replace(E.create()); } };
            for (const [id, fn] of Object.entries(press)) if ($(id)) $(id).onclick = fn;
        }
        async function importSave(e) {
            const file = e.target.files[0]; e.target.value = ''; if (!file) return;
            if (file.size > 2000000) { toast('Слишком большой файл сохранения.'); return; }
            try { const next = E.parseSave(await file.text()); app.closeModal(); app.replace(next); toast('Мастерская восстановлена.'); }
            catch (err) { toast('Импорт отменён. Текущая игра не изменена. ' + err.message); }
        }
        return { help, album, neighbor, day, discoveries, ending, settings, menu, importSave };
    }
    g.WorkshopBook = { mount };
})(globalThis);
