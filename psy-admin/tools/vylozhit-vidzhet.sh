#!/usr/bin/env sh
# Выкладка и откат помощника центра — одна команда на три места:
#   server  форма записи и ответы: новый образ ПОВЕРХ работающего, только изменившиеся файлы
#   okno    окно помощника для orion-center.ru и показа /psy-admin/ (deploy.sh его не везёт)
#   orion3  то же окно в /orion3/, его вид там и слова «это показ» в форме записи
#
#   sh psy-admin/tools/vylozhit-vidzhet.sh               план: что на бою и что поедет; только чтение
#   sh psy-admin/tools/vylozhit-vidzhet.sh --go          копии старого, сервер, окно, orion3, сверка
#   sh psy-admin/tools/vylozhit-vidzhet.sh --otkat       план отката: только чтение
#   sh psy-admin/tools/vylozhit-vidzhet.sh --otkat --go  вернуть всё, что было до выкладки
# Выкладывали с переменными — откат с ними же: точную команду скрипт печатает сам после выкладки.
#
# Форма не ответила за 60 секунд, файлы не сошлись или связь оборвалась — скрипт сам делает откат.
# На бою версия, которой здесь не ждут, — стоп, ничего не тронуто.
set -eu
HOST="${DEPLOY_HOST-bonita}"   # пустая строка — локальная папка (так работает тест, только окно)
ROOT="${DEPLOY_ROOT:-/opt/zakriva/caddy/site}/psy-admin"
KOPII="${VIDZHET_KOPII:-/opt/zakriva/caddy/kopii-vidzheta}"
BASE="${PSY_ADMIN_LIVE_BASE:-https://aka-gst.ru}"
SERVER="${VIDZHET_SERVER:-/Users/gst/dev/_worktrees/psy-vypusk-25-12}"
O3="${VIDZHET_O3:-/srv/orion3}"
CHASTI="${CHASTI:-server okno orion3}"
# Что должно лежать на бою до выкладки. Меняется вместе со следующим выпуском.
SAYT_BYL="${SAYT_BYL:-4888e10}"
SERVER_BYL="${SERVER_BYL:-2f82f07}"
LLM_BYL="${LLM_BYL:-$SERVER_BYL}"   # если engine/llm-client.mjs в работающем образе не той версии, что остальной сервер
cd "$(dirname "$0")/../.."

# Порядок важен: зависимости, потом модуль окна, загрузчик последним.
OKNO="widget.css content.js intents.js voice-bank.js router.js widget-contract.js psy-widget-app.js psy-widget.js"
FORMA="index.html app.js"
VID=site/public/shapka.css   # вид окна на сайте /orion3/
# /orion3/: «что там сейчас» и «какой станет форма» — суммами; окно станет тем же, что в этой ветке.
O3_BYL=psy-admin/tools/orion3-byl.sha256

stop() { echo "!! $*" >&2; exit 1; }
case "$*" in ""|--go|--otkat|"--otkat --go") ;; *) stop "неизвестные аргументы: $*" ;; esac
MODE="${1:-}"
na_servere() { if [ -n "$HOST" ]; then ssh -o ConnectTimeout=15 -o BatchMode=yes "$HOST" "$1"; else sh -c "$1"; fi; }
poslat() { rsync -rlt -c -e "ssh -o ConnectTimeout=15 -o BatchMode=yes" "$1" "${HOST:+$HOST:}$2"; }
summa() { if [ -f "$1" ]; then shasum -a 256 < "$1" | cut -d' ' -f1; else echo -; fi; }
est() { case " $CHASTI " in *" $1 "*) return 0 ;; *) return 1 ;; esac; }

M=$(sed -n 's/.*psy-widget-app\.js?v=\(psy-widget-[0-9]*-[0-9]*\).*/\1/p' psy-admin/psy-widget.js)
[ -n "$M" ] || stop "нет метки выпуска в psy-widget.js"
K="${VIDZHET_KOPIYA:-$KOPII/$M}"
T=$(mktemp -d)
IDET=0; GOTOVO=0

# Команда отката целиком: без переменных скрипт взял бы умолчания и вернул не тот выпуск.
otkatit() {
  o=""
  for v in CHASTI SAYT_BYL SERVER_BYL LLM_BYL; do eval "z=\$$v"; o="$o$v='$z' "; done
  o="${o}VIDZHET_SERVER='$SERVER' VIDZHET_KOPIYA='$K' "
  for v in DEPLOY_HOST DEPLOY_ROOT VIDZHET_O3 PSY_ADMIN_LIVE_BASE; do
    if eval "[ -n \"\${$v+est}\" ]"; then eval "z=\$$v"; o="$o$v='$z' "; fi
  done
  echo "${o}sh '$PWD/psy-admin/tools/vylozhit-vidzhet.sh' --otkat --go"
}

v_obraze() { case "$1" in engine/*) echo "/app/$1" ;; *) echo "/app/v2/$1" ;; esac; }
kont() {
  c=$(na_servere "docker ps -q --filter label=com.docker.compose.service=psy-admin-booking")
  [ "$(echo "$c" | grep -c .)" = 1 ] || stop "контейнеров psy-admin-booking не один: [$c]"
  echo "$c"
}
pole() { na_servere "docker inspect -f '$2' $1"; }
label() { pole "$1" "{{index .Config.Labels \"com.docker.compose.$2\"}}"; }

# ── что ждём: $T/<место>.spisok, строка «файл сумма-до сумма-после» ──
spiski() {
  if est okno; then
    : > "$T/okno.spisok"; mkdir -p "$T/okno"
    for f in $OKNO; do
      git show "$SAYT_BYL:psy-admin/$f" > "$T/byl" || stop "в $SAYT_BYL нет $f"
      cp "psy-admin/$f" "$T/okno/$f"
      echo "$f $(summa "$T/byl") $(summa "$T/okno/$f")" >> "$T/okno.spisok"
    done
  fi
  if est server; then
    : > "$T/server.spisok"; mkdir -p "$T/server"
    for f in $(git -C "$SERVER" diff --name-only "$SERVER_BYL" HEAD -- server.mjs lib public config engine | grep -v -e '\.test\.mjs$' -e README); do
      r=$SERVER_BYL; [ "$f" != engine/llm-client.mjs ] || r=$LLM_BYL
      byl=-; if git -C "$SERVER" cat-file -e "$r:$f" 2>/dev/null; then git -C "$SERVER" show "$r:$f" > "$T/byl"; byl=$(summa "$T/byl"); fi
      mkdir -p "$T/server/$(dirname "$f")"; git -C "$SERVER" show "HEAD:$f" > "$T/server/$f"
      echo "$f $byl $(summa "$T/server/$f")" >> "$T/server.spisok"
    done
    [ -s "$T/server.spisok" ] || stop "сервер: от $SERVER_BYL не изменился ни один файл"
  fi
  if est orion3; then
    : > "$T/orion3.spisok"; mkdir -p "$T/orion3/site/widget" "$T/orion3/site/public" "$T/orion3/backend/v2/public"
    while read -r byl stanet f; do
      case "$f" in
        site/widget/*) cp "psy-admin/${f#site/widget/}" "$T/orion3/$f"; stanet=$(summa "$T/orion3/$f") ;;
      esac
      echo "$f $byl $stanet" >> "$T/orion3.spisok"
    done < "$O3_BYL"
  fi
}

# ── что на бою сейчас: $T/boy.<место>, строка «файл сумма» ──
boy_okno() {
  : > "$T/boy.okno"; mkdir -p "$T/boyf"
  for f in $OKNO; do
    if [ -z "$HOST" ]; then cp "$ROOT/$f" "$T/boyf/$f"
    else curl -fsS --retry 3 --max-time 30 -o "$T/boyf/$f" "$BASE/psy-admin/$f?sverka=$(date +%s)" || stop "бой не отдал $f"; fi
    echo "$f $(summa "$T/boyf/$f")" >> "$T/boy.okno"
  done
}
boy_server() {
  c=$(kont); puti=""
  for f in $(cut -d' ' -f1 "$T/server.spisok"); do puti="$puti $(v_obraze "$f")"; done
  na_servere "docker exec $c sha256sum $puti 2>/dev/null || true" > "$T/sha"
  [ -s "$T/sha" ] || stop "сервер: файлы в контейнере не читаются"
  : > "$T/boy.server"
  for f in $(cut -d' ' -f1 "$T/server.spisok"); do
    s=$(awk -v p="$(v_obraze "$f")" '$2==p { print $1 }' "$T/sha")
    echo "$f ${s:--}" >> "$T/boy.server"
  done
}
boy_orion3() {
  rm -rf "$T/o3boy"; mkdir "$T/o3boy"
  na_servere "cd '$O3' && tar cf - $(cut -d' ' -f1 "$T/orion3.spisok" | tr '\n' ' ')" | tar xf - -C "$T/o3boy" || stop "orion3: файлы не читаются"
  : > "$T/boy.orion3"
  for f in $(cut -d' ' -f1 "$T/orion3.spisok"); do echo "$f $(summa "$T/o3boy/$f")" >> "$T/boy.orion3"; done
}
# строка на файл: «файл byl|novoe|oba|chuzhoe» (oba — файл этим выпуском не меняется)
sostoyanie() {
  awk 'NR==FNR { byl[$1]=$2; nov[$1]=$3; next }
       { s = ($2 == nov[$1]) ? ($2 == byl[$1] ? "oba" : "novoe") : ($2 == byl[$1]) ? "byl" : "chuzhoe"; print $1, s }' "$T/$1.spisok" "$T/boy.$1"
}
skolko() { awk -v s="$2" '$2==s { n++ } END { print n+0 }' "$1"; }

sverit() {   # $1 место, $2 byl|novoe: весь бой в одном состоянии
  "boy_$1"; sostoyanie "$1" > "$T/sost.$1"
  # файл, одинаковый до и после, годится в обоих состояниях
  awk -v want="$2" 'NR==FNR { byl[$1]=$2; nov[$1]=$3; next } { if ($2 != (want=="byl" ? byl[$1] : nov[$1])) { print; bad=1 } } END { exit bad }' "$T/$1.spisok" "$T/boy.$1" >/dev/null
}

# Все файлы сперва ложатся рядом, потом одной командой на сервере встают на место в заданном порядке.
vstat() {   # $1 папка на сервере с новыми файлами, $2 куда, дальше список по порядку
  iz=$1; kuda=$2; shift 2
  na_servere "set -e; cd '$iz'; for f in $*; do [ -s \$f ]; done
    for f in $*; do cp -p \$f '$kuda/'\$f.novyy; done
    for f in $*; do mv -f '$kuda/'\$f.novyy '$kuda/'\$f; done"
}

kopii() {   # прежние файлы откладываются один раз и только пока на бою они
  cmd="set -e; mkdir -p '$K/byl/okno' '$K/byl/orion3'"
  if est okno; then
    for f in $(awk '$2=="byl" || $2=="oba" { print $1 }' "$T/sost.okno"); do cmd="$cmd; [ -s '$K/byl/okno/$f' ] || cp -p '$ROOT/$f' '$K/byl/okno/$f'"; done
  fi
  if est orion3; then
    for f in $(awk '$2=="byl" || $2=="oba" { print $1 }' "$T/sost.orion3"); do cmd="$cmd; [ -s '$K/byl/orion3/$f' ] || { mkdir -p '$K/byl/orion3/$(dirname "$f")'; cp -p '$O3/$f' '$K/byl/orion3/$f'; }"; done
  fi
  na_servere "$cmd"
}

# ── сервер ──
zhiv() {   # здоровье внутри контейнера, не дольше 60 секунд; только GET
  konec=$(($(date +%s)+60))
  while :; do
    c=$(na_servere "docker ps -q --filter label=com.docker.compose.service=psy-admin-booking") || c=""
    [ -n "$c" ] && na_servere "docker exec $c node -e \"fetch('http://127.0.0.1:4180/api/config',{signal:AbortSignal.timeout(5000)}).then(r=>process.exit(r.ok?0:1),()=>process.exit(1))\"" 2>/dev/null && return 0
    [ "$(date +%s)" -lt "$konec" ] || return 1
    sleep 3
  done
}
forma_snaruzhi() {   # то же снаружи, как видит посетитель
  [ -n "$HOST" ] || return 0
  konec=$(($(date +%s)+60))
  while :; do
    curl -fsS -o /dev/null --max-time 10 "$BASE/psy-admin/booking/api/config" && return 0
    [ "$(date +%s)" -lt "$konec" ] || return 1
    sleep 3
  done
}
podnyat() {   # $1 проект, $2 папка, $3 файлы compose через запятую
  f=$(echo "$3" | sed 's/,/ -f /g')
  na_servere "cd '$2' && docker compose -p '$1' -f $f up -d --no-build --no-deps --force-recreate psy-admin-booking"
}
vylozhit_server() {
  n=$(skolko "$T/sost.server" novoe); b=$(skolko "$T/sost.server" byl); vsego=$(grep -c . "$T/server.spisok")
  if [ "$n" = "$vsego" ]; then zhiv || { IDET=1; stop "форма не отвечает 60 секунд"; }; echo "сервер: уже новый, отвечает"; return; fi
  [ "$n" = 0 ] && [ "$b" = "$vsego" ] || stop "сервер в смешанном состоянии: ничего не тронуто"
  c=$(kont); IMYA=$(pole "$c" '{{.Config.Image}}'); STARYI=$(pole "$c" '{{.Image}}')
  PROEKT=$(label "$c" project); PAPKA=$(label "$c" project.working_dir); FAYLY=$(label "$c" project.config_files)
  # Сборка: прежний образ плюс изменившиеся файлы — и ничего больше из папки на сервере.
  mkdir -p "$T/obraz/app/v2"
  for f in $(cut -d' ' -f1 "$T/server.spisok"); do d="$T/obraz$(v_obraze "$f")"; mkdir -p "$(dirname "$d")"; cp "$T/server/$f" "$d"; done
  printf 'FROM psy-admin-booking:do-%s\nCOPY app/ /app/\n' "$M" > "$T/obraz/Dockerfile"
  chmod -R u=rwX,go=rX "$T/obraz"
  na_servere "set -e; rm -rf '$K/sborka'; mkdir -p '$K/sborka'; docker tag '$STARYI' 'psy-admin-booking:do-$M'"
  poslat "$T/obraz/" "$K/sborka/"
  na_servere "cd '$K/sborka' && docker build -q -t 'psy-admin-booking:$M' . >/dev/null"
  NOVYI=$(na_servere "docker image inspect -f '{{.Id}}' 'psy-admin-booking:$M'")
  IDET=1
  na_servere "echo '$IMYA $STARYI $NOVYI $PROEKT $PAPKA $FAYLY' > '$K/server.txt'; docker tag '$NOVYI' '$IMYA'"
  podnyat "$PROEKT" "$PAPKA" "$FAYLY" || stop "новый контейнер формы не поднялся"
  zhiv || stop "форма не ответила за 60 секунд"
  sverit server novoe || stop "в новом контейнере не те файлы"
  echo "сервер: выложен и сверен"
  ishodniki "$PAPKA"
}
# Исходники на сервере тоже новые: иначе следующая обычная сборка вернёт старое.
ishodniki() {
  : > "$T/kopirovat"; : > "$T/novye"
  for f in $(cut -d' ' -f1 "$T/server.spisok"); do
    byl=$(awk -v f="$f" '$1==f { print $2 }' "$T/server.spisok")
    s=$(na_servere "[ -f '$1/$f' ] && sha256sum '$1/$f' | cut -d' ' -f1 || echo -")
    [ "$s" = "$byl" ] || { echo "?? исходники в $1 разошлись с ожидаемыми ($f) и не тронуты: следующая сборка из них вернёт старое"; return 0; }
    if [ "$byl" = - ]; then echo "$f" >> "$T/novye"; else echo "$f" >> "$T/kopirovat"; fi
  done
  na_servere "set -e; mkdir -p '$K/ishodniki'; cd '$1'
    for f in $(tr '\n' ' ' < "$T/kopirovat"); do mkdir -p \"$K/ishodniki/\$(dirname \$f)\"; [ -s \"$K/ishodniki/\$f\" ] || cp -p \$f \"$K/ishodniki/\$f\"; done
    printf '%s\n' $(tr '\n' ' ' < "$T/novye") > '$K/novye-ishodniki'"
  chmod -R u=rwX,go=rX "$T/server"
  poslat "$T/server/" "$1/"
  echo "сервер: исходники в $1 обновлены"
}

# ── окно и orion3 ──
vylozhit_okno() {
  [ "$(skolko "$T/sost.okno" byl)" != 0 ] || { echo "окно: уже новое"; return 0; }
  chmod -R u=rwX,go=rX "$T/okno"
  na_servere "mkdir -p '$K/novoe/okno'"; poslat "$T/okno/" "$K/novoe/okno/"
  IDET=1
  vstat "$K/novoe/okno" "$ROOT" $OKNO
  sverit okno novoe || stop "окно: на бою не те файлы"
  echo "окно: выложено $M и сверено"
}
vylozhit_orion3() {
  [ "$(skolko "$T/sost.orion3" byl)" != 0 ] || { echo "orion3: уже новое"; return 0; }
  # форму показа и вид окна правим из отложенной копии прежнего; уже поправленные не трогаем
  pravim=$(awk '$1 !~ /^site\/widget\// && $2 != $3 { printf " %s", $1 }' "$T/orion3.spisok")
  if [ -n "$pravim" ]; then
    pravim="$VID"; for f in $FORMA; do pravim="$pravim backend/v2/public/$f"; done
    na_servere "cd '$K/byl/orion3' && tar cf - $pravim" | tar xf - -C "$T/o3boy"
    node psy-admin/tools/orion3-pokaz.mjs "$T/o3boy" "$T/orion3"
    for f in $pravim; do
      [ "$(summa "$T/orion3/$f")" = "$(awk -v f="$f" '$1==f { print $3 }' "$T/orion3.spisok")" ] || stop "orion3: собралось не то, что проверяли ($f)"
    done
  fi
  chmod -R u=rwX,go=rX "$T/orion3"
  na_servere "mkdir -p '$K/novoe/orion3'"; poslat "$T/orion3/" "$K/novoe/orion3/"
  IDET=1
  if [ -n "$pravim" ]; then   # форма первой: окно ведёт на неё
    vstat "$K/novoe/orion3/backend/v2/public" "$O3/backend/v2/public" $FORMA
    vstat "$K/novoe/orion3/site/public" "$O3/site/public" "${VID##*/}"
  fi
  vstat "$K/novoe/orion3/site/widget" "$O3/site/widget" $OKNO
  sverit orion3 novoe || stop "orion3: на бою не те файлы"
  if [ -n "$HOST" ]; then
    curl -fsS --retry 3 --max-time 30 "$BASE/orion3/psy-admin/booking/app.js?sverka=$(date +%s)" > "$T/b" || stop "orion3: форма не открылась"
    [ "$(summa "$T/b")" = "$(awk '$1=="backend/v2/public/app.js" { print $3 }' "$T/orion3.spisok")" ] || stop "orion3: снаружи отдаётся не новая форма"
    curl -fsS -o /dev/null --retry 3 --max-time 30 "$BASE/orion3/psy-admin/booking/api/config" || stop "orion3: форма записи не отвечает"
  fi
  echo "orion3: выложено и сверено"
}

# ── откат ──
otkat_server() {   # контейнер может не работать: всё нужное записано в server.txt
  if ! na_servere "[ -s '$K/server.txt' ]"; then
    na_servere true || stop "сервер недоступен"
    echo "сервер: записи о выкладке нет, не трогаю"; return 0
  fi
  z=$(na_servere "cat '$K/server.txt'")
  read -r IMYA STARYI NOVYI PROEKT PAPKA FAYLY <<EOF
$z
EOF
  [ -n "$FAYLY" ] || stop "запись $K/server.txt неполная"
  # Чужой образ (кто-то выложил после нас) не затираем: смотрим и работающее, и то, что висит на имени.
  for c in $(na_servere "docker ps -q --filter label=com.docker.compose.service=psy-admin-booking"); do
    cur=$(pole "$c" '{{.Image}}')
    [ "$cur" = "$NOVYI" ] || [ "$cur" = "$STARYI" ] || stop "на сервере уже другой образ ($cur): откат сервера остановлен"
  done
  cur=$(na_servere "docker image inspect -f '{{.Id}}' '$IMYA' 2>/dev/null || true")
  case "$cur" in ""|"$NOVYI"|"$STARYI") ;; *) stop "на имени $IMYA уже другой образ ($cur): откат сервера остановлен" ;; esac
  na_servere "docker tag '$STARYI' '$IMYA'"
  na_servere "if [ -d '$K/ishodniki' ]; then cp -Rp '$K/ishodniki/.' '$PAPKA/'; fi
    if [ -f '$K/novye-ishodniki' ]; then cd '$PAPKA' && while read -r f; do [ -z \"\$f\" ] || rm -f \"\$f\"; done < '$K/novye-ishodniki'; fi"
  podnyat "$PROEKT" "$PAPKA" "$FAYLY"
  zhiv || stop "сервер после отката не отвечает"
  echo "сервер: прежний образ"
}
otkat_faylov() {   # $1 место, $2 папка на бою, $3 подпапка копии, дальше файлы по порядку
  mesto=$1; kuda=$2; pod=$3; shift 3
  if ! na_servere "[ -d '$K/byl/$pod' ] && [ -n \"\$(ls -A '$K/byl/$pod')\" ]"; then
    na_servere true || stop "сервер недоступен"
    echo "$mesto: копии нет, не выкладывался"; return 0
  fi
  "boy_$mesto"; sostoyanie "$mesto" > "$T/sost.$mesto"
  [ "$(skolko "$T/sost.$mesto" chuzhoe)" = 0 ] || stop "$mesto: на бою уже другая версия — не тронут"
  vstat "$K/byl/$pod" "$kuda" "$@"
}
otkat_okno() {
  otkat_faylov okno "$ROOT" okno $OKNO
  sverit okno byl || stop "окно: после отката на бою не прежнее"
  echo "окно: прежнее"
}
otkat_orion3() {
  otkat_faylov orion3 "$O3/site/widget" orion3/site/widget $OKNO
  if na_servere "[ -d '$K/byl/orion3/backend' ]"; then vstat "$K/byl/orion3/backend/v2/public" "$O3/backend/v2/public" $FORMA; fi
  if na_servere "[ -d '$K/byl/orion3/site/public' ]"; then vstat "$K/byl/orion3/site/public" "$O3/site/public" "${VID##*/}"; fi
  sverit orion3 byl || stop "orion3: после отката на бою не прежнее"
  echo "orion3: прежнее"
}
otkat_vsyo() {   # сервер первым; беда в одной части не мешает остальным
  BEDY=""
  for p in server okno orion3; do
    est "$p" || continue
    set +e; ( set -e; "otkat_$p" ); rc=$?; set -e
    [ $rc = 0 ] || BEDY="$BEDY $p"
  done
  [ -z "$BEDY" ] || { echo "!! НЕ ВЕРНУЛОСЬ:$BEDY — повторить: $(otkatit)" >&2; return 1; }
}
konec() {
  rc=$?
  trap - EXIT INT TERM HUP
  if [ "$IDET" = 1 ] && [ "$GOTOVO" = 0 ]; then
    echo "!!!! выкладка не дошла до конца — САМ ВОЗВРАЩАЮ ПРЕЖНЕЕ" >&2
    set +e; otkat_vsyo; r=$?; set -e
    if [ $r = 0 ]; then echo "!!!! ВЕРНУЛ ПРЕЖНЕЕ: выкладка НЕ состоялась" >&2
    else echo "!!!! ОТКАТ НЕ ДОШЁЛ ДО КОНЦА: проверить руками, копии в $K" >&2; fi
    rc=1
  fi
  rm -rf "$T"
  exit $rc
}
trap konec EXIT
trap 'exit 1' INT TERM HUP

spiski
if [ "$*" = "--otkat --go" ]; then
  set +e; otkat_vsyo; rc=$?; set -e
  [ $rc != 0 ] || echo "откат выполнен, прежнее на месте"
  GOTOVO=1; exit $rc
fi

echo "выпуск $M, копии прежнего: $K"
for p in server okno orion3; do
  est "$p" || continue
  grep -c . "$T/$p.spisok" > "$T/vsego"
  "boy_$p"; sostoyanie "$p" > "$T/sost.$p"
  ch=$(awk '$2=="chuzhoe" { printf " %s", $1 }' "$T/sost.$p")
  [ -z "$ch" ] || stop "$p: на бою другая версия:$ch — ничего не тронуто"
  case "$MODE" in --otkat) s=novoe; slovo="вернётся прежнее" ;; *) s=byl; slovo="поедет новое" ;; esac
  echo "$p: $slovo, файлов $(skolko "$T/sost.$p" $s) из $(cat "$T/vsego")"
  awk -v s=$s '$2==s { print "    " $1 }' "$T/sost.$p"
done
case "$MODE" in
  --otkat) echo "это план отката, ничего не тронуто; выполнить: $(otkatit)"; exit 0 ;;
  "") echo "это план; выложить — с ключом --go"; exit 0 ;;
esac

# ── выкладка ──
if est okno || est orion3; then
  [ -z "$(git status --porcelain -- $(for f in $OKNO; do echo "psy-admin/$f"; done) psy-admin/tools)" ] || stop "в файлах помощника есть незакоммиченное"
fi
if est server; then [ -z "$(git -C "$SERVER" status --porcelain -- $(cut -d' ' -f1 "$T/server.spisok"))" ] || stop "в файлах сервера есть незакоммиченное"; fi
# Проверки меряют и время ответа окна (не дольше 200 мс): на загруженном Маке красной бывает и
# исправная версия. Красную гоним второй раз; настоящая поломка красная оба раза.
zelyonaya() {   # папка, файл
  for raz in 1 2; do
    itog=$(cd "$1" && VYLOZHIT_VIDZHET=1 node --test --test-force-exit "$2" 2>&1) && echo "$itog" | grep -q '^ℹ pass [1-9]' && return 0
    [ $raz = 2 ] || echo "  $2: красная, повторяю"
  done
  return 1
}
if [ "${PROVERKI:-1}" = 1 ]; then
  echo "проверки (при загруженном Маке до нескольких минут)…"
  if [ -n "$HOST" ]; then node psy-admin/tools/release-guard.mjs --vidzhet --live-base "$BASE"; else node psy-admin/tools/release-guard.mjs --vidzhet; fi
  unset NODE_TEST_CONTEXT   # с ней node молча пропускает все тесты и выходит с кодом 0
  for t in nehuzhe-sayta ugroza-zhizni somnenie otvety-okna krizis-srochno demo-ne-v-tsentr supportive-followup voice-clip klinika-otdelno; do
    zelyonaya psy-admin "$t.test.mjs" || stop "проверка красная: node --test psy-admin/$t.test.mjs"
  done
  if est server; then
    for t in vitrina-ne-sozdayot-zayavok otvety-okna opasnoe somnenie chestnost mesyac-centra; do
      zelyonaya "$SERVER" "test/$t.test.mjs" || stop "проверка сервера красная: test/$t.test.mjs"
    done
  fi
fi

kopii
if est server; then vylozhit_server; fi
if est okno; then vylozhit_okno; fi
if est orion3; then vylozhit_orion3; fi
if est server; then forma_snaruzhi || { IDET=1; stop "форма снаружи не отвечает 60 секунд"; }; fi
GOTOVO=1
echo "выложено, бой совпадает; откат: $(otkatit)"
