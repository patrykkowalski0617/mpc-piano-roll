# MPC Piano Roll

Wszystkie tracki projektu **Akai MPC 3** na jednym piano rollu, w kolorach tracków z MPC. MPC 3 pokazuje w edytorze jeden track naraz, a tu widać całą harmonię, akordy, skalę i rejestry razem.

Zmiany (nuty, kolory) narzędzie zapisuje jako **nową kopię** projektu; plik nadpisuje tylko na wyraźne „Zapisz w tym pliku” (z kopią zapasową). Ustawień MPC 3 nie zmienia. Działa lokalnie (`localhost`).

## Instalacja (Windows)

Wiersz polecenia `cmd`, wymagany Git:

```bat
git clone https://github.com/patrykkowalski0617/mpc-piano-roll.git "%USERPROFILE%\mpc-piano-roll" && "%USERPROFILE%\mpc-piano-roll\INSTALUJ.bat"
```

Potem nic nie trzeba robić: narzędzie startuje w tle z Windows i otwiera okno, gdy uruchomisz MPC 3. Ręcznie otwiera je skrót **MPC Piano Roll** na pulpicie.

Odinstalowanie: `ODINSTALUJ.bat`.

## Działanie

- Widok odświeża się po każdym **Save** (z MPC One lub z MPC 3). Dopóki masz niezapisane zmiany, nie przeładowuje się sam.
- Lista pokazuje tracki z numerem z MPC i ikoną typu; przełączniki **Melodyczne** / **Rytmiczne**. Perkusja ma własne wiersze pod nutami.
- Nad siatką akordy takt po takcie; przycisk z tonacją otwiera skalę, wszystkie akordy i odstępstwa.
- **Zapisz kopię** tworzy nową wersję obok oryginału (z `_[ProjectData]`): nuty, bend i kolory; wyciszenia tylko po zaznaczeniu „z wyciszeniami”.
- Wyciszone nuty są blade i nie grają. Pod każdym trackiem pasek pokazuje poziom dźwięku.

### Numery wersji kopii

`v-36-1-0` = duża-zmiana-poprawka (stare `v-36` to 1-36-0; myślniki, bo MPC nie przyjmuje kropek). Numer wybierasz obok przycisków zapisu.

| Liczba | Kiedy |
|---|---|
| pierwsza | duża przebudowa (aranż, tempo, tonacja) |
| druga (domyślnie) | zamierzona zmiana w muzyce: nowy track, nuty, bend, brzmienie, mute w aranżu |
| trzecia | poprawka techniczna, czego nie da się zrobić w MPC (kolory, naprawa pliku) |
- Skill **Kolory** (`skills/mpc-kolory`) przypisuje kolory według roli tracka; ocenia Claude, przypisania pamięta `paleta.json` w `%USERPROFILE%\.claude\skills\mpc-kolory`.
- **Skille** otwierają okno Claude Code z wybranym skillem MPC i bieżącym projektem (wymaga rozszerzenia Claude Code i zalogowanej subskrypcji).

| Akcja | Efekt |
|---|---|
| dwa palce na touchpadzie / kółko | przewijanie (Shift + kółko: w bok) |
| szczypnięcie / Ctrl + kółko | zoom w obu kierunkach wokół kursora |
| Ctrl + Shift + kółko / Alt + kółko | zoom tylko w poziomie / tylko w pionie |
| dwuklik / Dopasuj | cała sekwencja w oknie |
| klik w nazwę tracka | tylko ten track i rysowanie w nim (drugi klik: wszystkie) |
| oko / prawy klik w tracku | ukryj-pokaż |
| M / S przy tracku | mute / solo (dowolnie wiele); do kopii trafia mute, gdy zaznaczone „z wyciszeniami” |
| Czyść solo / Czyść mute | wyłącza wszystkie sola / muty (także te z projektu) |
| przeciągnięcie nuty / jej prawej krawędzi | przesunięcie i transpozycja / długość (Alt: bez siatki) |
| V lub Shift + przeciągnięcie / Shift + klik | zaznaczanie wielu nut (tylko w edytowanym tracku) |
| F5 | odświeżenie (po instalacji okno robi to samo; wersja jest w stopce) |
| kwadrat koloru przy tracku | wybór jednego z 24 kolorów MPC (kropka = zajęty); trafia do pliku z kopią |
| E / Gumka | usuwanie nut kliknięciem lub przeciągnięciem |
| Ctrl+C, Ctrl+V / Kopiuj, Wklej | kopia zaznaczonych nut: Ctrl+V w miejscu kursora, przycisk zaraz za oryginałem |
| Delete / Wyczyść | usunięcie zaznaczonych nut |
| Zapisz w tym pliku (dwa kliknięcia) | zapis bez nowej wersji; poprzednia zawartość w `%LOCALAPPDATA%\MPCPianoRoll\backup` |
| Skille (dane dla skilla) | aplikacja zapisuje `%USERPROFILE%\MPCPianoRoll\kontekst\<projekt>.md`: brzmiące wysokości, akordy, pady, zaznaczenie |
| Skille → Otwórz w | Claude na pulpicie (polecenie wpisane, wysyłasz Enterem) albo okno wiersza poleceń |
| Skille → Model | model Claude dla uruchamianego skilla (domyślny, Fable, Opus, Sonnet, Haiku) |
| Q / Do siatki | wyrównanie zaznaczonych nut do wybranej siatki (1/1–1/64, także triole) |
| B (Rysuj) + przeciągnięcie | nowa nuta w uzbrojonym tracku |
| prawy klik w nutę / Delete | usunięcie |
| strzałki (z Shift: oktawa) | przesuwanie zaznaczonej nuty |
| Ctrl + Z / Ctrl + Y | cofnij / ponów |
| spacja / Shift + spacja | graj–stop / graj od początku |
| klik w linijkę taktów | ustawienie startu |
| przeciągnięcie po numerach taktów / L | zaznaczenie pętli (całe takty) / włącz–wyłącz pętlę |
| N / U + prostokąt | wyciszenie / przywrócenie nut uzbrojonego tracka |
| P + przeciągnięcie po nucie | rysowanie pitch bendu (prawy przycisk zeruje) |

Odtwarzacz to podgląd. Programy Drum, keygroupy z samplami i klipy audio grają **samplami z projektu** (folder `_[ProjectData]`) z uwzględnieniem Start/End pada, stroju, warstw velocity, one-shot i mute groups; ich poziomy są wyrównane do pianina. Wtyczki i keygroupy oscylatorowe grają samplami fortepianu [Salamander Grand Piano](https://tonejs.github.io/audio/salamander/) (Alexander Holm, CC-BY; bez internetu prosty syntezator), DrumSynth dźwiękami syntetycznymi. Nie są odtwarzane: brzmienia wtyczek, efekty, filtry, obwiednie, warp (time-stretch) i reverse. Przełącznik **Głośność odsłuchu**: **Równa** (domyślnie) wyrównuje wszystko do pianina, pomija velocity i suwaki, a unisono z kilku tracków gra raz; **Z projektu** bierze velocity i suwaki tracków, padów i warstw (0,708 = poziom domyślny). Automatyka głośności nie jest czytana, a poziomu samych wtyczek nie da się odtworzyć.

## Wysokość dźwięku

Nuty są rysowane tam, gdzie brzmią: zapis + transpozycja sekwencji, tracka, programu, keygroupu (także `coarseTune`) oraz Transpose w Hype i Transpose/Coarse w Odyssey, czytane ze stanu wtyczki w pliku.
Znak **?** oznacza przypadek niepewny (nieznana wtyczka lub efekt zmieniający wysokość); poprawkę w półtonach wpisuje się w tabeli **Transpozycje**.

## Ograniczenia

- Niezapisane w MPC zmiany nie są widoczne.
- Pitch bend jest rysowany linią na nucie i słychać go w odtwarzaczu. Zakres keygroupu pochodzi z projektu, dla wtyczek przyjęte ±2 półtony (do zmiany w **Transpozycje**). Linii nie da się jeszcze edytować.
- Drugi oscylator w interwale i efekty zmieniające wysokość nie są przeliczane.

## Pliki

| Plik | Rola |
|---|---|
| `app/server.ps1` | obserwuje MPC i projekty, serwuje widok na `localhost:47333` |
| `app/index.html` | piano roll |
| `app/music.js` | strojenie wtyczek, akordy i skala, zapis `.xpj` do kopii |
| `app/player.js` | odtwarzacz |
| `app/editor.js` | edycja nut |
| `app/run.vbs` | uruchamia serwer bez okna konsoli |
| `INSTALUJ.bat` | kopiuje program do `%LOCALAPPDATA%\MPCPianoRoll`, dodaje autostart i skrót |

## Wymagania

Windows 10/11, MPC 3, przeglądarka Edge lub Chrome.
