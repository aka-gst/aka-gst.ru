#!/usr/bin/env sh
# Выкладка помощника для сайта центра orion-center.ru — отдельно от портфолио.
# deploy.sh эти файлы не трогает, поэтому правка витрины не сломает сайт центра.
#
#   sh psy-admin/tools/vylozhit-vidzhet.sh            план, ничего не меняет
#   sh psy-admin/tools/vylozhit-vidzhet.sh --go       копия старого, выкладка, сверка
#   sh psy-admin/tools/vylozhit-vidzhet.sh --otkat    вернуть последнюю копию
set -eu
HOST="${DEPLOY_HOST-bonita}"   # пустая строка — локальная папка (так работает тест)
ROOT="${DEPLOY_ROOT:-/opt/zakriva/caddy/site}"
KOPII="${VIDZHET_KOPII:-/opt/zakriva/caddy/kopii-vidzheta}"
BASE="${PSY_ADMIN_LIVE_BASE:-https://aka-gst.ru}"
cd "$(dirname "$0")/.."

# Загрузчик последним: пока он старый, страница центра берёт старый набор.
MODULI="widget-contract.js content.js router.js intents.js voice-bank.js widget.css audio psy-widget-app.js"
VSE="$MODULI psy-widget.js"
na_servere() { if [ -n "$HOST" ]; then ssh -o ConnectTimeout=15 -o BatchMode=yes "$HOST" "$1"; else sh -c "$1"; fi; }
poslat() { rsync -az --omit-dir-times "$@" "${HOST:+$HOST:}$ROOT/psy-admin/"; }

case "${1:-}" in
  "") echo "== план =="; rsync -azn --itemize-changes --omit-dir-times $VSE "${HOST:+$HOST:}$ROOT/psy-admin/"; exit 0 ;;
  --go|--otkat) ;;
  *) echo "неизвестный аргумент: $1" >&2; exit 2 ;;
esac

if [ "$1" = "--otkat" ]; then
  na_servere "set -e; k=\$(ls -1d '$KOPII'/*/ | tail -1); [ -n \"\$k\" ]; cp -Rp \"\$k\". '$ROOT/psy-admin/'; echo \"возвращено из \$k\""
  exit 0
fi

[ -z "$(git status --porcelain -- $VSE)" ] || { echo "!! в файлах помощника есть незакоммиченное" >&2; exit 1; }
if [ -n "$HOST" ]; then node tools/release-guard.mjs --vidzhet --live-base "$BASE"; else node tools/release-guard.mjs --vidzhet; fi
node --test klinika-otdelno.test.mjs >/dev/null || { echo "!! проверка помощника красная: node --test psy-admin/klinika-otdelno.test.mjs" >&2; exit 1; }

k="$KOPII/$(date +%Y%m%d-%H%M%S)"
na_servere "set -e; mkdir -p '$k'; cd '$ROOT/psy-admin'; cp -Rp $VSE '$k/'"
poslat $MODULI
poslat psy-widget.js
echo "выложено, прежняя версия: $k"

[ -n "$HOST" ] || exit 0
for f in $VSE; do
  [ "$f" = audio ] && f=audio/voices/psyadmin-A.wav
  zhivoy=$(curl -fsS --retry 3 "$BASE/psy-admin/$f?sverka=$(date +%s)" | shasum -a 256 | cut -d' ' -f1)
  [ "$zhivoy" = "$(shasum -a 256 < "$f" | cut -d' ' -f1)" ] || { echo "!! на бою другой $f — откат: sh $0 --otkat" >&2; exit 1; }
done
echo "бой совпадает"
