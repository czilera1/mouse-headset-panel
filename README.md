# sigma-panel

Lokalny panel do myszek **Logitech** i słuchawek **HyperX**, w przeglądarce. Sam rozpoznaje model i pokazuje tylko to, co dany sprzęt obsługuje. Nie wymaga G HUB ani NGENUITY i nie wysyła niczego do internetu.

*[English below](#english)*

> Projekt nieoficjalny, niezwiązany z Logitech, HyperX ani HP. Używasz go na własną odpowiedzialność.

## Co potrafi

**Myszki Logitech**
- bateria, rodzaj połączenia, DPI i częstotliwość odświeżania
- edycja profili w pamięci myszki: poziomy DPI, odświeżanie, przyciski i czasy usypiania
- kopia pamięci do pliku i przywracanie
- wybór myszki, gdy do jednego odbiornika podłączonych jest kilka

Przed pierwszym zapisem kopia pobiera się sama. Po każdym zapisie panel odczytuje dane z powrotem, a gdy coś się nie zgadza, przywraca poprzednie.

**Słuchawki HyperX** (zależnie od modelu)
- bateria i ładowanie
- wyciszenie mikrofonu, odsłuch własnego głosu, automatyczne wyłączanie, komunikaty głosowe

## Obsługiwany sprzęt

Na prawdziwym sprzęcie sprawdzone są **tylko dwa modele**. Resztę testowaliśmy na symulacji napisanej według innych otwartych projektów.

### Myszki Logitech (HID++ 2.0 i nowsze)

| Pamięć myszki | Przykłady | Co działa | Sprawdzone |
|---|---|---|---|
| format 7 | PRO X Superlight 2 | edycja profili | **odczyt na prawdziwej myszce**, zapis tylko na symulacji |
| formaty 1–5 | G305, G502, G Pro | edycja profili | tylko symulacja |
| brak pamięci profili | MX Master, MX Ergo | DPI i odświeżanie na żywo, jeśli myszka na to pozwala | tylko symulacja |
| inny format | | tylko podgląd, bez zapisu | tylko symulacja |

### Słuchawki HyperX

| Model | USB (producent:produkt) | Sprawdzone |
|---|---|---|
| Cloud III Wireless | `03f0:05b7`, `03f0:0c9d` | **prawdziwe słuchawki** (`05b7`) |
| Cloud III S Wireless | `03f0:06be`, `03f0:02cc` | tylko symulacja |
| Cloud III (przewodowe) | `03f0:089d`, `03f0:03cc` | tylko symulacja, sam odsłuch głosu |
| Cloud II Core Wireless | `03f0:069f`, `03f0:0995` | tylko symulacja |
| Cloud II Wireless (HP) | `03f0:1718`, `03f0:018b`, `03f0:0d93`, `03f0:0696` | tylko symulacja |
| Cloud II Wireless / Cloud Flight S (Kingston) | `0951:1718`, `0951:0b92`, `0951:16ea`, `0951:16eb` | tylko symulacja |
| Cloud Alpha Wireless | `03f0:1743`, `03f0:1765`, `03f0:098d` | tylko symulacja |
| Cloud Flight | `0e90`, `1749`, `16c4`, `1723` (producent `03f0` lub `0951`) | tylko symulacja, sam podgląd |

## Ograniczenia

- Cloud III S z odbiornikiem `03f0:02cc` na Linuksie może nie podawać danych (pola zostają na „?”). Według projektu HeadsetControl pomaga opcja jądra `usbcore.quirks=03f0:02cc:r` (Linux 7.2 lub nowszy).
- Potrzebna jest przeglądarka oparta na Chromium: Chrome, Brave, Edge, Chromium albo Vivaldi. Firefox i Safari nie mają WebHID.
- Za pierwszym razem trzeba kliknąć „Połącz” i wybrać urządzenie z listy. Potem łączy się samo.
- Myszka, która nie ma jeszcze własnego profilu w pamięci, wymaga jednorazowego zapisania go w G HUB.
- Makra są widoczne, ale nie da się ich edytować. Panel nie zmienia podświetlenia.
- Bardzo stare myszki (HID++ 1.0) nie są obsługiwane.
- Cloud Alpha S i Cloud Alpha 2 Wireless nie są obsługiwane.

## Instalacja (Linux)

Potrzebne są `python3` i przeglądarka oparta na Chromium.

```bash
./install.sh
```

Skrypt kopiuje panel do `~/.local/share/sigma`, dodaje polecenie `sigma` i skrót na pulpicie. Pyta też, czy dodać regułę udev, bez której przeglądarka nie otworzy urządzeń. Tylko ten krok wymaga hasła administratora, a `./install.sh --no-udev` go pomija.

Usuwanie:

```bash
./uninstall.sh
```

**Windows i macOS:** nie sprawdzaliśmy. Możesz uruchomić w folderze projektu lokalny serwer i otworzyć `http://127.0.0.1:8732`:

```bash
python3 -m http.server 8732 --bind 127.0.0.1
```

## Testy

Testy działają w przeglądarce na udawanych urządzeniach, więc nie ruszają prawdziwego sprzętu. Uruchom serwer poleceniem powyżej i otwórz `http://127.0.0.1:8732/tests/index.html`.

## Mój model nie działa

Otwórz zgłoszenie (Issue) i podaj:
- nazwę modelu i numer USB, np. `03f0:05b7` (na Linuksie pokaże go `lsusb`)
- komunikat z panelu
- przy słuchawkach: „Surowe dane ze słuchawek” z dołu strony

Nie wklejaj całego pliku kopii pamięci myszki, bo mogą w nim być Twoje makra.

## Źródła

Protokoły poznaliśmy dzięki tym projektom:
- [libratbag](https://github.com/libratbag/libratbag) i [Solaar](https://github.com/pwr-Solaar/Solaar): HID++ i pamięć myszek Logitech
- [HyperHeadset](https://github.com/LennardKittner/HyperHeadset) i [HeadsetControl](https://github.com/Sapd/HeadsetControl): słuchawki HyperX
- Logi-web: format pliku kopii pamięci myszki

Kod powstał z pomocą [Claude](https://claude.com/claude-code) (Anthropic).

Licencja: [MIT](LICENSE).

## English

A local, browser-based control panel for **Logitech mice** and **HyperX headsets**. It detects the model and shows only what the device supports: battery, DPI, polling rate, buttons, onboard profiles with backup, mic mute, sidetone and auto power-off. Nothing is sent to the internet. The interface is in Polish.

**Tested on real hardware:** Logitech PRO X Superlight 2 (reading only) and HyperX Cloud III Wireless. Everything else, including writing to mouse memory, has been tested only against simulated devices. See the tables above for USB IDs.

**Requirements:** a Chromium-based browser (WebHID) and Python 3. On Linux run `./install.sh`; it asks before adding a udev rule. Windows and macOS are untested.

**Tests:** run `python3 -m http.server 8732 --bind 127.0.0.1` and open `http://127.0.0.1:8732/tests/index.html`.

Unofficial project, not affiliated with Logitech, HyperX or HP. Written with Claude. MIT licensed.
