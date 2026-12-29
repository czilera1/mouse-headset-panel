# Panel myszek i słuchawek

**Jeden lekki panel do myszek wielu marek i słuchawek HyperX, działający w przeglądarce.**
Sam rozpoznaje markę i model, a potem pokazuje tylko to, co dana myszka potrafi. Bez G HUB, Synapse, Armoury Crate i NGENUITY.

*[English](#english)*

## Uruchomienie

**Bez instalacji: [otwórz panel](https://czilera1.github.io/logitech-hyperx-panel/)** w Chrome, Edge, Brave lub Vivaldi, kliknij „Połącz” i wybierz urządzenie. Następnym razem połączy się samo. Ikona instalacji w pasku adresu dodaje panel jako osobną aplikację, która działa też bez internetu.

| System | Co zrobić |
|---|---|
| **Windows, macOS**\* | Otwórz panel z linku. Przed użyciem zamknij program producenta. |
| **Linux** | Uruchom jednorazowo komendę poniżej. Dodaje skrót i dostęp do urządzeń USB. |

```bash
curl -fsSL https://raw.githubusercontent.com/czilera1/logitech-hyperx-panel/main/install.sh | sh
```

Usuwanie na Linuksie: `sh ~/.local/share/logitech-hyperx-panel/uninstall.sh`

## Funkcje

**Myszki** (zależnie od modelu)
- DPI, częstotliwość odświeżania i wysokość odrywania
- przypisywanie przycisków: klawisze, multimedia, zmiana DPI i profilu
- profile w pamięci myszki
- stan baterii, czas usypiania, opóźnienie kliknięcia i inne opcje modelu
- kopia ustawień do pliku

**Słuchawki HyperX**
- stan baterii i ładowania
- wyciszanie mikrofonu i odsłuch własnego głosu
- automatyczne wyłączanie

**Dlaczego warto**
- **Prywatność:** działa lokalnie i niczego nie wysyła do internetu.
- **Bezpieczny zapis:** panel zmienia tylko modele o znanym sposobie zapisu. Gdy myszka podaje swoje ustawienia, robi kopię, sprawdza zapis i cofa go w razie błędu.
- **Prostota:** zwykły HTML, CSS i JavaScript, bez dodatkowych bibliotek.

## Jak to działa

Panel łączy się z urządzeniami przez **WebHID**, czyli wbudowaną w przeglądarkę obsługę sprzętu USB. Odpytuje urządzenie o jego funkcje i wyświetla tylko te, które dany model obsługuje. Każda marka ma osobny sterownik, więc [łatwo dodać kolejną](docs/STEROWNIKI.md). Nieznaną myszkę panel rozpozna i pomoże zgłosić, ale niczego w niej nie zmieni.

## Obsługiwany sprzęt

| Myszki | Modele |
|---|---|
| **Logitech** | PRO X Superlight 2, G Pro\*, G305\*, G502\*, MX Master\* i inne z HID++ 2.0\* |
| **Razer**\* | DeathAdder, Viper, Basilisk, Naga, Orochi, Cobra |
| **SteelSeries**\* | Rival, Sensei, Aerox, Prime |
| **ASUS**\* | ROG Gladius, Keris, Harpe, Chakram, Pugio, Strix, TUF Gaming |
| **Roccat**\* | Kone, Kova, Tyon, Nyth, Kain, Burst Core |
| **Glorious i podobne**\* | Model O, Model D, Genesis Xenon 770, Dream Machines DM5 Blink |
| **Pulsar, Lamzu, VGN, VXE, ATK**\* | X2, Xlite, Atlantis, Dragonfly, MAD R, A9 |
| **Corsair**\* | M65, Sabre, Scimitar, Harpoon, Katar, Glaive (część tylko do podglądu) |
| **HyperX**\* | Pulsefire Haste 2, Haste Wireless, Dart |
| **Inne**\* | Endgame Gear 8k, Keychron, Attack Shark X11, Microsoft IntelliMouse, Mars Gaming MM4, Etekcity Scroll Alpha |

| Słuchawki | Modele |
|---|---|
| **HyperX** | Cloud III Wireless, Cloud III\*, Cloud III S\*, Cloud II Wireless\*, Cloud II Core\*, Cloud Alpha Wireless\*, Cloud Flight\* |

\* wsparcie eksperymentalne. Zakres funkcji zależy od modelu, a niektóre są tylko do podglądu.

## English

**A lightweight browser-based control panel for gaming mice of many brands and HyperX headsets.** It detects the brand and model over WebHID and shows only the settings it supports: DPI, polling rate, button mapping, onboard profiles, battery level, mic mute, sidetone and auto power-off. It runs locally and sends nothing to the internet. The interface is in Polish. [Open the panel](https://czilera1.github.io/logitech-hyperx-panel/) in a Chromium-based browser; on Linux, run the command above once to allow USB access.

---

Licencja [MIT](LICENSE). Projekt niezależny, niezwiązany z producentami sprzętu. Napisany z pomocą [Claude](https://claude.com/claude-code). Protokoły opracowano na podstawie projektów [libratbag](https://github.com/libratbag/libratbag), [openrazer](https://github.com/openrazer/openrazer), [rivalcfg](https://github.com/flozz/rivalcfg), [ckb-next](https://github.com/ckb-next/ckb-next), [Solaar](https://github.com/pwr-Solaar/Solaar), [HyperHeadset](https://github.com/LennardKittner/HyperHeadset) i [HeadsetControl](https://github.com/Sapd/HeadsetControl). Źródło dla każdego modelu jest zapisane w plikach `js/mice`.
