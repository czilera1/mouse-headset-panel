#!/bin/sh
# Instaluje Panel myszek i słuchawek dla bieżącego użytkownika (Linux).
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

APPID=mouse-headset-panel
REPO=https://github.com/czilera1/$APPID
DATA=${XDG_DATA_HOME:-$HOME/.local/share}
DIR=$DATA/$APPID
BIN=$HOME/.local/bin
APP=$DATA/applications/$APPID.desktop
RULE=/etc/udev/rules.d/70-$APPID.rules

# Uruchomiony z folderu projektu bierze pliki stamtąd, a przez „curl | sh” pobiera je z GitHuba.
SRC=
case $0 in */install.sh|install.sh) SRC=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd) ;; esac
if [ -z "$SRC" ] || [ ! -f "$SRC/js/hidpp.js" ]; then
  TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
  echo "Pobieram $REPO"
  curl -fsSL "$REPO/archive/refs/heads/main.tar.gz" -o "$TMP/panel.tar.gz"
  tar -xzf "$TMP/panel.tar.gz" -C "$TMP" --strip-components=1
  SRC=$TMP
fi

if [ -e "$BIN/$APPID" ] && ! grep -q "$APPID" "$BIN/$APPID"; then
  echo "Plik $BIN/$APPID należy do innego programu, więc niczego nie zmieniam." >&2; exit 1
fi

# Starsza wersja nazywała się „sigma”
DESK=$(xdg-user-dir DESKTOP 2>/dev/null || true)
if [ -f "$BIN/sigma" ] && grep -q sigma-panel "$BIN/sigma"; then
  systemctl --user stop sigma-panel.service 2>/dev/null || true
  rm -f "$BIN/sigma"
  for f in "$DATA/applications/sigma.desktop" ${DESK:+"$DESK/sigma.desktop"}; do
    if [ -f "$f" ] && grep -q '^X-Sigma-Panel=true' "$f"; then rm -f "$f"; fi
  done
  for f in index.html css/style.css js/common.js js/hidpp.js js/hyperx.js js/mouse.js js/headset.js js/app.js; do rm -f "$DATA/sigma/$f"; done
  rmdir "$DATA/sigma/css" "$DATA/sigma/js" "$DATA/sigma" 2>/dev/null || true
fi

# Potem „logitech-hyperx-panel”. Usuwamy tylko jej własne pliki, ustawienia w myszce zostają.
OLD=logitech-hyperx-panel
OLDRULE=/etc/udev/rules.d/70-$OLD.rules
if [ -f "$BIN/$OLD" ] && grep -q "$OLD" "$BIN/$OLD"; then
  systemctl --user stop "$OLD.service" 2>/dev/null || true
  rm -f "$BIN/$OLD"
  for f in "$DATA/applications/$OLD.desktop" ${DESK:+"$DESK/$OLD.desktop"}; do
    if [ -f "$f" ] && grep -q '^X-Logitech-HyperX-Panel=true' "$f"; then rm -f "$f"; fi
  done
  for f in index.html icon.svg manifest.webmanifest sw.js uninstall.sh css/style.css; do rm -f "$DATA/$OLD/$f"; done
  for f in "$SRC"/js/*.js "$SRC"/js/mice/*.js; do rm -f "$DATA/$OLD/${f#"$SRC"/}"; done
  rmdir "$DATA/$OLD/css" "$DATA/$OLD/js/mice" "$DATA/$OLD/js" "$DATA/$OLD" 2>/dev/null || true
fi

mkdir -p "$DIR/css" "$DIR/js/mice" "$BIN" "$DATA/applications"
cp "$SRC/index.html" "$SRC/icon.svg" "$SRC/manifest.webmanifest" "$SRC/sw.js" "$SRC/uninstall.sh" "$DIR/"
cp "$SRC"/css/*.css "$DIR/css/"
cp "$SRC"/js/*.js "$DIR/js/"
cp "$SRC"/js/mice/*.js "$DIR/js/mice/"

cat > "$BIN/$APPID" <<'LAUNCHER'
#!/bin/sh
# mouse-headset-panel: otwiera panel myszki i słuchawek. Strona jest widoczna tylko z tego komputera.
PORT=8732
DIR=${XDG_DATA_HOME:-$HOME/.local/share}/mouse-headset-panel

fail(){ echo "mouse-headset-panel: $1" >&2; command -v notify-send >/dev/null && notify-send "Panel myszek i słuchawek" "$1"; exit 1; }
up(){ python3 -I -c 'import sys,urllib.request as u
sys.exit("Panel myszek i słuchawek".encode() not in u.build_opener(u.ProxyHandler({})).open("http://127.0.0.1:"+sys.argv[1]+"/",timeout=2).read(4096))' "$PORT" 2>/dev/null; }

BROWSER=
for b in brave-origin brave brave-browser chromium google-chrome-stable google-chrome microsoft-edge-stable vivaldi-stable; do
  command -v "$b" >/dev/null && { BROWSER=$b; break; }
done
[ -n "$BROWSER" ] || fail "Nie znalazłem przeglądarki opartej na Chromium (Brave, Chrome, Chromium, Edge, Vivaldi)."

if ! up; then
  started=
  if command -v systemd-run >/dev/null; then
    systemctl --user reset-failed mouse-headset-panel.service 2>/dev/null
    systemd-run --user --quiet --unit=mouse-headset-panel python3 -m http.server "$PORT" --bind 127.0.0.1 --directory "$DIR" 2>/dev/null && started=1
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
chmod 755 "$BIN/$APPID"

cat > "$APP" <<DESKTOP
[Desktop Entry]
Type=Application
Name=Panel myszek i słuchawek
Comment=Ustawienia myszki i słuchawek
Exec="$BIN/$APPID"
Icon=$DIR/icon.svg
Terminal=false
Categories=Settings;
X-Mouse-Headset-Panel=true
DESKTOP

if [ -n "$DESK" ] && [ -d "$DESK" ] && [ "${DESK%/}" != "${HOME%/}" ]; then
  cp "$APP" "$DESK/$APPID.desktop"; chmod 755 "$DESK/$APPID.desktop"
  echo "Skrót jest na pulpicie i w menu programów."
else
  echo "Skrót jest w menu programów."
fi

if [ "$UDEV" = ask ] && ! cmp -s "$SRC/udev/70-$APPID.rules" "$RULE"; then
  echo
  echo "Przeglądarka potrzebuje zgody systemu na dostęp do myszki i słuchawek."
  printf 'Dodać regułę %s? Wymaga hasła administratora. [t/N] ' "$RULE"
  { read -r ans </dev/tty; } 2>/dev/null || ans=
  case $ans in
    [tTyY]*)
      sudo install -m 644 "$SRC/udev/70-$APPID.rules" "$RULE"
      if [ -f "$OLDRULE" ]; then sudo rm -f "$OLDRULE"; fi
      sudo udevadm control --reload
      sudo udevadm trigger --subsystem-match=hidraw
      echo "Dodano. Jeśli urządzenie dalej nie działa, podłącz odbiornik ponownie." ;;
    *) echo "Pominięto. Możesz uruchomić install.sh jeszcze raz." ;;
  esac
fi
echo "Gotowe. Otwórz „Panel myszek i słuchawek” z menu albo wpisz: $BIN/$APPID"
