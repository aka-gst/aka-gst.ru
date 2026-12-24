/* What each machine was doing for the last 12 game seconds, and what holds it. */
(function (g, f) { if (typeof module === 'object' && module.exports)
    module.exports = f(require('./data.js'), require('./floor.js'), require('./file-rules.js'));
else
    g.WorkshopDiagnose = f(g.WorkshopData, g.WorkshopFloor, g.WorkshopFileRules); })(globalThis, function (D, floor, R) {
    'use strict';
    const { path, incoming, full } = floor;
    // Observed at the start of a fixed simulation tick, not inferred from wall-clock time.
    function sample(s, n, dt) {
        if (!n.pulse)
            n.pulse = [];
        const second = Math.floor(s.time);
        let b = n.pulse[n.pulse.length - 1];
        if (!b || b.second !== second) {
            b = { second, work: 0, blocked: 0, idle: 0 };
            n.pulse.push(b);
        }
        const state = n.active && n.active.left > 0 && !n.active.finished ? 'work' : n.active || n.queue.length ? 'blocked' : 'idle';
        b[state] += dt;
        n.pulse = n.pulse.filter(v => v.second > second - 12);
    }
    function diagnose(s) {
        return s.nodes.map(n => {
            const samples = (n.pulse || []).filter(v => v.second > Math.floor(s.time) - 12);
            const sums = samples.reduce((a, b) => ({ work: a.work + b.work, blocked: a.blocked + b.blocked, idle: a.idle + b.idle }), { work: 0, blocked: 0, idle: 0 });
            const observed = sums.work + sums.blocked + sums.idle;
            const utilization = observed >= .5 ? Math.round(sums.work / observed * 100) : null;
            const blocked = observed >= .5 ? Math.round(sums.blocked / observed * 100) : null;
            const capacity = D.machines[n.type].capacity, queued = n.queue.length + !!n.active + incoming(s, n.id);
            const connected = path(s, 'in', n.id) && path(s, n.id, 'out');
            let kind = 'idle', reason = 'Ждёт новую работу.', tip = 'Не улучшай машину только потому, что она простаивает.';
            if (!connected) {
                kind = 'disconnected';
                reason = 'Нет полного пути от «Приёма файлов» до «Готово».';
                tip = 'Проверь входящую и исходящую линии, включая соседние машины.';
            }
            else if (n.type === 'in' && s.quarantine.length && full(s)) {
                kind = 'blocked';
                reason = 'Стол возвратов полон: ' + s.quarantine.length + ' файлов. Новые не приходят.';
                tip = 'Поправь путь, по которому файлы вернулись: они поедут заново сами.';
            }
            else if (R.trouble(s, n)) {
                kind = 'blocked';
                reason = R.trouble(s, n);
                tip = 'Ускорение здесь не поможет: поправь правило или линию.';
            }
            else if (utilization !== null && utilization >= 80) {
                kind = 'busy';
                reason = 'Обрабатывает почти всё время.';
                tip = 'При растущей очереди попробуй улучшение или вторую подключённую машину.';
            }
            else if (n.active?.finished || n.status === 'Следующая машина заполнена') {
                kind = 'downstream';
                reason = 'Ждёт место дальше по цепочке.';
                tip = 'Посмотри, кто после этой машины не успевает. «Очередь» только отсрочит затор.';
            }
            else if (n.active) {
                kind = 'working';
                reason = 'Работает, запас мощности ещё есть.';
                tip = 'Сравни результат испытаний перед покупкой улучшений.';
            }
            else if (n.type === 'out') {
                reason = '«Готово» ждёт обработанную карточку.';
                tip = 'Это конец цепочки. Неподготовленное возвращается на доработку.';
            }
            return { id: n.id, type: n.type, name: D.machines[n.type].name, kind, reason, tip, utilization, blocked, observed, queued, capacity, connected };
        });
    }
    return { sample, diagnose };
});
