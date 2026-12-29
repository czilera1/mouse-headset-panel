# Jak dodać markę lub model myszki

Każda marka to jeden plik `js/mice/<marka>.js` i testy w `tests/mice/<marka>.js`. Pliki to zwykłe skrypty (bez `import`), dlatego nazwy na najwyższym poziomie muszą być unikalne: zamknij wszystko w `{ … }`, a na zewnątrz wystaw tylko `addMouseDriver`.

```js
{
class Przyklad extends MouseDriver{
  constructor(d,model){super(d,model);this.caps={…}}
  async read(){…return{stages:[800,1600],active:0,rate:1000,buttons:['left','right'],extra:{debounce:4}}}
  async write(next){…}
  async battery(){return{pct:80,chg:false}}
}
addMouseDriver({id:'przyklad',brand:'Przykład',vendorIds:[0x1234],
  models:{'1234:abcd':{name:'Mysz X',write:true,source:'libratbag'}},
  usable:(d,model)=>hasOut(d,3), create:(d,model)=>new Przyklad(d,model)});
}
```

## caps: co model potrafi
Panel pokazuje tylko to, co jest w `caps`.
- `stages`: `{max, min:1, ranges:[[od,do,krok],…]}` (format jak w `snap()` z `js/hidpp.js`); `fixed:true`, gdy liczby poziomów nie da się zmienić
- `rates`: lista Hz
- `lod`: `[[wartość,'Niska'],…]`
- `buttons`: `{names:['Lewy',…], actions:['left',…], keys:true}`; działania to klucze `ACTION_NAMES` z `core.js`, `key:MM:KK` albo `raw:…` dla nieznanych
  - `defaults`: układ fabryczny (działania w kolejności `names`), gdy myszka przyjmuje tylko cały układ naraz i nie oddaje obecnego
  - `mods`: ile najwyżej modyfikatorów (Ctrl, Shift, Alt, Meta) może mieć klawisz; `0` to sam klawisz, brak pola to bez limitu
- `profiles`: `{count, active}`; wybór przez `await driver.useProfile(i)`
- `extra`: `[{key,label,note,type:'check'|'select'|'range',options:[[wartość,'nazwa']],min,max,step}]`; wartości w `state.extra[key]`
- `blind`: lista pól, których urządzenie nie pozwala odczytać (np. `['stages','rate']`). W stanie mają wtedy `null`, a panel wysyła je dopiero, gdy ktoś je ustawi.

`name` i `caps` można uzupełnić dopiero w `open()` (np. gdy model poznajemy po wersji oprogramowania albo za odbiornikiem), a `caps` także w `read()`.
`state.active` może być `null`, gdy myszka nie podaje startowego poziomu. Bez pola `active` panel nie pokazuje jego wyboru.

## Tylko podgląd
Powód piszemy po polsku, jednym zdaniem dla użytkownika.
- `model.why`: znany z góry, w opisie modelu z `write:false`.
- `driver.locked`: ustalany po połączeniu (np. nieznana długość danych). Sterownik ustawia wtedy też `this.model={...this.model,write:false}`, a `write()` i `useProfile()` odmawiają.

## Zasady bezpieczeństwa
1. `open()`, `read()` i `battery()` wysyłają **tylko zapytania**. Nic nie może zmienić ustawień.
2. `write(next)` porównuje `next` ze stanem z odczytu i wysyła tylko różnice. Bajtów, których nie rozumiesz, nie zmieniaj: weź je z odczytu.
3. Po zapisie odczytaj z powrotem, jeśli urządzenie na to pozwala. Gdy wynik się różni, przywróć poprzedni stan i rzuć błąd po polsku.
4. Sprawdź dane przed użyciem (zakres DPI, suma kontrolna, długość). Jeśli wyglądają inaczej, niż oczekujesz, rzuć błąd zamiast zgadywać.
5. Nie pozwól zapisać układu bez lewego kliknięcia.
6. `write:true` tylko, gdy format zapisu dla **tego** numeru USB wynika z istniejącego otwartego projektu. Inaczej `write:false` (sam podgląd).
7. Nigdy nie wysyłaj poleceń aktualizacji oprogramowania, trybu bootloadera ani resetu fabrycznego.
8. `verified:true` w modelu tylko po sprawdzeniu na prawdziwym sprzęcie.

## Co wolno stronie (Chromium)
Sprawdzone w kodzie Chromium (`services/device/hid`, `hid_report_utils.cc`).
- W kolekcjach zwykłej myszki i klawiatury (strona 1, użycia 1, 2, 6, 7) zablokowane są raporty **wejściowe i wyjściowe**. Raporty **feature są dostępne**. Strona 7, sterowanie systemem i FIDO są zablokowane w całości.
- Zablokowanych raportów nie ma w `d.collections`, więc w `usable` wystarczy `hasOut(d,id)` albo `hasFeature(d,id)`. Nie odrzucaj urządzenia tylko dlatego, że ma stronę 1.
- `receiveFeatureReport` zwraca numer raportu jako pierwszy bajt, ale nie dla raportu 0. `HidLink` już go usuwa.
- Raport 0 działa tylko w urządzeniach bez numerów raportów, a niezerowy tylko w tych z numerami.
- Windows łączy kolekcje jednego interfejsu USB w jedno urządzenie, a długości raportów wyrównuje do najdłuższego w kolekcji. Odpowiedź może więc być dłuższa, niż mówi protokół: sprawdzaj minimalną długość, nie dokładną.
- Za krótki raport feature Windows odrzuca, a Chromium go nie dopełnia. Wysyłaj przez `HidLink`, który dopełnia zerami do długości z opisu.

## Prawa autorskie
Projekt jest na licencji MIT. Z projektów na GPL (np. openrazer, ckb-next, Solaar) bierz tylko fakty o protokole: numery, układ bajtów. Kod pisz od zera.
W polu `source` podaj, skąd wiadomo, jak działa model.
