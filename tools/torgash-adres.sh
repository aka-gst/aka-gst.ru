# Имя папки страницы «Тест на 1000 ₽»: случайный хвост, поэтому живёт ВНЕ репозитория
# (репозиторий открыт всему миру). Одна строка вида torgash-<не меньше 16 букв и цифр>, права 600.
# Подключается через «.»; даёт TORGASH_DIR (пусто, если файла нет) и пишет, чего не хватает.
# Сменить адрес: printf 'torgash-%s\n' "$(openssl rand -hex 12)" > тот же файл.
TORGASH_ADRES_FILE="${TORGASH_ADRES_FILE:-$HOME/.config/aka-gst/torgash-adres}"
TORGASH_DIR=""
if [ -r "$TORGASH_ADRES_FILE" ]; then TORGASH_DIR=$(head -n 1 "$TORGASH_ADRES_FILE"); fi
if ! printf '%s\n' "$TORGASH_DIR" | grep -Eqx 'torgash-[a-z0-9]{16,}'; then
  TORGASH_DIR=""
  echo "  нет адреса страницы теста: ждём одну строку torgash-<16+ знаков> в $TORGASH_ADRES_FILE" >&2
fi
