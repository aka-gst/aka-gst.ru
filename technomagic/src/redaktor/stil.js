/*
 * РЕДАКТОР УРОВНЕЙ — вёрстка. Живёт здесь, а не в style.css: игроку,
 * который в редактор не заходит, её не грузить. Цвета — из :root игры
 * (style.css): --ink, --acid, --violet, --pink, --amber, --paper, --mono.
 *
 * Телефон: горизонтально — панель слева узкой колонкой, вертикально —
 * снизу. Все кнопки не меньше 44 точек (п.29б свода).
 */

export const STIL = `
.rd { position: fixed; inset: 0; z-index: 2000; display: grid; background: var(--ink);
  grid-template-columns: minmax(200px, 300px) 1fr; grid-template-rows: auto 1fr auto;
  grid-template-areas: "bar bar" "side map" "side status";
  font-family: var(--mono); color: var(--paper); -webkit-user-select: none; user-select: none;
  padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left); }
.rd * { box-sizing: border-box; }
.rd-bar { grid-area: bar; display: flex; gap: 6px; align-items: center; padding: 6px; overflow-x: auto;
  border-bottom: 1px solid #1e3a33; scrollbar-width: thin; }
.rd-side { grid-area: side; display: flex; flex-direction: column; min-height: 0; border-right: 1px solid #1e3a33; }
.rd-map { grid-area: map; position: relative; min-width: 0; min-height: 0; overflow: hidden; background: #020405;
  touch-action: none; }
.rd-map canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
.rd-status { grid-area: status; padding: 4px 8px; font-size: 12px; line-height: 1.35; min-height: 44px;
  display: flex; gap: 8px; align-items: center; flex-wrap: wrap; border-top: 1px solid #1e3a33; color: #b9d8cf; }
.rd-title { font-weight: 700; letter-spacing: .12em; color: var(--acid); padding: 0 6px; white-space: nowrap; font-size: 12px; }
.rd-btn { min-width: 44px; min-height: 44px; padding: 6px 10px; border: 1px solid #2c5a4c; background: #0b1514;
  color: var(--paper); font: 700 11px var(--mono); letter-spacing: .04em; cursor: pointer; white-space: nowrap;
  display: inline-flex; align-items: center; justify-content: center; gap: 4px; text-decoration: none; }
.rd-btn:hover, .rd-btn:focus-visible { background: #153725; outline: 2px solid var(--violet); outline-offset: 1px; }
.rd-btn[aria-pressed="true"] { background: #1c4a3a; border-color: var(--acid); color: #fff; }
.rd-btn[disabled] { opacity: .4; cursor: default; }
.rd-btn.rd-go { border-color: var(--acid); color: var(--ink); background: var(--acid); }
.rd-btn.rd-warn { border-color: var(--amber); color: var(--amber); }
.rd-sep { width: 1px; align-self: stretch; background: #1e3a33; flex: none; }
.rd-tabs { display: flex; gap: 4px; padding: 6px; flex-wrap: wrap; border-bottom: 1px solid #1e3a33; }
.rd-tabs .rd-btn { flex: 1 1 auto; padding: 6px; }
.rd-pane { flex: 1; overflow-y: auto; padding: 6px; display: flex; flex-direction: column; gap: 4px; min-height: 0; }
.rd-item { display: flex; align-items: center; gap: 8px; min-height: 44px; padding: 4px 8px; text-align: left;
  border: 1px solid #1e3a33; background: #08100f; color: var(--paper); font: 12px var(--mono); cursor: pointer; width: 100%; }
.rd-item[aria-pressed="true"] { border-color: var(--acid); background: #133126; }
.rd-sw { flex: none; width: 26px; height: 26px; border: 1px solid #ffffff33; display: inline-flex; align-items: center;
  justify-content: center; font: 700 12px var(--mono); color: #000; text-shadow: 0 0 2px #fff8; border-radius: 3px; }
.rd-sw.round { border-radius: 50%; }
.rd-field { display: flex; flex-direction: column; gap: 4px; font-size: 12px; color: #b9d8cf; }
.rd-row { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
.rd input[type=number], .rd input[type=text], .rd textarea { font: 14px var(--mono); color: var(--paper); background: #050b0c;
  border: 1px solid #2c5a4c; padding: 8px; min-height: 44px; width: 100%; -webkit-user-select: text; user-select: text; }
.rd input[type=number] { width: 80px; }
.rd textarea { min-height: 66px; resize: vertical; }
.rd-hint { font-size: 11px; color: #8fb3a8; line-height: 1.4; }
.rd-modal { position: absolute; inset: 0; background: #000b; display: flex; align-items: center; justify-content: center;
  padding: 16px; z-index: 5; }
.rd-modal[hidden] { display: none; }
.rd-card { background: #0b1514; border: 1px solid var(--amber); max-width: 560px; width: 100%; max-height: 100%;
  overflow-y: auto; padding: 14px; display: flex; flex-direction: column; gap: 10px; }
.rd-card h2 { margin: 0; font-size: 14px; color: var(--amber); letter-spacing: .08em; }
.rd-card ul { margin: 0; padding-left: 18px; display: flex; flex-direction: column; gap: 6px; font-size: 13px; line-height: 1.4; }
.rd-toast { position: absolute; left: 50%; top: 12px; transform: translateX(-50%); background: #0b1514; border: 1px solid var(--acid);
  padding: 8px 12px; font-size: 12px; z-index: 6; pointer-events: none; max-width: 90%; }
.rd-toast[hidden] { display: none; }
.rd-zoom { position: absolute; right: 8px; bottom: 8px; display: flex; gap: 6px; z-index: 2; }
@media (orientation: portrait) and (max-width: 700px) {
  .rd { grid-template-columns: 1fr; grid-template-rows: auto 1fr minmax(170px, 40%) auto;
    grid-template-areas: "bar" "map" "side" "status"; }
  .rd-side { border-right: 0; border-top: 1px solid #1e3a33; }
}
@media (max-height: 520px) and (orientation: landscape) {
  .rd { grid-template-columns: minmax(170px, 230px) 1fr; }
  .rd-bar { padding: 3px 6px; }
  .rd-status { font-size: 11px; min-height: 0; padding: 2px 8px; }
  .rd-title { display: none; }
}
`;
