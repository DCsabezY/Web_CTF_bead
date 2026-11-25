// CTF mini-platform – Express szerver
// Feladata: a public/ mappa kiszolgálása és az /api végpontok.

const express = require("express");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");

const app = express();
const PORT = process.env.PORT || 3000;

const CHALLENGES_FILE = path.join(__dirname, "data", "challenges.json");
const TEAMS_FILE = path.join(__dirname, "data", "teams.json");

// ---------- Adatkezelés (JSON-fájlok) ----------

// A feladatok listája. Csak olvassuk, ezért indításkor egyszer betöltjük.
const challenges = JSON.parse(fs.readFileSync(CHALLENGES_FILE, "utf8"));

// Gyors keresés azonosító alapján: id → feladat
const challengeById = new Map(challenges.map((ch) => [ch.id, ch]));

// A csapatok listája. Minden kérésnél frissen olvassuk be, mert a regisztráció
// és a beküldés módosítja. Ha a fájl még nem létezik vagy üres, nincs még csapat.
function readTeams() {
  if (!fs.existsSync(TEAMS_FILE)) {
    return [];
  }
  const content = fs.readFileSync(TEAMS_FILE, "utf8");
  if (content.trim() === "") {
    return [];
  }
  return JSON.parse(content);
}

// A módosított csapatlista visszaírása (olvasható, behúzott formában).
// Előbb egy ideiglenes fájlba írunk, majd átnevezzük. Az átnevezés egyetlen lépés,
// így ha a szerver írás közben leáll, a régi fájl ép marad, nem lesz félig megírt JSON.
function writeTeams(teams) {
  const tmp = TEAMS_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(teams, null, 2), "utf8");
  fs.renameSync(tmp, TEAMS_FILE);
}

// A csapatnév egységes alakja: a szélein nincs szóköz, belül nincs dupla szóköz.
// Így a "Kávé  és Shell" (két szóközzel) is foglaltnak számít, ha a "Kávé és Shell" létezik.
function normalizeName(text) {
  return typeof text === "string" ? text.trim().replace(/ {2,}/g, " ") : "";
}

// Csapat keresése név alapján, a kis- és nagybetűtől függetlenül.
function findTeam(teams, name) {
  const searched = normalizeName(name).toLowerCase();
  return teams.find((t) => t.name.toLowerCase() === searched);
}

// A beküldött flag SHA-256 hash-e. A szerver csak a hash-t tárolja,
// így a publikus repóból sem derül ki a helyes flag.
function sha256(text) {
  return crypto.createHash("sha256").update(text).digest("hex");
}

// ---------- Regisztráció ellenőrzése ----------

// A szerver a feladatokból veszi a létező kategóriákat (ismétlődés nélkül), és ezekhez
// ellenőrzi a beküldött értékeket. A regisztracio.html checkboxai, a szabalyzat.html
// listája és a feladatok.js címkeszínei viszont kézzel vannak megírva: új vagy
// átnevezett kategóriánál azokat is frissíteni kell.
const CATEGORIES = [...new Set(challenges.map((ch) => ch.category))];
const LEVELS = ["kezdo", "halado", "profi"];

// Életkor kiszámítása "ÉÉÉÉ-HH-NN" formátumú dátumból.
// Hibás vagy nem létező dátumnál (pl. 2005-02-30) null-t ad vissza.
function ageFromDate(text) {
  if (typeof text !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    return null;
  }
  const [year, month, day] = text.split("-").map(Number);
  const birth = new Date(year, month - 1, day);
  if (birth.getMonth() !== month - 1 || birth.getDate() !== day) {
    return null; // a Date "átfordult" a következő hónapba, tehát nem létező nap
  }

  const today = new Date();
  let age = today.getFullYear() - year;
  // Ha idén még nem volt születésnapja, egy évvel fiatalabb.
  const hadBirthday =
    today.getMonth() > month - 1 ||
    (today.getMonth() === month - 1 && today.getDate() >= day);
  if (!hadBirthday) {
    age--;
  }
  return age;
}

// A regisztrációs adatok szerveroldali ellenőrzése. Ugyanazokat a szabályokat
// nézi, mint a kliens, mert a kliensoldali ellenőrzés megkerülhető
// (pl. közvetlenül az API-nak küldött kéréssel).
// Visszatérés: { mezőnév: "hibaüzenet" } objektum; ha üres, nincs hiba.
function validateRegistration(data) {
  const errors = {};

  // Csak latin betű (az ékezetesek is) engedett, hogy cirill vagy görög hasonmás
  // betűkkel (pl. cirill "а") ne lehessen egy létező csapatnevet utánozni.
  const name = normalizeName(data.name);
  if (!/^[\p{Script=Latin}\d _-]{3,20}$/u.test(name)) {
    errors.name = "A csapatnév 3–20 karakter: latin betű, szám, szóköz, _ vagy -.";
  }

  const bio = typeof data.bio === "string" ? data.bio.trim() : "";
  if (bio.length < 10 || bio.length > 300) {
    errors.bio = "A bemutatkozás 10–300 karakter legyen.";
  }

  if (typeof data.color !== "string" || !/^#[0-9a-f]{6}$/i.test(data.color)) {
    errors.color = "Válassz csapatszínt.";
  }

  const age = ageFromDate(data.birthDate);
  if (age === null) {
    errors.birthDate = "Adj meg egy érvényes dátumot.";
  } else if (age < 18) {
    errors.birthDate = "A részvétel 18 éves kortól lehetséges.";
  } else if (age > 120) {
    errors.birthDate = "Ellenőrizd a születési dátumot.";
  }

  if (!LEVELS.includes(data.level)) {
    errors.level = "Válassz tapasztalati szintet.";
  }

  if (
    !Array.isArray(data.categories) ||
    data.categories.length === 0 ||
    !data.categories.every((c) => CATEGORIES.includes(c))
  ) {
    errors.categories = "Jelölj meg legalább egy kategóriát.";
  }

  if (data.rulesAccepted !== true) {
    errors.rulesAccepted = "A részvételhez el kell fogadnod a szabályzatot.";
  }

  return errors;
}

// ---------- Middleware ----------

// A kérés törzsében érkező JSON-t (pl. beküldött flag) objektummá alakítja,
// így a végpontokban req.body-ként érhető el.
app.use(express.json());

// A public/ mappa fájljait (HTML, CSS, JS, robots.txt) változtatás nélkül kiszolgálja.
// Pl. a public/index.html a http://localhost:3000/ címen jelenik meg.
app.use(express.static(path.join(__dirname, "public")));

// ---------- API végpontok ----------

// Állapotjelző végpont: ezzel ellenőrizhető, hogy fut-e a szerver.
app.get("/api/status", (req, res) => {
  res.json({ ok: true });
});

// A feladatok listája a feladatok oldalnak.
// A flagHash mezőt kihagyjuk, a kliens soha nem kapja meg.
// Ha a ?team= paraméterben csapatnév érkezik, minden feladatnál jelezzük,
// hogy az a csapat megoldotta-e már.
app.get("/api/challenges", (req, res) => {
  const team = readTeams().find((t) => t.name === req.query.team);

  const list = challenges.map((ch) => ({
    id: ch.id,
    title: ch.title,
    category: ch.category,
    points: ch.points,
    description: ch.description,
    solved: team ? team.solved.some((s) => s.id === ch.id) : false,
  }));

  res.json(list);
});

// Flag beküldése. Várt törzs: { "team": "...", "challengeId": 1, "flag": "CTF{...}" }
// A beküldött flag hash-ét vetjük össze a tárolt hash-sel.
app.post("/api/submit", (req, res) => {
  const { team: teamName, challengeId, flag } = req.body || {};

  // 1. Hiányzó adatok
  if (!teamName || !challengeId || typeof flag !== "string" || flag.trim() === "") {
    return res.status(400).json({ error: "Hiányzó adat: csapatnév, feladat vagy flag." });
  }

  // 2. Létezik-e a csapat és a feladat?
  const teams = readTeams();
  const team = teams.find((t) => t.name === teamName);
  if (!team) {
    return res.status(404).json({ error: "Nincs ilyen csapat. Előbb regisztrálj!" });
  }

  const challenge = challengeById.get(Number(challengeId));
  if (!challenge) {
    return res.status(404).json({ error: "Nincs ilyen feladat." });
  }

  // 3. Helyes-e a flag? A szóközöket levágjuk, a kis- és nagybetű számít.
  if (sha256(flag.trim()) !== challenge.flagHash) {
    return res.json({ correct: false, message: "Hibás flag, próbáld újra!" });
  }

  // 4. Helyes flag: ha még nem oldotta meg, feljegyezzük az időponttal együtt.
  //    Az időpont az eredménytáblán a holtversenyt dönti el.
  const alreadySolved = team.solved.some((s) => s.id === challenge.id);
  if (!alreadySolved) {
    team.solved.push({ id: challenge.id, time: new Date().toISOString() });
    writeTeams(teams);
  }

  res.json({
    correct: true,
    alreadySolved,
    points: challenge.points,
    message: alreadySolved
      ? "Helyes, de ezt a feladatot már megoldottátok."
      : `Helyes flag! +${challenge.points} pont.`,
  });
});

// Eredménytábla. A pontszámot nem tároljuk, hanem a megoldott feladatokból számoljuk.
// Sorrend: több pont előrébb; holtversenynél az, aki korábban érte el a pontszámát
// (az utolsó megoldásának ideje korábbi). Pont nélküli csapatoknál a regisztráció ideje dönt.
app.get("/api/scoreboard", (req, res) => {
  const rows = readTeams().map((team) => {
    // Csak a ma is létező feladatok megoldásai számítanak
    // (ha egy feladatot törölnénk a challenges.json-ból, ne adjon pontot).
    const solved = team.solved.filter((s) => challengeById.has(s.id));

    // A megoldott feladatok pontjainak összege
    const points = solved.reduce((sum, s) => sum + challengeById.get(s.id).points, 0);

    // A megoldások időrendben kerülnek a listába, így az utolsó elem a legutóbbi.
    const lastSolve = solved.length > 0 ? solved[solved.length - 1].time : null;

    return {
      name: team.name,
      color: team.color,
      points,
      solvedCount: solved.length,
      lastSolve,
      sortTime: lastSolve || team.registered, // csak a rendezéshez kell
    };
  });

  rows.sort((a, b) => {
    if (b.points !== a.points) {
      return b.points - a.points; // csökkenő pontszám
    }
    // Az ISO-formátumú időpontok szövegként összehasonlítva is időrendben vannak.
    return a.sortTime.localeCompare(b.sortTime);
  });

  res.json({
    total: challenges.length,
    // A helyezés a rendezett sorrend; a sortTime mezőt nem küldjük ki.
    teams: rows.map((row, index) => ({
      rank: index + 1,
      name: row.name,
      color: row.color,
      points: row.points,
      solvedCount: row.solvedCount,
      lastSolve: row.lastSolve,
    })),
  });
});

// Létezik-e a csapat? A feladatok oldal ezzel ellenőrzi a böngészőben tárolt nevet,
// és ezzel lehet visszalépni egy meglévő csapattal (pl. kilépés után vagy másik gépről).
// Jelszó nincs, ezért ez nem hitelesítés, csak a név megkeresése.
app.get("/api/teams/:name", (req, res) => {
  const team = findTeam(readTeams(), req.params.name);
  if (!team) {
    return res.status(404).json({ error: "Nincs ilyen nevű csapat." });
  }
  // A pontos (regisztráláskori) írásmódot adjuk vissza, a kliens ezt tárolja el.
  res.json({ name: team.name });
});

// Csapatregisztráció. Várt törzs:
// { name, bio, color, birthDate, level, categories: [...], rulesAccepted: true }
app.post("/api/register", (req, res) => {
  const data = req.body || {};

  // 1. Mezőnkénti ellenőrzés; hiba esetén az összes hibát egyszerre visszaküldjük,
  //    hogy a kliens mindegyik mező mellé kiírhassa a sajátját.
  const errors = validateRegistration(data);
  if (Object.keys(errors).length > 0) {
    return res.status(400).json({ errors });
  }

  // 2. Foglalt-e a név? A kis- és nagybetűt és a dupla szóközt nem különböztetjük meg.
  const teams = readTeams();
  const name = normalizeName(data.name);
  if (findTeam(teams, name)) {
    return res.status(409).json({ errors: { name: "Ez a csapatnév már foglalt." } });
  }

  // 3. Mentés. A születési dátumot csak ellenőrizzük, nem tároljuk:
  //    a 18+ feltételhez kell, máshoz nem (adattakarékosság).
  teams.push({
    name,
    bio: data.bio.trim(),
    color: data.color,
    level: data.level,
    categories: data.categories,
    registered: new Date().toISOString(),
    solved: [],
  });
  writeTeams(teams);

  res.status(201).json({ name, message: "Sikeres regisztráció!" });
});

// ---------- Indítás ----------

// A szerver indítása. Ha a port foglalt, hibaüzenettel leáll.
app.listen(PORT, (err) => {
  if (err) {
    console.error("A szerver nem indult el:", err.message);
    process.exit(1);
  }
  console.log(`A szerver fut: http://localhost:${PORT}`);
});
