# MPC Piano Roll

Jeden piano roll ze wszystkimi trackami (perkusja do wyłączenia) projektu MPC 3 (.xpj).
Odpowiadaj po polsku, krótko i konkretnie. Działaj sam, zamiast dawać instrukcje.

## Zasady
- Aplikację zmieniaj tylko za wyraźną zgodą użytkownika w tej sesji. Raport, analiza ani skill muzyczny to nie prośba o zmianę: opisz ją i zapytaj. Pilnuje tego hak `~/.claude/hooks/mpc-zgoda.js` (wpięty w `~/.claude/settings.json`): pierwsza zmiana w sesji pokazuje pytanie o zgodę. Nie obchodź go.
- Oryginalnych projektów MPC (.xpj) nigdy nie zmieniaj. Zapis jako nowa kopia (zgoda użytkownika: kolory, edycje nut). Wyjątek na prośbę użytkownika: przycisk „Zapisz w tym pliku” w aplikacji (dwa kliknięcia, kopia zapasowa w `%LOCALAPPDATA%\MPCPianoRoll\backup`). Claude i skille nadal nie nadpisują projektów.
- Na dysku F: nie usuwaj plików, przenoś do `F:\_DO_USUNIECIA`.
- Obsługa ma być maksymalnie bezobsługowa (autostart z MPC 3, śledzenie bieżącego projektu i zapisów).

## Pliki i uruchamianie
- `app/server.ps1` lokalny serwer (localhost:47333), `app/index.html` interfejs, `app/music.js` (strojenie, akordy, zapis xpj), `app/player.js`, `app/editor.js`, `app/run.vbs`, `app/icon.ico`. `skills/mpc-kolory` to własny skill (kolory wg roli), instalator kopiuje go do `~/.claude/skills`.
- `INSTALUJ.bat` kopiuje `app/` do `%LOCALAPPDATA%\MPCPianoRoll`, tworzy skróty i otwiera okno. Po każdej zmianie w `app/` uruchom go.
- GitHub: https://github.com/patrykkowalski0617/mpc-piano-roll (gałąź `main`).

## Wymagania użytkownika
- Kolor tracka dokładnie jak w MPC; ten sam kolor rozróżniany wzorem, nie inną barwą.
- Nuty w wysokości brzmiącej: transpozycje sekwencji, tracka, programu, keygroupu (instrument i warstwy) oraz oktawy/strój wewnątrz wtyczek.
- Zoom i przewijanie w obu osiach, touchpad i mysz.
- Klawiatura fortepianu i ikona według proporcji z https://github.com/patrykkowalski0617/react-piano-keyboard.

## Stan
- Po każdej zmianie zawsze otwarte nowe okno (robi to `INSTALUJ.bat`); użytkownik ogląda ostatnie. W stopce i tytule okna `MPC Piano Roll vX.Y.Z` z `app/version.txt`; starsze okna odświeżają się same.
- Przy każdej zmianie w `app/` podbij `app/version.txt` (SemVer): duża przebudowa X, nowa funkcja Y, poprawka Z.
- Kolory: 24 barwy zebrane z projektów użytkownika (oficjalnej listy MPC nie znaleziono). `kolory.js proponuj` pokazuje je w aplikacji, do pliku trafiają z zapisem. Zapisane w MPC nie sprawdzone.
- Siatka 1/1-1/64 + triole: pełnej listy Timing Correct z MPC 3 nie udało się potwierdzić w dokumentacji.
- Strojenie czytane z pliku (`Music.pluginShift`): Hype Transpose, Odyssey przełącznik + Coarse VCO, Electric nie ma. Zasięg ±2 oktawy przełącznika Odyssey to założenie, niesprawdzone słuchem (`Odyssey solo` = -24).
- Nazwy nut jak w MPC: MIDI 60 = C3.
- Nie sprawdzone: otwarcie zapisanej kopii w samym MPC 3, przyciski skilli (klik), dźwięk odtwarzacza, prawdziwy touchpad.
- Przyciski skilli uruchamiają Claude Code (subskrypcja, bez API); skille pisane pod Cowork, launcher dodaje im instrukcję i plik z danymi (`app/context.js` → `%USERPROFILE%\MPCPianoRoll\kontekst`; pliki dla aplikacji Claude trzymać poza AppData).

## Wersjonowanie kopii
- `v-36-1-0` = duża przebudowa - zamierzona zmiana w muzyce - poprawka techniczna (czego nie da się zrobić w MPC). Stare `v-36` = 1-36-0, nowe projekty od `v-1-0-0`. Myślniki, nie kropki (MPC ich nie przyjmuje). Logika w `Get-VersionName` (`app/server.ps1`), ta sama reguła w notce dla skilli.

## Cel (słowami użytkownika, skrótowo)
- "Wszystkie tracki na jednym piano rollu", w kolorach tracków; perkusja i pozostałe tracki też, z przełącznikami melodyczne/rytmiczne. MPC 3 nie pokazuje tego sam.
- Ma działać przy zapisie z MPC One (bez klawiatury) i z MPC 3, bez ręcznego odświeżania i wybierania plików.
- Jak najmniej udziału użytkownika, także przy instalacji i Gicie.

## Jak to działa
- Serwer pilnuje `recentProject1..10` w `%APPDATA%\Akai\MPC 3\MPC 3.settings` (zmiana = wczytano projekt) i mtime plików .xpj (nowszy = zapisano). Endpointy: `/`, `/state`, `/project?id=`. Stan w `state.txt`.
- Okno (Edge/Chrome `--app`) otwiera się przy starcie procesu `MPC 3` i ze skrótu na pulpicie.
- `index.html` czytany przy każdym żądaniu; przeglądarka sama rozpakowuje .xpj i sprawdza stan co 1,5 s.

## Format .xpj (potrzebne fragmenty)
- gzip: nagłówek tekstowy + JSON `{"data":...}`. 960 pulsów = ćwierćnuta, 3840 = takt 4/4.
- `data.tracks[]`: name, colour (0xRRGGBB), transposition, mute, program{type, transpose, plugin, keygroup, drum, mixable.mute}. type: 0 drum, 1 keygroup, 3 plugin, 6 audio. DrumSynth to plugin, ale perkusja.
- `data.sequences[].value`: transposition, lengthBars, locators, `trackClipMaps[0][]` (key = nazwa tracka) z `eventList.events[]` (type 3 = nuta).
- Keygroup: `program.keygroup.transpose`, `program.drum.instruments[].coarseTune`, warstwy `layersv`/`layers`: `coarseTune`, `pitch`.

## Strojenie wtyczek: co już zbadane
- Projekt testowy: `F:\2026\Remakes\rining\02#12 v-36.xpj`; stemy z v-26 w `stems tune A` (sekwencja Mother, 69 BPM).
- Stan pluginu: JUCE base64 `<bajty>.<znaki>`, alfabet `.A-Za-z0-9+`, bity od najmłodszego.
- Odyssey: rekordy po 12 bajtów (tag 4 znaki, uint32, float32 pod offsetem +8). `ooct` 0/0,5/1 = -24/0/+24; `1crs`/`2crs` środek 0,4209, oktawa 0,1531; `pfm2`/`pfm3` poziomy VCO w filtrze (brany głośniejszy).
- Hype: po znaczniku 0x2711..0x2713 i uint32 78 idzie 78 floatów; indeks 63 = Transpose, półtony = round((v-0,5)*72). Mapa parametrów: `C:\ProgramData\Akai\MPC 3\Synths\AIR Music Technology - MPC - Hype\Plugin Skins`.
- Pitch bend: event `type` 1, `automation.parameter` 128, `note` 256 (track) lub numer nuty; `value` 0,5 = zero. Zakres: `program.keygroup.pitchBendPositiveRange`/`NegativeRange`, dla wtyczek przyjęte 2.
- Sample: `<projekt>_[ProjectData]/<sampleFile>`; fragment pada = warstwa `sliceInfo.Start/End` (ramki pliku), 0/0 = cały. Pad nuty: `program.padNoteMap.noteForPad`. `triggerMode` 0 = one-shot. Track MIDI: instrument w `data.midiSendDestinations`. Klip audio: event `type` 4.
- Zapis .xpj: nie serializuj całego JSON od nowa (długie inty), podmieniaj fragmenty tekstu; gzip musi mieć nagłówek tekstowy w osobnym bloku deflate (`Music.gzipMPC`).
- Pomiar: MPC 3 > File > Export > As Audio Mixdown z "Separate tracks"; eksport idzie w tempie transportu. Porównać energię przy zapisanej nucie -24/-12/0/+12 (MIDI 60 = 261,6 Hz).
- Poprawki ręczne z UI siedzą w localStorage (klucz: track|plugin|preset|wartość z pliku).

## Pułapki z poprzedniej pracy
- Nie zakładaj narzędzia w folderze projektów muzycznych; jego miejsce to `F:\MPC Tools\MPC Piano Roll`.
- Mocne rozjaśnianie/przyciemnianie kolorów zostało odrzucone (żółty nie może wyglądać jak beż).
- Poprzednia klawiatura i ikona były źle narysowane. Geometria: z przodu 7 białych równej szerokości, z tyłu 12 równych pól; czarne w polach 1, 3, 6, 8, 10.

## Testy
`app/server.ps1 -NoBrowser -Settings <testowy settings>` + Playwright na `http://localhost:47333/`. Na Linuksie (pwsh) bez błędów w konsoli; pod Windows sprawdzony tylko zrzut ekranu, konsola nie.
