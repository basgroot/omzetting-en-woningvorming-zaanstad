# Zaanstad – omzettings- en woningvormingsvergunningen

Statische website met een kaart van de verleende omzettings- en woningvormingsvergunningen.
Klik op de kaart om de afstand te bepalen. Vanaf die plek worden de 3 dichtstbijzijnde
omzettings- en de 2 dichtstbijzijnde woningvormingsvergunningen getoond, met pijl en afstand.

## Gebruiken

Open [de kaart](https://basgroot.github.io/omzetting-en-woningvorming-zaanstad/) om de verleende vergunningen te bekijken en om het afstandscriterium te toetsen.

Disclaimer: de kaart kan verouderde gegevens bevatten. Gebruik op eigen risico.

Zelf:

```
python3 -m http.server 8123
```

Open daarna http://localhost:8123. Het werkt ook als je `index.html` direct opent.

## Gegevens bijwerken

Bron: de registraties op loket.zaanstad.nl (mGmr=5358 omzetting, mGmr=5375 woningvorming).
De adreslijsten staan in `scripts/input/`. Daarna:

```
node scripts/build-data.mjs   # geocodeert via PDOK/BAG, schrijft data/
node scripts/check.cjs        # controleert de berekening
```

## Berekening

- Hemelsbrede afstand in RD (EPSG:28992), in hele meters afgerond.
- Straal van 100 m volgens de Huisvestingsverordening gemeente Zaanstad 2025 (art. 3.3.1a/b).
- De verordening meet vanaf het midden van het pand; hier wordt het BAG-adrespunt gebruikt.
- Adressen die in de BAG alleen met letter of toevoeging bestaan (bijv. 2A, 2B) zijn
  gemarkeerd als `benaderd` (gemiddelde van de bijbehorende punten).
- De kaart geeft een indicatie op het afstandscriterium; andere weigeringsgronden zijn niet beoordeeld.
