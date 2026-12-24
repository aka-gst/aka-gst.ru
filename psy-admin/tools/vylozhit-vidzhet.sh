#!/usr/bin/env sh
# Выкладка помощника для сайта центра orion-center.ru — отдельно от портфолио.
# deploy.sh эти файлы не трогает, поэтому правка витрины не сломает сайт центра.
#
#   sh psy-admin/tools/vylozhit-vidzhet.sh                  план: что на бою и что поедет
#   sh psy-admin/tools/vylozhit-vidzhet.sh --go             копия старого, выкладка, сверка
#   sh psy-admin/tools/vylozhit-vidzhet.sh --otkat          какие копии есть
#   sh psy-admin/tools/vylozhit-vidzhet.sh --otkat <копия>  вернуть названную копию и сверить бой
set -eu
HOST="${DEPLOY_HOST-bonita}"   # пустая строка — локальная папка (так работает тест)
ROOT="${DEPLOY_ROOT:-/opt/zakriva/caddy/site}/psy-admin"
KOPII="${VIDZHET_KOPII:-/opt/zakriva/caddy/kopii-vidzheta}"
BASE="${PSY_ADMIN_LIVE_BASE:-https://aka-gst.ru}"
cd "$(dirname "$0")/.."

# Загрузчик последним: пока он прежний, страница центра берёт прежний набор. Записи голоса
# (audio/) живут только на сервере, их эта команда не трогает.
FAYLY="widget.css content.js intents.js voice-bank.js router.js widget-contract.js psy-widget-app.js psy-widget.js"
box=$(mktemp -d); trap 'rm -rf "$box"' EXIT
mkdir "$box/boy" "$box/kopiya"

stop() { echo "!! $1" >&2; exit 1; }
na_servere() { if [ -n "$HOST" ]; then ssh -o ConnectTimeout=15 -o BatchMode=yes "$HOST" "$1"; else sh -c "$1"; fi; }
metka() { sed -n 's/.*psy-widget-app\.js?v=\(psy-widget-[0-9]*-[0-9]*\).*/\1/p' "$1/psy-widget.js"; }
# Живые файлы такими, какими их получает посетитель.
zabrat_boy() {
  for f in $FAYLY; do
    if [ -z "$HOST" ]; then cp "$ROOT/$f" "$box/boy/$f"; continue; fi
    curl -fsS --retry 3 --max-time 20 -o "$box/boy/$f" "$BASE/psy-admin/$f?sverka=$(date +%s)" || stop "бой не отдал $f"
  done
}
raznica() { for f in $FAYLY; do cmp -s "$box/boy/$f" "$1/$f" || printf ' %s' "$f"; done; }
# Файлы встают на место одной командой на сервере, а не по одному через сеть: иначе посетитель,
# открывший окно в эту секунду, получил бы половину старых и половину новых.
postavit() { na_servere "set -e; cd '$1'; for f in $FAYLY; do [ -s \$f ]; done; for f in $FAYLY; do cp -p \$f '$ROOT/.'\$f.novyy; done; for f in $FAYLY; do mv -f '$ROOT/.'\$f.novyy '$ROOT/'\$f; done"; }

case "${1:-}" in
  ""|--go) ;;
  --otkat)
    [ -n "${2:-}" ] || { na_servere "cd '$KOPII' && for k in */; do [ -s \$k/widget-contract.js ] && echo \"\${k%/}\"; done; true"; echo "вернуть: sh psy-admin/tools/vylozhit-vidzhet.sh --otkat <копия>"; exit 2; }
    postavit "$KOPII/$2" || stop "копия $2 неполная или её нет, на бою ничего не тронуто"
    rsync -a "${HOST:+$HOST:}$KOPII/$2/" "$box/kopiya/"
    zabrat_boy; r=$(raznica "$box/kopiya"); [ -z "$r" ] || stop "после отката на бою другие файлы:$r"
    echo "возвращена версия $(metka "$box/boy"), бой совпадает с копией $2"; exit 0 ;;
  *) echo "неизвестный аргумент: $1" >&2; exit 2 ;;
esac

zabrat_boy
r=$(raznica .)
[ -n "$r" ] || { echo "на бою уже эта версия, $(metka .): выкладывать нечего"; exit 0; }
echo "на бою $(metka "$box/boy"), поедет $(metka .), меняются:$r"
# Живой файл — всегда одна из версий этого репозитория. Если нет, на сервере правил кто-то другой.
for f in $FAYLY; do git cat-file -e "$(git hash-object "$box/boy/$f")" 2>/dev/null || stop "на бою незнакомый $f: сначала выяснить, чья это правка"; done
[ "${1:-}" = "--go" ] || { echo "это план; выложить — с ключом --go"; exit 0; }

[ -z "$(git status --porcelain -- $FAYLY)" ] || stop "в файлах помощника есть незакоммиченное"
if [ -n "$HOST" ]; then node tools/release-guard.mjs --vidzhet --live-base "$BASE"; else node tools/release-guard.mjs --vidzhet; fi
unset NODE_TEST_CONTEXT   # с ней node молча пропускает все тесты и выходит с кодом 0
for t in nehuzhe-sayta ugroza-zhizni otvety-okna krizis-srochno demo-ne-v-tsentr supportive-followup voice-clip klinika-otdelno; do
  itog=$(VYLOZHIT_VIDZHET=1 node --test "$t.test.mjs" 2>&1) && echo "$itog" | grep -q '^ℹ pass [1-9]' || stop "проверка красная: node --test psy-admin/$t.test.mjs"
done

k="$(date +%Y%m%d-%H%M%S)-$(metka "$box/boy")"
otkat="sh psy-admin/tools/vylozhit-vidzhet.sh --otkat $k"
na_servere "set -e; mkdir -p '$KOPII/$k' '$KOPII/.novoe'; cd '$ROOT'; cp -p $FAYLY '$KOPII/$k/'"
rsync -a $FAYLY "${HOST:+$HOST:}$KOPII/.novoe/"
postavit "$KOPII/.novoe" || stop "файлы не встали на место; откат: $otkat"
zabrat_boy; r=$(raznica .); [ -z "$r" ] || stop "на бою другие файлы:$r; откат: $otkat"
echo "выложено $(metka .), бой совпадает; откат: $otkat"
