#!/usr/bin/env sh
# Узкая выкладка: главная со вкладкой «Сергей Гостов», /vse-igry/, /orion-sait/ и их картинки.
# Едут ТОЛЬКО файлы из tools/vkladka-fayly.txt: без папок, без --delete, psy-admin запрещён.
# Полный deploy.sh отсюда пока нельзя: origin/main отстаёт от боя (technomagic, quequest).
#
#   sh tools/vylozhit-vkladku.sh            план, на бою ничего не меняет
#   sh tools/vylozhit-vkladku.sh --go       копия старого, выкладка, сверка
#   sh tools/vylozhit-vkladku.sh --otkat    вернуть прежние файлы, новые убрать в копию
set -eu
HOST="${DEPLOY_HOST-bonita}"   # пустая строка — локальная папка (проверка скрипта)
ROOT="${DEPLOY_ROOT:-/opt/zakriva/caddy/site}"
KOPIYA="${VKLADKA_KOPIYA:-/opt/zakriva/caddy/kopii-sayta/do-vkladki-20261224}"
BASE="${SITE_BASE:-https://aka-gst.ru}"
cd "$(dirname "$0")/.."
SPISOK=tools/vkladka-fayly.txt
# index.html на бою на момент подготовки (сборка 18.12).
BYLO=187f0eee0c92762d5202acd26e4b6211892c4be3e9f5ff5e45d286e5ec797f5e
SSH="ssh -o ConnectTimeout=15 -o BatchMode=yes"

stop() { echo "!! $*" >&2; exit 1; }
na_servere() { if [ -n "$HOST" ]; then $SSH "$HOST" "$1"; else sh -c "$1"; fi; }
summa() { shasum -a 256 | cut -d' ' -f1; }
na_boyu() { # сумма того, что отдаёт сайт (index.html — по адресу /)
  if [ -z "$HOST" ]; then summa < "$ROOT/$1"; return; fi
  u="$1"; case "$u" in index.html) u="" ;; */index.html) u="${u%index.html}" ;; esac
  curl -fsS --retry 3 --max-time 30 "$BASE/$u?sverka=$(date +%s)" | summa
}
psy() { na_servere "cd '$ROOT' && cat psy-admin/psy-widget.js psy-admin/psy-widget-app.js 2>/dev/null | sha256sum 2>/dev/null || cat psy-admin/psy-widget.js psy-admin/psy-widget-app.js | shasum -a 256" | cut -d' ' -f1; }
slat() { rsync -a --omit-dir-times "$@" ${HOST:+-e "$SSH"} "${HOST:+$HOST:}$ROOT/"; }

[ -s "$SPISOK" ] || stop "нет списка $SPISOK"
while IFS= read -r f; do
  case "$f" in psy-admin*|*..*|/*|'') stop "в списке запрещённый путь: '$f'" ;; esac
  [ -f "$f" ] || stop "в списке не файл: $f"
done < "$SPISOK"

case "${1:-}" in
  ""|--go) ;;
  --otkat)
    na_servere "[ -s '$KOPIYA/staroe/index.html' ]" || stop "нет копии в $KOPIYA: откат невозможен"
    tek=$(na_boyu index.html)
    [ "$tek" != "$BYLO" ] || { echo "на бою и так прежняя главная"; exit 0; }
    [ "$tek" = "$(summa < index.html)" ] || stop "на бою уже другая главная: откат остановлен, ничего не тронуто"
    psy_do=$(psy)
    # Сперва старые файлы (главная в их числе), потом новые уезжают в копию: не удаляются.
    na_servere "set -e; cp -a '$KOPIYA/staroe/.' '$ROOT/'; cd '$ROOT'; while IFS= read -r f; do if [ -f \"\$f\" ]; then mkdir -p '$KOPIYA/ubrannoe/'\"\$(dirname \"\$f\")\"; mv \"\$f\" '$KOPIYA/ubrannoe/'\"\$f\"; fi; done < '$KOPIYA/novye.txt'; rmdir orion-sait/kadry orion-sait/shrifty orion-sait vse-igry vse-media 2>/dev/null || true"
    [ "$(na_boyu index.html)" = "$BYLO" ] || stop "после отката главная не прежняя"
    [ "$(psy)" = "$psy_do" ] || echo "?? файлы помощника менялись во время отката (соседняя выкладка): проверить"
    echo "возвращена прежняя версия, бой сверен"; exit 0 ;;
  *) echo "неизвестный аргумент: $1" >&2; exit 2 ;;
esac

tek=$(na_boyu index.html); novaya=$(summa < index.html)
echo "главная на бою $tek"; echo "поедет         $novaya"
echo "== изменится на сервере =="
rsync -acni --omit-dir-times --files-from="$SPISOK" ${HOST:+-e "$SSH"} . "${HOST:+$HOST:}$ROOT/" | grep '^[<>c]' || echo "  ничего"
[ "$tek" = "$BYLO" ] || [ "$tek" = "$novaya" ] || stop "на бою другая главная, чем при подготовке: кто-то выложил после, остановлено"
[ "${1:-}" = "--go" ] || { echo "это план; выложить — с ключом --go"; exit 0; }

[ -z "$(git status --porcelain -- $(cat "$SPISOK"))" ] || stop "в выкладываемых файлах есть незакоммиченное"
psy_do=$(psy)
# Копия: то, что сейчас лежит под теми же именами; чего не было — в novye.txt. Снимается один раз.
if ! na_servere "[ -s '$KOPIYA/staroe/index.html' ]"; then
  [ "$tek" = "$BYLO" ] || stop "новая главная уже на бою, а копии прежней нет"
  na_servere "mkdir -p '$KOPIYA/staroe'; : > '$KOPIYA/novye.txt'"
  na_servere "set -e; cd '$ROOT'; while IFS= read -r f; do if [ -f \"\$f\" ]; then mkdir -p '$KOPIYA/staroe/'\"\$(dirname \"\$f\")\"; cp -p \"\$f\" '$KOPIYA/staroe/'\"\$f\"; else echo \"\$f\" >> '$KOPIYA/novye.txt'; fi; done" < "$SPISOK"
fi
na_servere "[ -s '$KOPIYA/staroe/index.html' ]" || stop "копия не снялась, выкладка остановлена"
# Главная — последней: пока она старая, новые картинки никому не мешают.
ostalnoe=$(mktemp); grep -vx 'index.html' "$SPISOK" > "$ostalnoe"
slat -c --files-from="$ostalnoe" . ; rm -f "$ostalnoe"
slat -c --relative index.html

plohie=0
while IFS= read -r f; do
  [ "$(na_boyu "$f")" = "$(summa < "$f")" ] || { echo "!! на бою не тот: $f"; plohie=$((plohie+1)); }
done < "$SPISOK"
[ "$(psy)" = "$psy_do" ] || echo "?? файлы помощника менялись во время выкладки (соседняя выкладка): проверить"
if [ -n "$HOST" ]; then
  for u in deploy.sh tools/vylozhit-vkladku.sh tools/vkladka-fayly.txt design-preview/noch-pilot/obo-mne.js data/site.json; do
    k=$(curl -s --retry 3 -o /dev/null -w '%{http_code}' "$BASE/$u")
    [ "$k" = 404 ] || { echo "!! внутренний $u отвечает $k"; plohie=$((plohie+1)); }
  done
fi
[ "$plohie" = 0 ] || stop "сверка: $plohie расхождений. Откат: sh tools/vylozhit-vkladku.sh --otkat"
echo "выложено и сверено: $(grep -c . "$SPISOK") файлов; прежние — $KOPIYA"
