# MPC Piano Roll

Jeden piano roll ze wszystkimi strojonymi trackami (pluginy i keygroupy, bez perkusji) projektu MPC 3 (.xpj).
Odpowiadaj po polsku, krótko i konkretnie. Działaj sam, zamiast dawać instrukcje.

## Zasady
- Projektów MPC (.xpj) nigdy nie zmieniaj, tylko czytaj.
- Na dysku F: nie usuwaj plików, przenoś do `F:\_DO_USUNIECIA`.
- Obsługa ma być maksymalnie bezobsługowa (autostart z MPC 3, śledzenie bieżącego projektu i zapisów).

## Pliki i uruchamianie
- `app/server.ps1` lokalny serwer (localhost:47333), `app/index.html` cały interfejs, `app/run.vbs`, `app/icon.ico`.
- `INSTALUJ.bat` kopiuje `app/` do `%LOCALAPPDATA%\MPCPianoRoll`, tworzy skróty i otwiera okno. Po każdej zmianie w `app/` uruchom go.
- GitHub: https://github.com/patrykkowalski0617/mpc-piano-roll (gałąź `main`).

## Wymagania użytkownika
- Kolor tracka dokładnie jak w MPC; ten sam kolor rozróżniany wzorem, nie inną barwą.
- Nuty w wysokości brzmiącej: transpozycje sekwencji, tracka, programu, keygroupu (instrument i warstwy) oraz oktawy/strój wewnątrz wtyczek.
- Zoom i przewijanie w obu osiach, touchpad i mysz.
- Klawiatura fortepianu i ikona według proporcji z https://github.com/patrykkowalski0617/react-piano-keyboard.

## Stan
- Wewnętrznego strojenia Hype / Odyssey / Electric nie umiemy odczytać z pliku. `MEASURED` w `index.html` to wartości zmierzone z eksportu audio projektu 02#12 v-26 (Bass organs +12, Chord 0, Organ 0, Bell 0); ustawienia Hype od tego czasu się zmieniły.
- Odyssey niesprawdzone (eksport `Odyssey solo` był cichy). Do zmierzenia z osobnych ścieżek; użytkownik może wpisać poprawkę w "Transpozycje".
- Nazwy nut jak w MPC: MIDI 60 = C3.
- Instalacja i widok działają pod Windows 10 (2026-12-30). Nie sprawdzone na prawdziwym touchpadzie.

## Cel (słowami użytkownika, skrótowo)
- "Wszystkie tracki na jednym piano rollu", w kolorach tracków; pominąć perkusjonalia. MPC 3 nie pokazuje tego sam.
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
- Odyssey: rekordy po 12 bajtów (tag 4 znaki, uint32, float32 pod offsetem +8). Tagi: `ooct` (przełącznik oktawy), `1crs`/`2crs` (strój VCO), `1fin`/`2fin`, `1alf`, `2syn`. Przeliczenie na półtony nieznane.
- Hype: nagłówek `SmartSynth`, nazwa presetu, potem floaty bez nazw. Parametr oktawy nie znaleziony (prawdopodobnie Macro Pitch/Octave).
- Pomiar: MPC 3 > File > Export > As Audio Mixdown z "Separate tracks"; eksport idzie w tempie transportu. Porównać energię przy zapisanej nucie -24/-12/0/+12 (MIDI 60 = 261,6 Hz).
- Poprawki ręczne z UI siedzą w localStorage (klucz: track|plugin|preset, dla Odyssey także odcisk strojenia).

## Pułapki z poprzedniej pracy
- Nie zakładaj narzędzia w folderze projektów muzycznych; jego miejsce to `F:\MPC Tools\MPC Piano Roll`.
- Mocne rozjaśnianie/przyciemnianie kolorów zostało odrzucone (żółty nie może wyglądać jak beż).
- Poprzednia klawiatura i ikona były źle narysowane. Geometria: z przodu 7 białych równej szerokości, z tyłu 12 równych pól; czarne w polach 1, 3, 6, 8, 10.

## Testy
`app/server.ps1 -NoBrowser -Settings <testowy settings>` + Playwright na `http://localhost:47333/`. Na Linuksie (pwsh) bez błędów w konsoli; pod Windows sprawdzony tylko zrzut ekranu, konsola nie.
