#!/usr/bin/env sh
# Демонстрация помощника не шлёт заявки в настоящий центр: сервер (форма записи), сайт (окно),
# копия окна в /orion3/ (один router.js) и плашка на семи страницах /psy-admin/ (их нет в git).
# Нужна один раз, до большой починки, потом удалить.
#
#   sh psy-admin/tools/vylozhit-demo.sh                 план: что на бою и что поедет; только GET, без входа
#   sh psy-admin/tools/vylozhit-demo.sh --go            копии старого, сервер, сайт, orion3, плашка, сверка
#   sh psy-admin/tools/vylozhit-demo.sh --otkat         план отката: только GET, ничего не меняет
#   sh psy-admin/tools/vylozhit-demo.sh --otkat --go    вернуть прежний образ сервера, потом сайт, orion3 и плашку
#
# Форма после --go не ответила за 60 секунд — скрипт сам делает тот же откат.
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

SAYT_BYL=e1ad7eb
SERVER_BYL=0369505
# Порядок важен: новый модуль берёт новые имена из контракта, загрузчик последним.
SAYT="psy-admin/router.js psy-admin/widget-contract.js psy-admin/psy-widget-app.js psy-admin/psy-widget.js ysi/index.html"
SRV="server.mjs lib/security.mjs public/app.js"
# /orion3/ — отдельный контейнер со своей копией окна; из всей копии меняется только router.js.
O3=orion3/psy-admin/router.js
O3_NOVYI=psy-admin/router.js
# Плашка на страницах показа: правится одна фраза прямо на сервере.
STRANICY="psy-admin/index.html psy-admin/consultation/index.html psy-admin/programs/index.html psy-admin/psycluborion/index.html psy-admin/pweducation/index.html psy-admin/schedule/index.html psy-admin/services/index.html"
PLASHKA_BYLA="Заявки поступают в тестовую панель"
PLASHKA_STALA="Это показ: заявки никуда не отправляются"

stop() { echo "!! $*" >&2; exit 1; }
na_servere() { if [ -n "$HOST" ]; then ssh -o ConnectTimeout=15 -o BatchMode=yes "$HOST" "$1"; else sh -c "$1"; fi; }
poslat() { rsync -azc -e "ssh -o ConnectTimeout=15 -o BatchMode=yes" "$1" "${HOST:+$HOST:}$2"; }
summa() { shasum -a 256 | cut -d' ' -f1; }
na_boyu() {   # путь файла в репозитории сайта → сумма того, что отдаётся сейчас
  if [ -z "$HOST" ]; then summa < "$ROOT/$1"; return; fi
  u=$1; case "$u" in */index.html) u=${u%index.html} ;; esac
  curl -fsS --retry 3 --max-time 30 "$BASE/$u?sverka=$(date +%s)" | summa
}

case "$*" in ""|--go|--otkat|"--otkat --go") ;; *) stop "неизвестные аргументы: $*" ;; esac
MODE="${1:-}"
PUSK=0; [ "$*" = "--otkat --go" ] && PUSK=1

stranica_na_boyu() {   # содержимое страницы, как отдаётся сейчас
  if [ -z "$HOST" ]; then cat "$ROOT/$1"; return; fi
  curl -fsS --retry 3 --max-time 60 "$BASE/${1%index.html}?sverka=$(date +%s)"
}
plashka() {   # byla | stala; иначе стоп
  t=$(stranica_na_boyu "$1") || stop "не открылась $1"
  b=$(printf '%s' "$t" | grep -o "$PLASHKA_BYLA" | wc -l | tr -d ' ')
  s=$(printf '%s' "$t" | grep -o "$PLASHKA_STALA" | wc -l | tr -d ' ')
  case "$b:$s" in 1:0) echo byla ;; 0:1) echo stala ;; *) stop "$1: плашка не найдена ровно один раз (старых $b, новых $s) — остановлено" ;; esac
}
zamenit() {   # $1 страница, $2 что, $3 на что — на сервере, права файла сохраняются
  na_servere "set -e; cd '$ROOT'; sed 's/$2/$3/' '$1' > '$1.novyi'; [ -s '$1.novyi' ]; cat '$1.novyi' > '$1'; rm '$1.novyi'"
}
o3_sostoyanie() {
  b=$(na_boyu "$O3")
  case "$b" in
    "$(git show $SAYT_BYL:$O3_NOVYI | summa)") echo byl ;;
    "$(summa < "$O3_NOVYI")") echo novyi ;;
    *) stop "$O3: на бою неизвестная версия — остановлено" ;;
  esac
}
o3_put() {   # где лежит router.js копии: путь на сервере (подключённая папка) или внутри контейнера
  O3C=$(na_servere "{ docker ps -q --filter name='^orion3\$'; docker ps -q --filter label=com.docker.compose.service=orion3; } | sort -u")
  [ "$(echo "$O3C" | grep -c .)" = 1 ] || stop "контейнер orion3 не найден ровно один: [$O3C]"
  O3V=$(na_servere "docker exec $O3C find / -type f -path '*/site/widget/router.js' -not -path '/proc/*' 2>/dev/null || true")
  [ "$(echo "$O3V" | grep -c .)" = 1 ] || stop "в orion3 файл site/widget/router.js не один: [$O3V]"
  O3H=$(na_servere "docker inspect -f '{{range .Mounts}}{{println .Source .Destination}}{{end}}' $O3C" |
    awk -v p="$O3V" 'NF==2 && index(p, $2 "/")==1 && length($2)>n { n=length($2); h=$1 substr(p, n+1) } END { print h }')
}
o3_polozhit() {   # $1 локальный файл
  if [ -n "$O3H" ]; then poslat "$1" "$O3H"
  else
    poslat "$1" "$KOPIYA/orion3/router.kladu.js"
    na_servere "docker cp '$KOPIYA/orion3/router.kladu.js' '$O3C:$O3V'"
    echo "?? orion3: файл положен внутрь контейнера; пересоздание контейнера вернёт старый"
  fi
}

kont() {   # единственный контейнер формы записи
  c=$(na_servere "docker ps -q --filter label=com.docker.compose.service=psy-admin-booking")
  [ "$(echo "$c" | grep -c .)" = 1 ] || stop "контейнеров psy-admin-booking не один: [$c]"
  echo "$c"
}
pole() { na_servere "docker inspect -f '$2' $1"; }
label() { pole "$1" "{{index .Config.Labels \"com.docker.compose.$2\"}}"; }
v_kontejnere() { na_servere "docker exec $1 sha256sum /app/v2/$2" | cut -d' ' -f1; }
sveren() {   # в работающем контейнере ровно новые файлы
  c=$(na_servere "docker ps -q --filter label=com.docker.compose.service=psy-admin-booking") || return 1
  for f in $SRV; do [ "$(v_kontejnere "$c" "$f")" = "$(summa < "$SERVER/$f")" ] || return 1; done
}
podnyat() {   # $1 проект, $2 папка, $3 файлы compose через запятую
  f=$(echo "$3" | sed 's/,/ -f /g')
  na_servere "cd '$2' && docker compose -p '$1' -f $f up -d --no-build --no-deps --force-recreate psy-admin-booking"
}
zhiv() {   # ждём, пока поднимется, не дольше 60 секунд; только GET
  konec=$(($(date +%s)+60))
  while :; do
    c=$(na_servere "docker ps -q --filter label=com.docker.compose.service=psy-admin-booking") || c=""
    [ -n "$c" ] && na_servere "docker exec $c node -e \"fetch('http://127.0.0.1:4180/api/config',{signal:AbortSignal.timeout(5000)}).then(r=>process.exit(r.ok?0:1),()=>process.exit(1))\"" 2>/dev/null && return 0
    [ "$(date +%s)" -lt "$konec" ] || return 1
    sleep 3
  done
}

# ── откат ──
otkat_server() {   # контейнер может не работать: всё нужное записано в server.txt
  if ! na_servere "[ -s '$KOPIYA/server.txt' ]"; then
    na_servere true || stop "сервер недоступен"
    echo "сервер: записи о выкладке нет"; return 0
  fi
  z=$(na_servere "cat '$KOPIYA/server.txt'")
  read -r IMYA STARYI NOVYI PROEKT PAPKA FAYLY <<EOF
$z
EOF
  [ -n "$FAYLY" ] || stop "запись $KOPIYA/server.txt неполная"
  # Чужой образ (кто-то выложил после нас) не затираем: смотрим и работающее, и то, что висит на имени.
  for c in $(na_servere "docker ps -q --filter label=com.docker.compose.service=psy-admin-booking"); do
    cur=$(pole "$c" '{{.Image}}')
    [ "$cur" = "$NOVYI" ] || [ "$cur" = "$STARYI" ] || stop "на сервере уже другой образ ($cur): откат сервера остановлен"
  done
  cur=$(na_servere "docker image inspect -f '{{.Id}}' '$IMYA' 2>/dev/null || true")
  case "$cur" in ""|"$NOVYI"|"$STARYI") ;; *) stop "на имени $IMYA уже другой образ ($cur): откат сервера остановлен" ;; esac
  na_servere "docker tag '$STARYI' '$IMYA'"
  na_servere "if [ -d '$KOPIYA/ishodniki' ]; then cp -Rp '$KOPIYA/ishodniki/.' '$PAPKA/'; fi"
  podnyat "$PROEKT" "$PAPKA" "$FAYLY"
  zhiv || stop "сервер после отката не отвечает"
  echo "сервер: прежний образ"
}
otkat_sayt() {
  if ! na_servere "[ -d '$KOPIYA/sayt' ]"; then
    na_servere true || stop "сервер недоступен"
    echo "сайт: копии нет, не выкладывался"; return 0
  fi
  # Сначала все файлы проверяются, потом меняются: чужая версия на бою не затирается.
  for f in $SAYT; do
    b=$(na_boyu "$f")
    case "$b" in "$(git show $SAYT_BYL:$f | summa)"|"$(git show HEAD:$f | summa)") ;; *) stop "на бою уже другая версия $f: сайт не тронут" ;; esac
  done
  # Обратный порядок: загрузчик первым, router последним.
  for f in $(echo $SAYT | tr ' ' '\n' | sed '1!G;h;$!d'); do
    [ "$(na_boyu "$f")" = "$(git show $SAYT_BYL:$f | summa)" ] && continue
    na_servere "set -e; [ -s '$KOPIYA/sayt/$f' ]; cp -p '$KOPIYA/sayt/$f' '$ROOT/$f.otkat'; mv '$ROOT/$f.otkat' '$ROOT/$f'"
  done
  for f in $SAYT; do [ "$(na_boyu "$f")" = "$(git show $SAYT_BYL:$f | summa)" ] || stop "после отката на бою не прежний $f"; done
  echo "сайт: прежняя версия"
}
otkat_o3() {
  O3S=$(o3_sostoyanie)
  [ "$O3S" = novyi ] || { echo "orion3: уже прежний"; return 0; }
  o3_put
  na_servere "[ -s '$KOPIYA/orion3/router.js' ]" || stop "копии router.js для orion3 нет"
  if [ -n "$O3H" ]; then na_servere "cp '$KOPIYA/orion3/router.js' '$O3H'"; else na_servere "docker cp '$KOPIYA/orion3/router.js' '$O3C:$O3V'"; fi
  [ "$(o3_sostoyanie)" = byl ] || stop "после отката в orion3 не прежний router.js"
  echo "orion3: прежний router.js"
}
otkat_stranicu() {
  PS=$(plashka "$1")
  [ "$PS" = byla ] && return 0
  zamenit "$1" "$PLASHKA_STALA" "$PLASHKA_BYLA"
  [ "$(plashka "$1")" = byla ] || stop "плашка не вернулась: $1"
}
chast() {   # $1 название, дальше команда; беда в одной части не мешает остальным
  n=$1; shift
  set +e; ( set -e; "$@" ); rc=$?; set -e
  [ $rc = 0 ] || BEDY="$BEDY [$n]"
}
otkat_vsyo() {   # сервер первым. Вызывать не из if и не через ||, иначе set -e внутри молчит
  BEDY=""
  chast "сервер" otkat_server
  chast "сайт" otkat_sayt
  chast "orion3" otkat_o3
  for p in $STRANICY; do chast "плашка $p" otkat_stranicu "$p"; done
  [ -z "$BEDY" ] || { echo "!! НЕ ВЕРНУЛОСЬ:$BEDY — повторить: sh psy-admin/tools/vylozhit-demo.sh --otkat --go" >&2; return 1; }
}
avto_otkat() {   # $1 что случилось
  echo "!!!! $1 — САМ ВОЗВРАЩАЮ ПРЕЖНЕЕ" >&2
  set +e; otkat_vsyo; rc=$?; set -e
  if [ $rc = 0 ]; then echo "!!!! ВЕРНУЛ ПРЕЖНЕЕ: выкладка НЕ состоялась, форма работает на старом образе" >&2
  else echo "!!!! ОТКАТ НЕ ДОШЁЛ ДО КОНЦА: проверить руками, копии в $KOPIYA" >&2; fi
  exit 1
}

if [ "$PUSK" = 1 ]; then
  set +e; otkat_vsyo; rc=$?; set -e
  [ $rc = 0 ] && echo "откат выполнен, прежнее на месте"
  exit $rc
fi

if [ "$MODE" = "--otkat" ]; then   # план отката: только GET
  echo "откат (сайт → $SAYT_BYL):"
  echo "сервер (первым): прежний образ вернётся по записи $KOPIYA/server.txt (без входа её не видно)"
  for f in $SAYT; do
    b=$(na_boyu "$f")
    case "$b" in
      "$(git show $SAYT_BYL:$f | summa)") echo "  $f: уже прежняя" ;;
      "$(git show HEAD:$f | summa)") echo "  $f: на бою новая, вернётся прежняя" ;;
      *) stop "на бою уже другая версия $f: сайт откат не тронет" ;;
    esac
  done
  O3S=$(o3_sostoyanie); echo "  $O3: $([ "$O3S" = novyi ] && echo "на бою новый, вернётся прежний" || echo "уже прежний")"
  for p in $STRANICY; do
    PS=$(plashka "$p"); echo "  $p: плашка $([ "$PS" = stala ] && echo "новая, вернётся прежняя" || echo "уже прежняя")"
  done
  echo "это план отката, ничего не тронуто; выполнить — --otkat --go"; exit 0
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
O3S=$(o3_sostoyanie); echo "  $O3: $([ "$O3S" = byl ] && echo "на бою старый, поедет новый (ссылка на форму остаётся внутри /orion3/)" || echo "уже новый")"
for p in $STRANICY; do
  PS=$(plashka "$p"); echo "  $p: плашка $([ "$PS" = byla ] && echo "старая, заменится" || echo "уже новая")"
done
echo "сервер: поверх работающего образа $SRV из $(git -C "$SERVER" rev-parse --short HEAD); server.mjs и security.mjs без входа не видны, сверятся при --go до любых изменений"
[ "$MODE" = "--go" ] || { echo "это план; выложить — с ключом --go"; exit 0; }

[ -z "$(git status --porcelain -- $SAYT)" ] || stop "в файлах сайта есть незакоммиченное"
[ -z "$(git -C "$SERVER" status --porcelain -- $SRV)" ] || stop "в файлах сервера есть незакоммиченное"
echo "проверки (при загруженном Маке до нескольких минут)…"
node --test --test-force-exit psy-admin/demo-ne-v-tsentr.test.mjs >/dev/null 2>&1 || stop "красная: node --test psy-admin/demo-ne-v-tsentr.test.mjs"
(cd "$SERVER" && node --test --test-force-exit test/vitrina-ne-sozdayot-zayavok.test.mjs >/dev/null 2>&1) || stop "красная проверка сервера"

# orion3 осматривается до любых изменений: не нашёлся — ничего не тронуто.
[ "$O3S" = novyi ] || o3_put

# ── сервер ──
c=$(kont); novoe=0; staroe=0
for f in $SRV; do
  h=$(v_kontejnere "$c" "$f")
  if [ "$h" = "$(summa < "$SERVER/$f")" ]; then novoe=$((novoe+1))
  elif git -C "$SERVER" cat-file -e "$SERVER_BYL:$f" && [ "$h" = "$(git -C "$SERVER" show $SERVER_BYL:$f | summa)" ]; then staroe=$((staroe+1))
  else stop "в работающем сервере $f не из $SERVER_BYL: ничего не тронуто, сверить руками"; fi
done
if [ "$novoe" = 3 ]; then
  zhiv || avto_otkat "форма не отвечает здоровьем 60 секунд"
  echo "сервер: уже новый, отвечает"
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
  if podnyat "$PROEKT" "$PAPKA" "$FAYLY" && zhiv && sveren; then :
  else avto_otkat "новый контейнер формы не поднялся, не ответил за 60 секунд или в нём не те файлы"; fi
  echo "сервер выложен и сверен"
  # Исходники на сервере: иначе следующая обычная сборка вернёт дыру.
  if [ "$(na_servere "cd '$PAPKA' 2>/dev/null && sha256sum $SRV | cut -d' ' -f1 | tr '\n' ' '" || true)" = "$(for f in $SRV; do git -C "$SERVER" show $SERVER_BYL:$f | summa; done | tr '\n' ' ')" ]; then
    for f in $SRV; do na_servere "mkdir -p '$KOPIYA/ishodniki/$(dirname "$f")'; cp -p '$PAPKA/$f' '$KOPIYA/ishodniki/$f'"; poslat "$SERVER/$f" "$PAPKA/$f"; done
    echo "исходники сервера обновлены"
  else echo "?? исходники в $PAPKA не совпали с $SERVER_BYL и не тронуты: следующая сборка из них может вернуть старое"; fi
fi

# ── сайт ──
na_servere "set -e; mkdir -p '$KOPIYA/orion3' '$KOPIYA/sayt/psy-admin' '$KOPIYA/sayt/ysi'; cd '$ROOT'; for f in $SAYT; do [ -s '$KOPIYA/sayt/'\$f ] || cp -p \$f '$KOPIYA/sayt/'\$f; done"
for f in $SAYT; do
  poslat "$f" "$ROOT/$f"
  [ "$(na_boyu "$f")" = "$(summa < "$f")" ] || stop "на бою не тот $f. Откат: sh psy-admin/tools/vylozhit-demo.sh --otkat --go"
done

# ── копия в /orion3/ ──
if [ "$O3S" = byl ]; then
  if [ -n "$O3H" ]; then na_servere "[ -s '$KOPIYA/orion3/router.js' ] || cp '$O3H' '$KOPIYA/orion3/router.js'"
  else na_servere "[ -s '$KOPIYA/orion3/router.js' ] || docker cp '$O3C:$O3V' '$KOPIYA/orion3/router.js'"; fi
  o3_polozhit "$O3_NOVYI"
  [ "$(o3_sostoyanie)" = novyi ] || stop "на бою не тот $O3. Откат: sh psy-admin/tools/vylozhit-demo.sh --otkat --go"
fi

# ── плашка ──
for p in $STRANICY; do
  [ "$(plashka "$p")" = stala ] && continue
  na_servere "set -e; mkdir -p '$KOPIYA/plashka/$(dirname "$p")'; [ -s '$KOPIYA/plashka/$p' ] || cp -p '$ROOT/$p' '$KOPIYA/plashka/$p'"
  zamenit "$p" "$PLASHKA_BYLA" "$PLASHKA_STALA"
  [ "$(plashka "$p")" = stala ] || stop "плашка не заменилась: $p. Откат: --otkat --go"
done
echo "выложено, бой совпадает; прежнее: $KOPIYA"
echo "!! до слияния ветки в main полный deploy.sh сайта остановится сторожем release-guard (модуль main старее боя) — это правильно, DEPLOY не обходить, а слить ветку"
