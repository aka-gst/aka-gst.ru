# Окно помощника центра «Орион-С»

Плавающее окно с вопросами, голосом и формой записи на страницах orion-center.ru.
Страница центра подключает один файл, `psy-widget.js`; остальное он грузит сам.

## Кто отвечает

- Кризис и границы безопасности (карта, пароль, лекарства, диагноз) — само окно, сразу.
  Такой вопрос никуда не уходит. Признаки и тексты: `router.js`, `intents.js`.
- Всё остальное — сервер, `/psy-admin/booking/api/ask`. Окно показывает его ответ как
  есть. Фактов о центре (даты, цены, часы) в этой папке нет намеренно: вторая копия
  устаревает молча. Меняются они только в базе сервера.
- Сервер упал или молчит дольше 10 секунд — «не знаю» с телефоном центра.

`content.js` — меню вопросов, `voice-bank.js` — записи голоса (номер файла закреплён за
фразой), `widget-contract.js` — порядок ответа, речь и заявка, `psy-widget-app.js` — окно.

## Проверка

```sh
node --test psy-admin/otvety-okna.test.mjs psy-admin/supportive-followup.test.mjs psy-admin/voice-clip.test.mjs psy-admin/klinika-otdelno.test.mjs
node psy-admin/test.mjs
node psy-admin/assistant-host-contract.test.mjs   # открывает невидимый браузер
```

После правки любого файла поднять метку `?v=` во всех, `psy-admin/tools/release-guard.mjs --vidzhet` это проверит.

## Выкладка

Отдельно от портфолио: `sh psy-admin/tools/vylozhit-vidzhet.sh` (план), `--go`, `--otkat`.
Сначала сервер, потом окно.
