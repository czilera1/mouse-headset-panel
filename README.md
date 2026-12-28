# sigma-panel

**Lekki panel do myszek Logitech i słuchawek HyperX, działający w przeglądarce.**
Wykrywa podłączony model i od razu pokazuje jego ustawienia, bez G HUB i NGENUITY.

*[English](#english)*

## Funkcje

**Myszki Logitech**
- DPI, częstotliwość odświeżania i wysokość odrywania
- przypisywanie przycisków: klawisze, multimedia, zmiana DPI i profilu
- profile zapisywane w pamięci myszki, więc działają na każdym komputerze
- stan baterii i czasy usypiania
- kopia zapasowa ustawień do pliku

**Słuchawki HyperX**
- stan baterii i ładowania
- wyciszanie mikrofonu i odsłuch własnego głosu
- automatyczne wyłączanie

**Dlaczego warto**
- **Prywatność:** działa lokalnie i niczego nie wysyła do internetu.
- **Bezpieczny zapis:** przed pierwszą zmianą powstaje kopia, a każdy zapis jest sprawdzany i w razie błędu cofany.
- **Prostota:** zwykły HTML, CSS i JavaScript, bez dodatkowych bibliotek.

## Jak to działa

Panel łączy się z urządzeniami przez **WebHID**, czyli wbudowaną w przeglądarkę obsługę sprzętu USB. Odpytuje urządzenie o jego funkcje i wyświetla tylko te, które dany model obsługuje. Z myszkami rozmawia protokołem HID++ 2.0, a ze słuchawkami ich własnymi protokołami.

## Obsługiwany sprzęt

| | Modele |
|---|---|
| **Logitech** | PRO X Superlight 2, G Pro\*, G305\*, G502\*, MX Master\*, MX Ergo\* i inne z HID++ 2.0\* |
| **HyperX** | Cloud III Wireless, Cloud III\*, Cloud III S\*, Cloud II Wireless\*, Cloud II Core\*, Cloud Alpha Wireless\*, Cloud Flight\* |

\* wsparcie eksperymentalne. Zakres funkcji zależy od modelu.

## Instalacja (Linux)

Wymagany jest Python 3 i przeglądarka oparta na Chromium (Chrome, Brave, Edge, Vivaldi).

```bash
git clone https://github.com/czilera1/sigma-panel.git
cd sigma-panel
./install.sh
```

Uruchom **sigma** z menu programów, kliknij „Połącz” i wybierz urządzenie. Następnym razem połączy się samo. Panel usuwa `./uninstall.sh`.

## English

**A lightweight browser-based control panel for Logitech mice and HyperX headsets.** It detects the connected model over WebHID and shows only the settings it supports: DPI, polling rate, button mapping, onboard profiles with backup, battery level, mic mute, sidetone and auto power-off. It runs locally and sends nothing to the internet. The interface is in Polish. To install on Linux, run `./install.sh`.

---

Licencja [MIT](LICENSE). Projekt niezależny, niezwiązany z Logitech ani HyperX. Napisany z pomocą [Claude](https://claude.com/claude-code). Protokoły opracowano na podstawie projektów [libratbag](https://github.com/libratbag/libratbag), [Solaar](https://github.com/pwr-Solaar/Solaar), [HyperHeadset](https://github.com/LennardKittner/HyperHeadset) i [HeadsetControl](https://github.com/Sapd/HeadsetControl).
