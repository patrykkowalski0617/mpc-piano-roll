---
name: mpc-kolory
description: Koloruje tracki projektu MPC (.xpj) według ich roli w utworze (bas, stopa, akordy, lead itd.), tak żeby te same rzeczy miały te same kolory między projektami. Użyj przy 'pokoloruj tracki', 'unikalne kolory', 'kolory według szablonu'.
---

# Kolory tracków według roli

Rolę tracka oceniasz sam (to nie jest zadanie dla reguł). Skrypt tylko czyta projekt i zapisuje kopię.
Skrypt i szablon leżą w katalogu tego skilla.

1. `node "<katalog>/kolory.js" opis "<projekt.xpj>"` wypisuje dla każdego tracka: nazwę, typ, instrument, sample,
   liczbę nut, ile nut gra naraz, rejestr, długość nut i obecny kolor.
2. Przeczytaj `paleta.json`: `role` (kolory dla ról) i `zapamietane` (przypisania z poprzednich projektów).
3. Ustal rolę każdego tracka. Kolejność wskazówek: `zapamietane` po nazwie, potem po instrumencie, potem nazwa,
   program i sample, na końcu nuty (akordy = kilka naraz i długie, bas = nisko i pojedynczo, lead = jedna linia wysoko,
   arp = krótkie i gęste).
4. Każdy track dostaje inny kolor. Zapamiętany kolor wygrywa, o ile nie jest już zajęty. Pozostałe tracki tej samej
   roli biorą kolejne kolory z listy roli. Track MIDI wysyłany do instrumentu ma tę samą rodzinę co instrument.
5. Pokaż użytkownikowi krótką tabelę: track, rola, kolor. Przy niepewnej roli zapytaj. Zapisuj dopiero po zgodzie.
6. Zapisz mapę `{"Nazwa tracka": "#rrggbb"}` do pliku tymczasowego i uruchom
   `node "<katalog>/kolory.js" zastosuj "<projekt.xpj>" "<mapa.json>"`. Powstaje nowa wersja (poprawka), oryginał zostaje.
7. Dopisz do `paleta.json` w `zapamietane` przypisania po nazwie tracka i po instrumencie (`nazwa:...`, `instrument:...`).
   Poprawki użytkownika zawsze nadpisują to, co było.

Rodziny kolorów mają być czytelne na pierwszy rzut oka:
- rytm i bas (czerwienie, róże): stopa, bas, werbel, hihat, perkusja;
- akordy i melodia (pomarańcze, żółcie): akordy, melodia, lead, arpeggio, wokal;
- dziwne sample (chłodne): efekty, szumy, audio.

Nie rozjaśniaj ani nie przyciemniaj kolorów poza listą (żółty nie może wyglądać jak beż).
Na koniec poproś, żeby użytkownik wczytał kopię w MPC.
