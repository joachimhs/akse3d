# Tegn-verktøyet på 2011-Mac-er: hva som kostet, og hva som ble gjort

**Dato:** 2026-11-26
**Status:** implementert

## Målingene

Målt i sandkassen (moderne CPU — en 2011 Core i5 er grovt 4–6× tregere, så tallene
må ganges opp tilsvarende for maskinene på verkstedet).

Geometrien som bygges per oppdatering av 3D-forhåndsvisningen, før endringen:

| input | trekanter | byggetid |
|---|---|---|
| 1 strek, 100 punkter | 4 756 | 3,2 ms |
| 5 streker à 100 | 23 780 | 13,9 ms |
| 10 streker à 100 | 47 560 | 28,5 ms |
| 1 strek, 800 punkter | 38 356 | 42,8 ms |

**47 trekanter per tegnet punkt** — i en rute på 220 px.

## Hvor det gikk

1. **`SAMPLES_PER_SEGMENT = 6`.** Punktene er allerede tynnet til 3 px (~0,75 mm)
   i editoren, så CatmullRom-kurven mellom dem er nesten rett. Seks samples per
   segment ga et punkt hver 0,43 mm — tettere enn selve strekbredden på de
   tynneste innstillingene.

2. **3D-ruta rendret 60 bilder i sekundet av en uendret scene mens brukeren
   tegnet.** `currentPath` legges ikke inn i `allPaths` før pointerup, så
   forhåndsvisningen kan ikke endre seg under et strøk — rotasjonen var ren
   sløsing, og den konkurrerte med tegningen om CPU og GPU.

3. **`redraw()` kjørte synkront per pekerbevegelse.** Hver opptegning tegner
   rutenettet (40 linjer) og alle streker på nytt. Pekerhendelser kommer raskere
   enn skjermen oppdateres.

## Endringene

- `SAMPLES_PER_SEGMENT` 6 → 2, pluss `MAX_SAMPLES_PER_STROKE = 600` som tak per
  strek. Målt avvik fra den gamle kurven: **≤ 0,088 mm**, og under 0,005 mm for
  lange streker. Et printlag er 0,1–0,2 mm, så dette er under oppløsningen til
  maskinen som skal skrive det ut.
- `ScribblePreview3D` tar en `paused`-prop. Editoren setter den mens pekeren er
  nede, og rAF-løkka kanselleres — ikke bare hoppes over.
- Opptegningen av lerretet strupes til ett kall per animasjonsbilde.

## Etter

| input | trekanter | byggetid | endring |
|---|---|---|---|
| 1 strek, 100 punkter | 1 588 | 0,8 ms | 3,0× / 4× |
| 5 streker à 100 | 7 940 | 3,7 ms | 3,0× / 3,8× |
| 10 streker à 100 | 15 880 | 8,7 ms | 3,0× / 3,3× |
| 1 strek, 800 punkter | 4 804 | 3,5 ms | 8,0× / 12× |

Taket gjør kostnaden for lange streker flat: 400 og 800 punkter gir begge 4 804
trekanter.

Pausen er verifisert objektivt, ikke på følelsen: to utklipp av 3D-ruta tatt 1,5
sekunder fra hverandre midt i et drag er **piksel-identiske**, mens to utklipp i
ro er forskjellige.

## Ikke gjort

`PlantegningPreview3D` har samme uendelige rotasjonsløkke og samme problem når man
tegner i Plantegning på de samme maskinene. Den krever at drag-tilstanden i
`PlantegningCanvas` plumbes ut via kontekst — ikke gjort, siden spørsmålet gjaldt
Tegn-verktøyet.
