#!/bin/sh
# Instaluje panel sigma dla bieżącego użytkownika (Linux).
# Użycie: ./install.sh [--no-udev]
set -eu

UDEV=ask
for a in "$@"; do
  case $a in
    --no-udev) UDEV=no ;;
    -h|--help) echo "Użycie: ./install.sh [--no-udev]"; echo "  --no-udev  nie pytaj o regułę dostępu do urządzeń (udev)"; exit 0 ;;
    *) echo "Nieznana opcja: $a" >&2; exit 2 ;;
  esac
done
[ "$(id -u)" -ne 0 ] || { echo "Uruchom bez sudo. Skrypt sam zapyta o hasło, jeśli będzie potrzebne." >&2; exit 1; }
command -v python3 >/dev/null || { echo "Potrzebny jest python3." >&2; exit 1; }

SRC=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
DATA=${XDG_DATA_HOME:-$HOME/.local/share}
DIR=$DATA/sigma
BIN=$HOME/.local/bin
APP=$DATA/applications/sigma.desktop
RULE=/etc/udev/rules.d/70-sigma-panel.rules

if [ -e "$BIN/sigma" ] && ! grep -q sigma-panel "$BIN/sigma"; then
  echo "Plik $BIN/sigma należy do innego programu, więc niczego nie zmieniam." >&2; exit 1
fi

mkdir -p "$DIR/css" "$DIR/js" "$BIN" "$DATA/applications"
cp "$SRC/index.html" "$DIR/"
cp "$SRC"/css/*.css "$DIR/css/"
cp "$SRC"/js/*.js "$DIR/js/"

cat > "$BIN/sigma" <<'LAUNCHER'
#!/bin/sh
# sigma-panel: otwiera panel myszki i słuchawek. Strona jest widoczna tylko z tego komputera.
PORT=8732
DIR=${XDG_DATA_HOME:-$HOME/.local/share}/sigma

fail(){ echo "sigma: $1" >&2; command -v notify-send >/dev/null && notify-send sigma "$1"; exit 1; }
up(){ python3 -I -c 'import sys,urllib.request as u
sys.exit(b"sigma" not in u.build_opener(u.ProxyHandler({})).open("http://127.0.0.1:"+sys.argv[1]+"/",timeout=2).read(4096))' "$PORT" 2>/dev/null; }

BROWSER=
for b in brave-origin brave brave-browser chromium google-chrome-stable google-chrome microsoft-edge-stable vivaldi-stable; do
  command -v "$b" >/dev/null && { BROWSER=$b; break; }
done
[ -n "$BROWSER" ] || fail "Nie znalazłem przeglądarki opartej na Chromium (Brave, Chrome, Chromium, Edge, Vivaldi)."

if ! up; then
  started=
  if command -v systemd-run >/dev/null; then
    systemctl --user reset-failed sigma-panel.service 2>/dev/null
    systemd-run --user --quiet --unit=sigma-panel python3 -m http.server "$PORT" --bind 127.0.0.1 --directory "$DIR" 2>/dev/null && started=1
  fi
  if [ -z "$started" ]; then
    nohup python3 -m http.server "$PORT" --bind 127.0.0.1 --directory "$DIR" >/dev/null 2>&1 &
  fi
  i=0
  until up; do
    i=$((i+1)); [ "$i" -gt 40 ] && fail "Panel się nie uruchomił. Sprawdź, czy port $PORT nie jest zajęty."
    sleep 0.1
  done
fi
exec "$BROWSER" --app="http://127.0.0.1:$PORT/"
LAUNCHER
chmod 755 "$BIN/sigma"

cat > "$APP" <<DESKTOP
[Desktop Entry]
Type=Application
Name=sigma
Comment=Ustawienia myszki i słuchawek
Exec="$BIN/sigma"
Icon=input-mouse
Terminal=false
Categories=Settings;
X-Sigma-Panel=true
DESKTOP

DESK=$(xdg-user-dir DESKTOP 2>/dev/null || true)
if [ -n "$DESK" ] && [ -d "$DESK" ] && [ "${DESK%/}" != "${HOME%/}" ]; then
  cp "$APP" "$DESK/sigma.desktop"; chmod 755 "$DESK/sigma.desktop"
  echo "Skrót jest na pulpicie i w menu programów."
else
  echo "Skrót jest w menu programów."
fi

if [ "$UDEV" = ask ] && ! cmp -s "$SRC/udev/70-sigma-panel.rules" "$RULE"; then
  echo
  echo "Przeglądarka potrzebuje zgody systemu na dostęp do myszki i słuchawek."
  printf 'Dodać regułę %s? Wymaga hasła administratora. [t/N] ' "$RULE"
  read -r ans || ans=
  case $ans in
    [tTyY]*)
      sudo install -m 644 "$SRC/udev/70-sigma-panel.rules" "$RULE"
      sudo udevadm control --reload
      sudo udevadm trigger --subsystem-match=hidraw
      echo "Dodano. Jeśli urządzenie dalej nie działa, podłącz odbiornik ponownie." ;;
    *) echo "Pominięto. Możesz uruchomić install.sh jeszcze raz." ;;
  esac
fi
echo "Gotowe. Otwórz „sigma” z menu albo wpisz: $BIN/sigma"
