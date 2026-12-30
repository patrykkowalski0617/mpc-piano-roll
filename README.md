# MPC Piano Roll

Wszystkie strojone ścieżki projektu **Akai MPC 3** na jednym piano rollu, w kolorach tracków z MPC. MPC 3 pokazuje w edytorze jeden track naraz, a tu widać całą harmonię i rejestry razem.

Narzędzie **tylko czyta** pliki projektów `.xpj` i ustawienia MPC 3. Niczego w nich nie zmienia i działa lokalnie (`localhost`).

## Instalacja (Windows)

Wiersz polecenia `cmd`, wymagany Git:

```bat
git clone https://github.com/patrykkowalski0617/mpc-piano-roll.git "%USERPROFILE%\mpc-piano-roll" && "%USERPROFILE%\mpc-piano-roll\INSTALUJ.bat"
```

Potem nic nie trzeba robić: narzędzie startuje w tle z Windows i otwiera okno, gdy uruchomisz MPC 3. Ręcznie otwiera je skrót **MPC Piano Roll** na pulpicie.

Odinstalowanie: `ODINSTALUJ.bat`.

## Działanie

- Widok odświeża się po każdym **Save** (z MPC One lub z MPC 3), także po zapisie jako nowa wersja.
- Pokazywane są tracki **plugin** i **keygroup**. Programy Drum i pluginy DrumSynth są pomijane.
- Wyciszone tracki są przygaszone.

| Akcja | Efekt |
|---|---|
| dwa palce na touchpadzie / kółko | przewijanie (Shift + kółko: w bok) |
| szczypnięcie / Ctrl + kółko | zoom w obu kierunkach wokół kursora |
| Ctrl + Shift + kółko / Alt + kółko | zoom tylko w poziomie / tylko w pionie |
| przeciąganie siatki | przesuwanie |
| przeciąganie linijki / klawiatury | zoom w poziomie / w pionie |
| dwuklik / Dopasuj | cała sekwencja w oknie |
| klik / prawy klik w nazwę tracka | ukryj-pokaż / tylko ten |
| Transpozycje | tabela przesunięć każdego tracka, z ręczną poprawką |
| rozróżnij te same kolory | ten sam kolor z MPC, inny wzór |

## Wysokość dźwięku

Nuty są rysowane tam, gdzie brzmią: zapis + transpozycja sekwencji, tracka, programu i keygroupu (także `coarseTune`).
Ustawień oktaw i stroju wewnątrz wtyczek (Hype, Odyssey, Electric) nie da się wiarygodnie odczytać z pliku.
Kilka tracków ma wartości zmierzone z eksportu audio wersji v-26 (po zmianie ustawień wtyczki mogą być nieaktualne). Tracki ze znakiem **?** są niesprawdzone: poprawkę w półtonach wpisuje się w tabeli **Transpozycje**.

## Ograniczenia

- Niezapisane zmiany nie są widoczne.
- Otwarcie starszego projektu bez zapisu jest wykrywane z listy ostatnich projektów MPC. Gdyby to nie zadziałało, wybierz projekt z listy **Projekt**.
- Warstwy oktawowe w brzmieniu i pitch bend nie są rysowane.

## Pliki

| Plik | Rola |
|---|---|
| `app/server.ps1` | obserwuje MPC i projekty, serwuje widok na `localhost:47333` |
| `app/index.html` | piano roll |
| `app/run.vbs` | uruchamia serwer bez okna konsoli |
| `INSTALUJ.bat` | kopiuje program do `%LOCALAPPDATA%\MPCPianoRoll`, dodaje autostart i skrót |
| `URUCHOM-WSZYSTKO.bat` | instaluje i wysyła ten folder do repozytorium |

## Wymagania

Windows 10/11, MPC 3, przeglądarka Edge lub Chrome.
