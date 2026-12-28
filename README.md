# Panel Logitech i HyperX

**Lekki panel do myszek Logitech i słuchawek HyperX, działający w przeglądarce.**
Wykrywa podłączony model i od razu pokazuje jego ustawienia, bez G HUB i NGENUITY.

*[English](#english)*

## Uruchomienie

**Bez instalacji: [otwórz panel](https://czilera1.github.io/logitech-hyperx-panel/)** w Chrome, Edge, Brave lub Vivaldi, kliknij „Połącz” i wybierz urządzenie. Następnym razem połączy się samo. Ikona instalacji w pasku adresu dodaje panel jako osobną aplikację, która działa też bez internetu.

| System | Co zrobić |
|---|---|
| **Windows, macOS**\* | Otwórz panel z linku. Przed użyciem zamknij G HUB i NGENUITY. |
| **Linux** | Uruchom jednorazowo komendę poniżej. Dodaje skrót i dostęp do urządzeń USB. |

```bash
curl -fsSL https://raw.githubusercontent.com/czilera1/logitech-hyperx-panel/main/install.sh | sh
```

Usuwanie na Linuksie: `sh ~/.local/share/logitech-hyperx-panel/uninstall.sh`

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

## English

**A lightweight browser-based control panel for Logitech mice and HyperX headsets.** It detects the connected model over WebHID and shows only the settings it supports: DPI, polling rate, button mapping, onboard profiles with backup, battery level, mic mute, sidetone and auto power-off. It runs locally and sends nothing to the internet. The interface is in Polish. [Open the panel](https://czilera1.github.io/logitech-hyperx-panel/) in a Chromium-based browser; on Linux, run the command above once to allow USB access.

---

Licencja [MIT](LICENSE). Projekt niezależny, niezwiązany z Logitech ani HyperX. Napisany z pomocą [Claude](https://claude.com/claude-code). Protokoły opracowano na podstawie projektów [libratbag](https://github.com/libratbag/libratbag), [Solaar](https://github.com/pwr-Solaar/Solaar), [HyperHeadset](https://github.com/LennardKittner/HyperHeadset) i [HeadsetControl](https://github.com/Sapd/HeadsetControl).
