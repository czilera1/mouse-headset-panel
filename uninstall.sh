#!/bin/sh
# Usuwa to, co dodał install.sh. Ustawienia zapisane w myszce i słuchawkach zostają.
set -eu
[ "$(id -u)" -ne 0 ] || { echo "Uruchom bez sudo." >&2; exit 1; }

SRC=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
DATA=${XDG_DATA_HOME:-$HOME/.local/share}
DIR=$DATA/sigma
BIN=$HOME/.local/bin
RULE=/etc/udev/rules.d/70-sigma-panel.rules

command -v systemctl >/dev/null && systemctl --user stop sigma-panel.service 2>/dev/null || true
if [ -f "$BIN/sigma" ] && grep -q sigma-panel "$BIN/sigma"; then rm -f "$BIN/sigma"; fi
DESK=$(xdg-user-dir DESKTOP 2>/dev/null || true)
for f in "$DATA/applications/sigma.desktop" ${DESK:+"$DESK/sigma.desktop"}; do
  if [ -f "$f" ] && grep -q '^X-Sigma-Panel=true' "$f"; then rm -f "$f"; fi
done
# Tylko pliki panelu. Folder znika, jeśli nic innego w nim nie ma.
rm -f "$DIR/index.html"
for f in "$SRC"/css/*.css; do rm -f "$DIR/css/${f##*/}"; done
for f in "$SRC"/js/*.js; do rm -f "$DIR/js/${f##*/}"; done
rmdir "$DIR/css" "$DIR/js" "$DIR" 2>/dev/null || true
[ ! -d "$DIR" ] || echo "Zostawiam $DIR, bo są w nim inne pliki."

if [ -f "$RULE" ]; then
  printf 'Usunąć też regułę %s? Wymaga hasła administratora. [t/N] ' "$RULE"
  read -r ans || ans=
  case $ans in [tTyY]*) sudo rm -f "$RULE"; sudo udevadm control --reload ;; esac
fi
echo "Usunięto."
