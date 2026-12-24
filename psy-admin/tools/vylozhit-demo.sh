#!/usr/bin/env sh
# Демонстрация помощника не шлёт заявки в настоящий центр: часть сервера (форма записи) и часть сайта (окно).
# Нужна один раз, до большой починки, потом удалить.
#
#   sh psy-admin/tools/vylozhit-demo.sh            план: что на бою и что поедет; только GET, без входа
#   sh psy-admin/tools/vylozhit-demo.sh --go       копии старого, сервер, потом сайт, сверка
#   sh psy-admin/tools/vylozhit-demo.sh --otkat    вернуть сайт и прежний образ сервера
#
# Сервер не пересобирается из своей папки: поверх РАБОТАЮЩЕГО образа кладутся три файла.
# Так не уедет ничего другого, в том числе невыложенные ответы центра из config/.
set -eu
HOST="${DEPLOY_HOST-bonita}"   # пустая строка — локально (так проверяли, с подставным docker)
ROOT="${DEPLOY_ROOT:-/opt/zakriva/caddy/site}"
KOPIYA="${DEMO_KOPIYA:-/opt/zakriva/caddy/kopii-vidzheta/do-demo-20261224}"
BASE="${PSY_ADMIN_LIVE_BASE:-https://aka-gst.ru}"
SERVER="${DEMO_SERVER:-/Users/gst/dev/_worktrees/psy-demo-srochno-24-12}"
cd "$(dirname "$0")/../.."

SAYT_BYL=2b70336
SERVER_BYL=0369505
# Порядок важен: новый модуль берёт новые имена из контракта, загрузчик последним.
SAYT="psy-admin/widget-contract.js psy-admin/psy-widget-app.js psy-admin/psy-widget.js ysi/index.html"
SRV="server.mjs lib/security.mjs public/app.js"

stop() { echo "!! $*" >&2; exit 1; }
na_servere() { if [ -n "$HOST" ]; then ssh -o ConnectTimeout=15 -o BatchMode=yes "$HOST" "$1"; else sh -c "$1"; fi; }
poslat() { rsync -azc -e "ssh -o ConnectTimeout=15 -o BatchMode=yes" "$1" "${HOST:+$HOST:}$2"; }
summa() { shasum -a 256 | cut -d' ' -f1; }
na_boyu() {   # путь файла в репозитории сайта → сумма того, что отдаётся сейчас
  if [ -z "$HOST" ]; then summa < "$ROOT/$1"; return; fi
  u=$1; case "$u" in */index.html) u=${u%index.html} ;; esac
  curl -fsS --retry 3 --max-time 30 "$BASE/$u?sverka=$(date +%s)" | summa
}

case "${1:-}" in ""|--go|--otkat) ;; *) stop "неизвестный аргумент: $1" ;; esac
MODE="${1:-}"

kont() {   # единственный контейнер формы записи
  c=$(na_servere "docker ps -q --filter label=com.docker.compose.service=psy-admin-booking")
  [ "$(echo "$c" | grep -c .)" = 1 ] || stop "контейнеров psy-admin-booking не один: [$c]"
  echo "$c"
}
pole() { na_servere "docker inspect -f '$2' $1"; }
label() { pole "$1" "{{index .Config.Labels \"com.docker.compose.$2\"}}"; }
v_kontejnere() { na_servere "docker exec $1 sha256sum /app/v2/$2" | cut -d' ' -f1; }
podnyat() {   # $1 проект, $2 папка, $3 файлы compose через запятую
  f=$(echo "$3" | sed 's/,/ -f /g')
  na_servere "cd '$2' && docker compose -p '$1' -f $f up -d --no-build --no-deps --force-recreate psy-admin-booking"
}
zhiv() {   # ждём, пока поднимется; только GET
  i=0
  while [ $i -lt 20 ]; do
    c=$(na_servere "docker ps -q --filter label=com.docker.compose.service=psy-admin-booking")
    [ -n "$c" ] && na_servere "docker exec $c node -e \"fetch('http://127.0.0.1:4180/api/config').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))\"" 2>/dev/null && return 0
    i=$((i+1)); sleep 3
  done
  return 1
}

if [ "$MODE" = "--otkat" ]; then
  # Сайт: возвращаем только то, что выложил этот скрипт.
  if na_servere "[ -d '$KOPIYA/sayt' ]"; then
    for f in $SAYT; do
      b=$(na_boyu "$f")
      [ "$b" = "$(git show HEAD:$f | summa)" ] || [ "$b" = "$(git show $SAYT_BYL:$f | summa)" ] || stop "на бою уже другая версия $f: откат остановлен, ничего не тронуто"
    done
    for f in psy-admin/psy-widget.js psy-admin/psy-widget-app.js psy-admin/widget-contract.js ysi/index.html; do
      na_servere "set -e; [ -s '$KOPIYA/sayt/$f' ]; cp -p '$KOPIYA/sayt/$f' '$ROOT/$f.otkat'; mv '$ROOT/$f.otkat' '$ROOT/$f'"
    done
    for f in $SAYT; do [ "$(na_boyu "$f")" = "$(git show $SAYT_BYL:$f | summa)" ] || stop "после отката на бою не прежний $f"; done
    echo "сайт: прежняя версия"
  else echo "сайт: копии нет, не выкладывался"; fi
  if na_servere "[ -s '$KOPIYA/server.txt' ]"; then
    read -r IMYA STARYI NOVYI PROEKT PAPKA FAYLY <<EOF
$(na_servere "cat '$KOPIYA/server.txt'")
EOF
    c=$(kont)
    cur=$(pole "$c" '{{.Image}}')
    [ "$cur" = "$NOVYI" ] || [ "$cur" = "$STARYI" ] || stop "на сервере уже другой образ ($cur): откат сервера остановлен"
    na_servere "docker tag '$STARYI' '$IMYA'"
    podnyat "$PROEKT" "$PAPKA" "$FAYLY"
    zhiv || stop "сервер после отката не отвечает"
    na_servere "if [ -d '$KOPIYA/ishodniki' ]; then cp -Rp '$KOPIYA/ishodniki/.' '$PAPKA/'; fi"
    echo "сервер: прежний образ"
  else echo "сервер: записи о выкладке нет"; fi
  exit 0
fi

# ── план: только GET ──
echo "сайт (основа $SAYT_BYL → $(git rev-parse --short HEAD)):"
for f in $SAYT; do
  b=$(na_boyu "$f"); byl=$(git show $SAYT_BYL:$f | summa); nov=$(summa < "$f")
  case "$b" in "$byl") s="на бою основа, поедет новая" ;; "$nov") s="уже новая" ;; *) stop "$f: на бою не $SAYT_BYL и не новая — остановлено" ;; esac
  echo "  $f: $s"
done
if [ -n "$HOST" ]; then
  b=$(curl -fsS --retry 3 --max-time 30 "$BASE/psy-admin/booking/app.js" | summa)
else b=$(git -C "$SERVER" show $SERVER_BYL:public/app.js | summa); fi
case "$b" in
  "$(git -C "$SERVER" show $SERVER_BYL:public/app.js | summa)") echo "форма записи: public/app.js на бою как в $SERVER_BYL" ;;
  "$(summa < "$SERVER/public/app.js")") echo "форма записи: public/app.js уже новый" ;;
  *) stop "public/app.js на бою неизвестный — остановлено" ;;
esac
echo "сервер: поверх работающего образа $SRV из $(git -C "$SERVER" rev-parse --short HEAD); server.mjs и security.mjs без входа не видны, сверятся при --go до любых изменений"
[ "$MODE" = "--go" ] || { echo "это план; выложить — с ключом --go"; exit 0; }

[ -z "$(git status --porcelain -- $SAYT)" ] || stop "в файлах сайта есть незакоммиченное"
[ -z "$(git -C "$SERVER" status --porcelain -- $SRV)" ] || stop "в файлах сервера есть незакоммиченное"
echo "проверки (при загруженном Маке до нескольких минут)…"
node --test --test-force-exit psy-admin/demo-ne-v-tsentr.test.mjs >/dev/null 2>&1 || stop "красная: node --test psy-admin/demo-ne-v-tsentr.test.mjs"
(cd "$SERVER" && node --test --test-force-exit test/vitrina-ne-sozdayot-zayavok.test.mjs >/dev/null 2>&1) || stop "красная проверка сервера"

# ── сервер ──
c=$(kont); novoe=0; staroe=0
for f in $SRV; do
  h=$(v_kontejnere "$c" "$f")
  if [ "$h" = "$(summa < "$SERVER/$f")" ]; then novoe=$((novoe+1))
  elif git -C "$SERVER" cat-file -e "$SERVER_BYL:$f" && [ "$h" = "$(git -C "$SERVER" show $SERVER_BYL:$f | summa)" ]; then staroe=$((staroe+1))
  else stop "в работающем сервере $f не из $SERVER_BYL: ничего не тронуто, сверить руками"; fi
done
if [ "$novoe" = 3 ]; then echo "сервер: уже новый"
else
  [ "$staroe" = 3 ] || stop "сервер в смешанном состоянии: ничего не тронуто"
  IMYA=$(pole "$c" '{{.Config.Image}}'); STARYI=$(pole "$c" '{{.Image}}')
  PROEKT=$(label "$c" project); PAPKA=$(label "$c" project.working_dir); FAYLY=$(label "$c" project.config_files)
  na_servere "set -e; mkdir -p '$KOPIYA/sborka/lib' '$KOPIYA/sborka/public'; docker tag '$STARYI' psy-admin-booking:do-demo-20261224"
  for f in $SRV; do poslat "$SERVER/$f" "$KOPIYA/sborka/$f"; done
  na_servere "set -e; cd '$KOPIYA/sborka'
    printf 'FROM psy-admin-booking:do-demo-20261224\nCOPY server.mjs /app/v2/server.mjs\nCOPY lib/security.mjs /app/v2/lib/security.mjs\nCOPY public/app.js /app/v2/public/app.js\n' > Dockerfile
    docker build -q -t psy-admin-booking:demo-20261224 . >/dev/null"
  NOVYI=$(na_servere "docker image inspect -f '{{.Id}}' psy-admin-booking:demo-20261224")
  na_servere "echo '$IMYA $STARYI $NOVYI $PROEKT $PAPKA $FAYLY' > '$KOPIYA/server.txt'; docker tag '$NOVYI' '$IMYA'"
  podnyat "$PROEKT" "$PAPKA" "$FAYLY"
  zhiv || stop "сервер не отвечает. Откат: sh psy-admin/tools/vylozhit-demo.sh --otkat"
  c=$(kont)
  for f in $SRV; do [ "$(v_kontejnere "$c" "$f")" = "$(summa < "$SERVER/$f")" ] || stop "в новом контейнере не тот $f. Откат: --otkat"; done
  echo "сервер выложен и сверен"
  # Исходники на сервере: иначе следующая обычная сборка вернёт дыру.
  if [ "$(na_servere "cd '$PAPKA' 2>/dev/null && sha256sum $SRV | cut -d' ' -f1 | tr '\n' ' '" || true)" = "$(for f in $SRV; do git -C "$SERVER" show $SERVER_BYL:$f | summa; done | tr '\n' ' ')" ]; then
    for f in $SRV; do na_servere "mkdir -p '$KOPIYA/ishodniki/$(dirname "$f")'; cp -p '$PAPKA/$f' '$KOPIYA/ishodniki/$f'"; poslat "$SERVER/$f" "$PAPKA/$f"; done
    echo "исходники сервера обновлены"
  else echo "?? исходники в $PAPKA не совпали с $SERVER_BYL и не тронуты: следующая сборка из них может вернуть старое"; fi
fi

# ── сайт ──
na_servere "set -e; mkdir -p '$KOPIYA/sayt/psy-admin' '$KOPIYA/sayt/ysi'; cd '$ROOT'; for f in $SAYT; do [ -s '$KOPIYA/sayt/'\$f ] || cp -p \$f '$KOPIYA/sayt/'\$f; done"
for f in $SAYT; do
  poslat "$f" "$ROOT/$f"
  [ "$(na_boyu "$f")" = "$(summa < "$f")" ] || stop "на бою не тот $f. Откат: sh psy-admin/tools/vylozhit-demo.sh --otkat"
done
echo "выложено, бой совпадает; прежнее: $KOPIYA"
echo "!! до слияния ветки в main полный deploy.sh сайта вернёт старое окно"
