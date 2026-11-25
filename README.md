# Flagvadász CTF

Kezdőknek szóló Capture the Flag platform. A Web Technologies 1 tárgy beadandója (Miskolci Egyetem, 2026 ősz).

A csapatok regisztrálnak, megoldják a feladatokat, és a megtalált `CTF{...}` flageket beküldik. A helyes flag pontot ér, az állást az eredménytábla mutatja. A flageket csak a szerver ellenőrzi, és csak SHA-256 hash-ként tárolja.

## Technológiák

HTML, CSS, Bootstrap 5.3, JavaScript és jQuery 3.7 a frontendhez; Node.js és Express a backendhez. Adatbázis nincs, az adatok JSON-fájlokban vannak.

## Futtatás

Node.js kell hozzá (a fejlesztés a 26-os verzióval történt).

```
npm install
npm start
```

Ezután a http://localhost:3000 címen érhető el.

| Parancs | Mire való |
| --- | --- |
| `npm run dev` | fejlesztéshez: a szerver minden mentéskor újraindul |
| `npm run demo` | betölt öt bemutató-csapatot (felülírja a `data/teams.json`-t) |

## Oldalak

- **Főoldal:** bemutatkozás, élő statisztika
- **Feladatok:** feladatkártyák és flagbeküldés; belépés meglévő csapattal
- **Eredménytábla:** pontszám szerint rendezve, holtversenynél a korábbi megoldás nyer
- **Regisztráció:** csapatregisztráció kliens- és szerveroldali ellenőrzéssel
- **Szabályzat:** szabályok és kategóriák

## API

| Végpont | Leírás |
| --- | --- |
| `GET /api/challenges` | a feladatok listája (a flag hash-e nélkül) |
| `POST /api/submit` | flag beküldése |
| `POST /api/register` | csapatregisztráció |
| `GET /api/scoreboard` | eredménytábla |
| `GET /api/teams/:name` | létezik-e a csapat (belépéshez) |

## Dokumentáció

[docs/dokumentacio.pdf](docs/dokumentacio.pdf)

## Szerző

Deák Csaba (ILQ2OX)
