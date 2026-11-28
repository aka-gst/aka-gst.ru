#!/bin/sh
# Выкладка файлов в ОБЩИЙ каталог сайта (assets/, fonts/, корень) без тихой перезаписи чужого.
#
# Заведено 28.11.2026: rsync ассетов для превью «Аркадного зала» перезаписал на бою
# assets/shots/allure-gateway.png версией из репо — на сервере лежал другой файл,
# копии не было, вернуть побайтно стало нельзя (свод п.24, «перед перезаписью — смотреть цель»).
#
#   sh tools/vylozhit-v-obshchee.sh <список-путей.txt>            сухой прогон: что новое, что перезапишется
#   sh tools/vylozhit-v-obshchee.sh <список-путей.txt> --go       новые — залить; перезаписываемые — НЕТ (стоп)
#   sh tools/vylozhit-v-obshchee.sh <список-путей.txt> --go --perezapisat
#                                                                 перезаписываемые сперва копируются в kopii-vykladki
# Список — пути от корня репо (assets/shots/x.jpg), по одному в строке.
set -eu
SPISOK="${1:?нужен файл со списком путей}"
GO=no; PERE=no
for a in "$@"; do case "$a" in --go) GO=yes ;; --perezapisat) PERE=yes ;; esac; done
cd "$(dirname "$0")/.."
DEST="bonita:/opt/zakriva/caddy/site/"
IZM=$(mktemp); NOV=$(mktemp)
SUHO=$(mktemp)
# Сухой прогон отдельно от разбора: rsync, который не смог (нет файла, сеть), обязан остановить выкладку,
# а не дать «новых 0, перезапишется 0» (28.11: так и было — конвейер глотал код ошибки).
rsync -rcn -i --files-from="$SPISOK" . "$DEST" > "$SUHO" || { echo "СТОП: сухой прогон rsync упал — список или сеть" >&2; rm -f "$SUHO"; exit 1; }
awk '/^<f\+\+\+\+\+\+\+/ {print $2 > "'"$NOV"'"; next} /^<f/ {print $2 > "'"$IZM"'"}' "$SUHO"; rm -f "$SUHO"
echo "новых: $(wc -l < "$NOV" | tr -d ' ')   перезапишется: $(wc -l < "$IZM" | tr -d ' ')"
[ -s "$IZM" ] && sed 's/^/  перезапишется: /' "$IZM"
[ "$GO" = yes ] || { echo "сухой прогон"; rm -f "$IZM" "$NOV"; exit 0; }
if [ -s "$IZM" ]; then
  [ "$PERE" = yes ] || { echo "СТОП: есть перезаписываемые файлы — посмотри их и запусти с --perezapisat" >&2; rm -f "$IZM" "$NOV"; exit 1; }
  T=$(date -u +%Y%m%dT%H%M%SZ)
  # shellcheck disable=SC2046
  ssh bonita "cd /opt/zakriva/caddy/site && tar -czf /opt/zakriva/kopii-vykladki/obshchee-$T.tgz $(tr '\n' ' ' < "$IZM")" \
    || { echo "копия не снялась — ничего не выкладываю" >&2; exit 1; }
  echo "копия перезаписываемых: kopii-vykladki/obshchee-$T.tgz"
fi
rsync -rc --files-from="$SPISOK" . "$DEST"
echo "залито"
rm -f "$IZM" "$NOV"
