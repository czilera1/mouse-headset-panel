#!/bin/sh
# Usuwa to, co dodał install.sh. Ustawienia zapisane w myszce i słuchawkach zostają.
set -eu
[ "$(id -u)" -ne 0 ] || { echo "Uruchom bez sudo." >&2; exit 1; }

SRC=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
APPID=logitech-hyperx-panel
DATA=${XDG_DATA_HOME:-$HOME/.local/share}
DIR=$DATA/$APPID
BIN=$HOME/.local/bin
RULE=/etc/udev/rules.d/70-$APPID.rules

command -v systemctl >/dev/null && systemctl --user stop "$APPID.service" 2>/dev/null || true
if [ -f "$BIN/$APPID" ] && grep -q "$APPID" "$BIN/$APPID"; then rm -f "$BIN/$APPID"; fi
DESK=$(xdg-user-dir DESKTOP 2>/dev/null || true)
for f in "$DATA/applications/$APPID.desktop" ${DESK:+"$DESK/$APPID.desktop"}; do
  if [ -f "$f" ] && grep -q '^X-Logitech-HyperX-Panel=true' "$f"; then rm -f "$f"; fi
done
# Tylko pliki panelu. Folder znika, jeśli nic innego w nim nie ma.
rm -f "$DIR/index.html" "$DIR/icon.svg" "$DIR/manifest.webmanifest" "$DIR/sw.js"
for f in "$SRC"/css/*.css; do rm -f "$DIR/css/${f##*/}"; done
for f in "$SRC"/js/mice/*.js; do rm -f "$DIR/js/mice/${f##*/}"; done
for f in "$SRC"/js/*.js; do rm -f "$DIR/js/${f##*/}"; done
rm -f "$DIR/uninstall.sh"
rmdir "$DIR/css" "$DIR/js/mice" "$DIR/js" "$DIR" 2>/dev/null || true
[ ! -d "$DIR" ] || echo "Zostawiam $DIR, bo są w nim inne pliki."

if [ -f "$RULE" ]; then
  printf 'Usunąć też regułę %s? Wymaga hasła administratora. [t/N] ' "$RULE"
  { read -r ans </dev/tty; } 2>/dev/null || ans=
  case $ans in [tTyY]*) sudo rm -f "$RULE"; sudo udevadm control --reload ;; esac
fi
echo "Usunięto."
