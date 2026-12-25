#!/usr/bin/env sh
# Выкладка сайта. По умолчанию показывает, что изменится; --go выполняет.
#
# Список того, что едет на сервер, — БЕЛЫЙ, а не чёрный. Причина: чёрный
# однажды забывает новое. Так .githooks/ с локальным списком личных данных
# оказался в веб-корне только потому, что его не догадались исключить.
# Здесь наоборот: не перечислено — не уедет.
#
#   sh deploy.sh          показать план
#   sh deploy.sh --go     выложить
#   sh deploy.sh --go --caddy   выложить и обновить конфиг Caddy

set -eu

HOST="${DEPLOY_HOST:-bonita}"
ROOT="${DEPLOY_ROOT:-/opt/zakriva/caddy/site}"
HERE="$(cd "$(dirname "$0")" && pwd)"
# Без таймаута недоступный сервер вешает выкладку на минуты.
SSHOPTS="-o ConnectTimeout=15 -o BatchMode=yes"
# Один список исключений на все вызовы rsync (и у сторожа копий игр), иначе разойдутся молча.
RSYNC_EXCL="--exclude-from=psy-admin/tools/fayly-kliniki.txt --exclude=.DS_Store --exclude=**/.gitignore --exclude=**/.githooks --exclude=**/.githooks/** --exclude=psy-admin/tools/** --exclude=*/vendor/**/README.md --include=*/vendor/** --exclude=README.md --exclude=test.mjs --exclude=*.test.mjs --exclude=ФИНИШ.md --exclude=proizvodnye.json"
export HOST ROOT RSYNC_EXCL
cd "$HERE"

go=false
caddy=false
for arg in "$@"; do
  case "$arg" in
    --go) go=true ;;
    --caddy) caddy=true ;;
    *) echo "неизвестный аргумент: $arg" >&2; exit 2 ;;
  esac
done

# Что именно отдаётся посетителю. Всё остальное остаётся дома.
# .githooks/ исключены везде и навсегда: 28 августа список личных слов уже
# уехал в веб-корень, а сегодня черновой прогон снова показал .githooks в
# папке проекта — на этот раз без личных данных, но по той же дороге.
# Правило 25: белый список сверху, а внутри папок — прицельные запреты.
# data/ здесь НЕТ намеренно. Сборка читает его из репозитория, странице он
# не нужен ни при загрузке, ни во время работы — проверено поиском по всем
# доставленным файлам. А на сервере он отдавал наружу `stories.json` с
# подписями обложек, которые владелец 31 августа 2026 просил убрать: со
# страниц мы их сняли, а из данных нет, и «сделано» было неполным пять
# часов. Не вписывать обратно.
PAYLOAD="
index.html
arkada
games.html
vse-igry
vse-media
stories.html
site.css
site.js
phrases.js
fonts
game-design
en
404.html
503.html
og.png
favicon.svg
robots.txt
sitemap.xml
sitemap-pages.xml
game-menu.css
player-name.js
tour.js
assets
praktikum
rasskazy
technomagic
afterflow
qa-quest
quequest
psy-admin
ysi
photodata
maketchik
way
flow
birzha
samoe-krutoe
ps5-media
krutoe-media
orion-sait
41-chas
ii
"
# Страница теста: имя папки вне репозитория. Нет имени или папки — остальное выкладывается,
# а страница на сервере остаётся как была (лишнего rsync не стирает); обновляет её obnovit-torgash.sh.
. "$HERE/tools/torgash-adres.sh"
if [ -n "$TORGASH_DIR" ] && [ -d "$TORGASH_DIR" ]; then
  PAYLOAD="$PAYLOAD $TORGASH_DIR"
else
  echo "  страницу теста эта выкладка не трогает"
fi

echo "== незакоммиченное в выкладке =="
# Выкладка шлёт файлы С ДИСКА, а не из коммита, поэтому «в main чисто» ничего
# не значит: в общем дереве всегда кто-то работает. 6 сентября 2026 так уехала
# чужая правка assets/app.js, сделанная за минуты до отправки. Стоп до слова
# автора; своё — закоммитить, тогда видно, что именно уехало.
if ! sh tools/chuzhoe-v-dereve.sh $PAYLOAD; then
  if [ "${DEPLOY_S_CHUZHIM:-}" = "1" ]; then
    echo "== выкладываю вместе с незакоммиченным: DEPLOY_S_CHUZHIM=1 =="
  else
    echo "!! выкладка остановлена. Разобрались — DEPLOY_S_CHUZHIM=1 sh deploy.sh --go" >&2
    exit 1
  fi
fi

echo "== сборка =="
echo "== PsyAdmin: защита от старой выкладки =="
node psy-admin/tools/release-guard.mjs --live-base "${PSY_ADMIN_LIVE_BASE:-https://aka-gst.ru}"
node build.mjs
# Услуги без цены — макет: «от … ₽ (цена Сергея)» наружу не выпускать (24.12.2026).
if grep -qE 'cena:null|слово Сергея</i>' index.html; then
  echo "!! на главной услуги без цены или срока ответа — их называет Сергей; выкладка остановлена" >&2
  exit 1
fi

# Набор тестов — ВОРОТА выкладки, а не примечание в отчёте.
#
# 6 сентября я дважды выложил при одном красном тесте: прогонял набор,
# видел «41 прошло, 1 упал» и всё равно шёл дальше — первый раз заметил
# после выкладки, второй раз тоже. Оба раза сайт не пострадал, но полагаться
# на то, что я замечу красную строку в потоке вывода, нельзя: внимательность
# кончается вместе с контекстом, а ворота не кончаются.
#
# Пропустить осознанно можно: DEPLOY_BEZ_TESTOV=1 sh deploy.sh --go — но это
# решение, которое надо принять руками, а не забыть.
if [ "${DEPLOY_BEZ_TESTOV:-}" = "1" ]; then
  echo "== тесты пропущены по требованию =="
else
  echo "== тесты =="
  if node --test tests/*.mjs > /tmp/deploy-testy.$$ 2>&1; then
    grep -E "(pass|fail) [0-9]+$" /tmp/deploy-testy.$$ | sed "s/^/  /"
    rm -f /tmp/deploy-testy.$$
  else
    echo "!! набор тестов красный — выкладка остановлена" >&2
    grep -E "^..? (not ok|✖|fail )" /tmp/deploy-testy.$$ | head -5 >&2
    rm -f /tmp/deploy-testy.$$
    exit 1
  fi
fi

missing=""
for item in $PAYLOAD; do
  [ -e "$item" ] || missing="$missing $item"
done
if [ -n "$missing" ]; then
  echo "нет в дереве:$missing" >&2
  exit 1
fi

# qa-quest/vendor не версионируется: это 13 МБ бинарников Pyodide, которые
# воспроизводятся скриптом с зафиксированными контрольными суммами. Но в бою
# они нужны — без них приложение молча уходит на чужой CDN. Поэтому добываем
# ДО выкладки, а не обнаруживаем пропажу после.
VENDOR="qa-quest/vendor/pyodide"
VENDOR_FILES="pyodide.mjs pyodide.asm.mjs pyodide.asm.wasm python_stdlib.zip pyodide-lock.json"

if [ ! -f "$VENDOR/pyodide.mjs" ]; then
  echo
  echo "== qa-quest: локальной копии Pyodide нет, добываем =="
  # Версия и суммы живут в репозитории QA Quest — он им владеет. Второй копии
  # не заводим: разъехавшиеся суммы хуже отсутствующих. Путь ищем перебором,
  # потому что каталоги уже дважды переезжали.
  quest=""
  for candidate in "$HOME/dev/_games/QA Quest" "$HOME/dev/QA Quest" "$HOME/dev/qa-quest" "$HOME/dev/Zakriva/QA Quest"; do
    if [ -f "$candidate/tools/fetch-pyodide.sh" ]; then quest="$candidate"; break; fi
  done
  if [ -z "$quest" ]; then
    echo "ОШИБКА: не найден репозиторий QA Quest с tools/fetch-pyodide.sh." >&2
    echo "        В нём зафиксированы версия Pyodide и контрольные суммы." >&2
    echo "        Без него выкладка отправила бы браузеры посетителей на jsDelivr." >&2
    exit 1
  fi
  ( cd "$quest" && sh tools/fetch-pyodide.sh )
  mkdir -p "$VENDOR"
  cp -R "$quest/vendor/pyodide/." "$VENDOR/"
  echo "  скопировано из $quest"
fi

# Проверяем все пять, а не только точку входа: pyodide.mjs весит 18 КБ из 13 МБ,
# и его наличие ничего не говорит о судьбе wasm на 9,6 МБ.
vendor_missing=""
for file in $VENDOR_FILES; do
  [ -f "$VENDOR/$file" ] || vendor_missing="$vendor_missing $file"
done
if [ -n "$vendor_missing" ]; then
  echo "ОШИБКА: в $VENDOR не хватает:$vendor_missing" >&2
  exit 1
fi

# quequest/ (новый QueQuest, репозиторий aka-gst/QueQuest) берёт тот же
# Pyodide 314.0.6, что и QA Quest: склад первого часа без него, но поздние
# лаборатории его грузят из quequest/vendor/pyodide. Копия, не вторые суммы.
QQ_VENDOR="quequest/vendor/pyodide"
mkdir -p "$QQ_VENDOR"
for file in $VENDOR_FILES; do
  cmp -s "$VENDOR/$file" "$QQ_VENDOR/$file" 2>/dev/null || cp "$VENDOR/$file" "$QQ_VENDOR/$file"
done

echo
echo "== Caddyfile: сверка с живым =="
# Конфиг правят несколько проектов. Выложить собранный у себя — значит
# молча снести чужие маршруты; однажды так уехали звонки.
tmp=$(mktemp)
trap 'rm -f "$tmp"' EXIT
# shellcheck disable=SC2086
if scp -q $SSHOPTS "$HOST:/opt/zakriva/caddy/Caddyfile" "$tmp" 2>/dev/null; then
  # Сравниваем МАРШРУТЫ, а не строки. Построчный diff считает потерей любую
  # изменённую строку — например, file_server, переписанный на file_server
  # со статусом. Страж, который ругается по пустякам, начнут обходить, и он
  # промолчит там, где важно. Опасна ровно одна пропажа: адрес или апстрим,
  # который есть на сервере и которого нет у нас. Так уехали звонки.
  # 05.10.2026: ключи — хосты, пути и апстримы, а не целые строки: замена цели redir
  # или handle→route не считается потерей (страж ложно останавливал /qa-quest → /quequest/,
  # и конфиг клали руками в обход). Оба исхода — sh tools/proverka-storozha-caddy.sh.
  . "$HERE/tools/marshruty-caddy.sh"
  routes() { klyuchi_marshrutov "$1"; }
  # Сам страж проверяется поломкой перед каждой выкладкой конфига: сломанный страж молчит.
  if $caddy && ! sh "$HERE/tools/proverka-storozha-caddy.sh" >/dev/null 2>&1; then
    echo "  страж Caddy не проходит свою проверку (sh tools/proverka-storozha-caddy.sh) — --caddy отменён" >&2; exit 1
  fi
  # Через временные файлы, а не подстановкой процессов: sh её не умеет,
  # и «sh deploy.sh» падал бы на ней с кодом 0 — вызывающий решил бы,
  # что выкладка удалась.
  rmine=$(mktemp); rlive=$(mktemp)
  routes Caddyfile > "$rmine"
  routes "$tmp" > "$rlive"
  lost=$(comm -13 "$rmine" "$rlive")
  added=$(comm -23 "$rmine" "$rlive")
  rm -f "$rmine" "$rlive"

  if [ -n "$lost" ]; then
    echo "  ОСТОРОЖНО: на сервере есть маршруты, которых у вас нет."
    echo "  Выкладка конфига их сотрёт:"
    printf '%s\n' "$lost" | sed 's/^/    - /'
    echo "  Перенесите их к себе и закоммитьте, прежде чем выкладывать конфиг."
    if $caddy; then echo "  --caddy отменён." >&2; exit 1; fi
  elif [ -n "$added" ]; then
    echo "  новые маршруты у вас, на сервере ничего не теряется:"
    printf '%s\n' "$added" | sed 's/^/    + /'
  elif diff -q Caddyfile "$tmp" >/dev/null; then
    echo "  совпадает с живым"
  else
    echo "  маршруты совпадают, отличаются только настройки внутри блоков:"
    diff Caddyfile "$tmp" | grep '^<' | sed 's/^</    ~/' | head -10
  fi
else
  echo "  не удалось забрать живой файл — конфиг не трогаю"
  caddy=false
fi

echo
echo "== копии игр: на бой только готовое к показу (Сергей 13.10) =="
# shellcheck disable=SC2086
if ! sh tools/igry-gotovy-k-pokazu.sh $PAYLOAD; then
  if $go; then echo "!! выкладка остановлена." >&2; exit 1; fi
fi

echo "== содержимое сайта =="
# acid/ здесь намеренно нет: игра выкладывается из github.com/aka-gst/acid-uno
# своей сессией. Моя копия отставала, и выкладка клала её поверх свежей —
# на телефоне это выглядело как «всё ещё старое».
# --delete-excluded не используем: coin/, lines/ и knb/ выкладываются
# из своих репозиториев и в этом дереве отсутствуют.
if $go; then
  # shellcheck disable=SC2086
  # shellcheck disable=SC2086
  set -f; rsync -avz --omit-dir-times $RSYNC_EXCL $PAYLOAD "$HOST:$ROOT/"; set +f
else
  # shellcheck disable=SC2086
  set -f; rsync -avzn --omit-dir-times --itemize-changes $RSYNC_EXCL $PAYLOAD "$HOST:$ROOT/" | sed 's/^/  /'; set +f
  echo
  echo "  (черновой прогон; повторите с --go)"
fi

if $caddy && $go; then
  echo
  echo "== конфиг Caddy =="
  # shellcheck disable=SC2086
  scp $SSHOPTS Caddyfile "$HOST:/opt/zakriva/caddy/Caddyfile"
  # shellcheck disable=SC2086
  ssh $SSHOPTS "$HOST" 'docker exec caddy caddy validate --config /etc/caddy/Caddyfile \
    && docker exec caddy caddy reload --config /etc/caddy/Caddyfile'
fi

if $go; then
  echo
  echo "== проверка =="
  echo "  sh verify.sh"
fi
