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
4. Używaj tylko kolorów z `paleta.json` (to kolory tracków dostępne w MPC). Różne rzeczy dostają różne kolory;
   gdy w rodzinie zabraknie wolnych, powtórz kolor w obrębie tej samej roli (aplikacja rozróżnia je wzorem).
   Zapamiętany kolor wygrywa. Track MIDI wysyłany do instrumentu ma tę samą rodzinę co instrument.
5. Pokaż użytkownikowi krótką tabelę: track, rola, kolor. Przy niepewnej roli zapytaj. Zapisuj dopiero po zgodzie.
6. Zapisz mapę `{"Nazwa tracka": "#rrggbb"}` do pliku tymczasowego i uruchom
   `node "<katalog>/kolory.js" zastosuj "<projekt.xpj>" "<mapa.json>"`. Powstaje nowa wersja (poprawka), oryginał zostaje.
7. Dopisz do `paleta.json` w `zapamietane` przypisania po nazwie tracka i po instrumencie (`nazwa:...`, `instrument:...`).
   Poprawki użytkownika zawsze nadpisują to, co było.

## Uruchomienie z aplikacji MPC Piano Roll

Gdy polecenie tak mówi, zamiast `zastosuj` użyj
`node "<katalog>/kolory.js" proponuj "<projekt.xpj>" "<mapa.json>"`. Kolory pojawią się w aplikacji,
a projekt się nie zmieni: użytkownik je tam poprawi i sam zapisze kopię.

Rodziny kolorów mają być czytelne na pierwszy rzut oka:
- rytm i bas (czerwienie, róże, fiolet): stopa, bas, werbel, hihat, perkusja;
- akordy i melodia (pomarańcze, żółcie, jasna zieleń): akordy, melodia, lead, arpeggio, wokal;
- dziwne sample (chłodne): efekty, szumy, audio.

Nie rozjaśniaj ani nie przyciemniaj kolorów poza listą (żółty nie może wyglądać jak beż).
Na koniec poproś, żeby użytkownik wczytał kopię w MPC.
