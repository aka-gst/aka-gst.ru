#!/usr/bin/env sh
# Срочная выкладка: 112 в окне помощника центра. Меняются два файла, остальное на бою не трогаем.
# Нужна один раз, до большой починки (её команда — vylozhit-vidzhet.sh), потом удалить.
#
#   sh psy-admin/tools/vylozhit-krizis.sh            план: что на бою и что поедет, ничего не меняет
#   sh psy-admin/tools/vylozhit-krizis.sh --go       копия старого, выкладка, сверка
#   sh psy-admin/tools/vylozhit-krizis.sh --otkat    вернуть прежние два файла; если на бою уже
#                                                    другая версия — ничего не трогает
set -eu
HOST="${DEPLOY_HOST-bonita}"   # пустая строка — локальная папка (так проверяли)
ROOT="${DEPLOY_ROOT:-/opt/zakriva/caddy/site}/psy-admin"
KOPIYA="${KRIZIS_KOPIYA:-/opt/zakriva/caddy/kopii-vidzheta/do-krizisa-20261224}"
BASE="${PSY_ADMIN_LIVE_BASE:-https://aka-gst.ru}"
cd "$(dirname "$0")/.."

# Поверх этой живой версии (origin/main 0b9d3be) починка собрана и проверена.
BYLO_APP=5b8462565ed7ae3e05a47fd971c1665bf37dd40fae97b66953bd7dd3ebe38efb
BYLO_LOADER=$(git show 0b9d3be:psy-admin/psy-widget.js | shasum -a 256 | cut -d' ' -f1)
# Первый заход срочной починки (629b37a): если его успели выложить, едем поверх него.
PERV_APP=$(git show 629b37a:psy-admin/psy-widget-app.js | shasum -a 256 | cut -d' ' -f1)
PERV_LOADER=$(git show 629b37a:psy-admin/psy-widget.js | shasum -a 256 | cut -d' ' -f1)

na_servere() { if [ -n "$HOST" ]; then ssh -o ConnectTimeout=15 -o BatchMode=yes "$HOST" "$1"; else sh -c "$1"; fi; }
poslat() { rsync -azc -e "ssh -o ConnectTimeout=15 -o BatchMode=yes" "$1" "${HOST:+$HOST:}$ROOT/"; }
summa() { shasum -a 256 < "$1" | cut -d' ' -f1; }
na_boyu() {
  if [ -z "$HOST" ]; then summa "$ROOT/$1"; return; fi
  curl -fsS --retry 3 --max-time 20 "$BASE/psy-admin/$1?sverka=$(date +%s)" | shasum -a 256 | cut -d' ' -f1
}
sverit() { [ "$(na_boyu "$1")" = "$2" ] || { echo "!! на бою не тот $1. Откат: sh psy-admin/tools/vylozhit-krizis.sh --otkat" >&2; exit 1; }; }

case "${1:-}" in
  ""|--go) ;;
  --otkat)
    # Откатываем только то, что выложил этот скрипт: поверх большой починки старые файлы
    # легли бы к её новым соседям, и кризисные ответы пропали бы.
    app=$(na_boyu psy-widget-app.js); loader=$(na_boyu psy-widget.js)
    [ "$app$loader" != "$BYLO_APP$BYLO_LOADER" ] || { echo "на бою и так прежняя версия"; exit 0; }
    svoi=$(na_servere "cat '$KOPIYA/vylozheno' 2>/dev/null" || true)   # строка: модуль загрузчик
    # Первый заход записи не оставлял.
    case "$svoi" in *" "*) ;; *) svoi="$PERV_APP $PERV_LOADER" ;; esac
    # Годятся и половинчатые состояния: выкладка или откат могли оборваться между файлами.
    { [ "$app" = "${svoi% *}" ] || [ "$app" = "$BYLO_APP" ]; } && { [ "$loader" = "${svoi#* }" ] || [ "$loader" = "$BYLO_LOADER" ]; } \
      || { echo "!! на бою уже другая версия (модуль $app), не та, что выложил этот скрипт: откат остановлен, ничего не тронуто" >&2; exit 1; }
    # Обратный порядок: сперва загрузчик, потом модуль. Сначала убеждаемся, что копия цела.
    na_servere "set -e; cd '$KOPIYA'; [ -s psy-widget.js ]; [ -s psy-widget-app.js ]; for f in psy-widget.js psy-widget-app.js; do cp -p \$f '$ROOT/.'\$f.otkat; mv '$ROOT/.'\$f.otkat '$ROOT/'\$f; done"
    sverit psy-widget.js "$BYLO_LOADER"; sverit psy-widget-app.js "$BYLO_APP"
    echo "возвращена прежняя версия, бой сверен"; exit 0 ;;
  *) echo "неизвестный аргумент: $1" >&2; exit 2 ;;
esac

app=$(na_boyu psy-widget-app.js); loader=$(na_boyu psy-widget.js)
echo "на бою   модуль $app, загрузчик $loader"
NOVY_APP=$(summa psy-widget-app.js); NOVY_LOADER=$(summa psy-widget.js)
echo "поедет   модуль $NOVY_APP, загрузчик $NOVY_LOADER"
[ "$app$loader" != "$NOVY_APP$NOVY_LOADER" ] || { echo "уже выложено, бой совпадает"; exit 0; }
# Прошлый запуск мог оборваться после модуля: тогда копия уже снята, довозим загрузчик.
case "$app$loader" in
  "$BYLO_APP$BYLO_LOADER"|"$NOVY_APP$BYLO_LOADER"|"$PERV_APP$PERV_LOADER"|"$PERV_APP$BYLO_LOADER"|"$NOVY_APP$PERV_LOADER") ;;
  *) echo "!! на бою не та версия, поверх которой сделана починка: остановлено" >&2; exit 1 ;;
esac
[ "${1:-}" = "--go" ] || { echo "это план; выложить — с ключом --go"; exit 0; }

[ -z "$(git status --porcelain -- psy-widget-app.js psy-widget.js)" ] || { echo "!! в файлах помощника есть незакоммиченное" >&2; exit 1; }
node --test krizis-srochno.test.mjs >/dev/null 2>&1 || { echo "!! проверка красная: node --test psy-admin/krizis-srochno.test.mjs" >&2; exit 1; }

[ "$app" != "$BYLO_APP" ] || na_servere "set -e; mkdir -p '$KOPIYA'; cd '$ROOT'; cp -p psy-widget-app.js psy-widget.js '$KOPIYA/'"
na_servere "[ -s '$KOPIYA/psy-widget-app.js' ] && [ -s '$KOPIYA/psy-widget.js' ]" || { echo "!! нет копии прежней версии в $KOPIYA: выкладка остановлена" >&2; exit 1; }
na_servere "echo '$NOVY_APP $NOVY_LOADER' > '$KOPIYA/vylozheno'"
# Модуль первым, загрузчик последним. Обрыв между ними безопасен: прежний загрузчик
# открывает новый модуль, остальные файлы у обеих версий одни и те же.
poslat psy-widget-app.js
sverit psy-widget-app.js "$NOVY_APP"
poslat psy-widget.js
sverit psy-widget.js "$NOVY_LOADER"
echo "выложено, бой совпадает; прежняя версия: $KOPIYA"
