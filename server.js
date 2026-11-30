// CTF mini-platform – Express server
// Job: serve the public/ folder and the /api endpoints.

const express = require("express");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");

const app = express();
const PORT = process.env.PORT || 3000;

const CHALLENGES_FILE = path.join(__dirname, "data", "challenges.json");
const TEAMS_FILE = path.join(__dirname, "data", "teams.json");

// ---------- Data handling (JSON files) ----------

// The list of challenges. It is read-only, so it is loaded once at startup.
const challenges = JSON.parse(fs.readFileSync(CHALLENGES_FILE, "utf8"));

// Fast lookup by identifier: id → challenge
const challengeById = new Map(challenges.map((ch) => [ch.id, ch]));

// The list of teams. It is read fresh on every request, because registration
// and flag submission modify it. If the file does not exist yet or is empty,
// there are no teams.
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

// Write the modified team list back (readable, indented form).
// We write to a temporary file first and then rename it. The rename is a single
// step, so if the server stops during the write, the old file stays intact
// and there is no half-written JSON.
function writeTeams(teams) {
  const tmp = TEAMS_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(teams, null, 2), "utf8");
  fs.renameSync(tmp, TEAMS_FILE);
}

// The canonical form of a team name: no spaces at the edges, no double spaces inside.
// This way "Coffee  and Shell" (two spaces) also counts as taken if "Coffee and Shell" exists.
function normalizeName(text) {
  return typeof text === "string" ? text.trim().replace(/ {2,}/g, " ") : "";
}

// Find a team by name, ignoring upper and lower case.
function findTeam(teams, name) {
  const searched = normalizeName(name).toLowerCase();
  return teams.find((t) => t.name.toLowerCase() === searched);
}

// SHA-256 hash of the submitted flag. The server stores only the hash,
// so the correct flag cannot be read from the public repository either.
function sha256(text) {
  return crypto.createHash("sha256").update(text).digest("hex");
}

// ---------- Registration validation ----------

// The server takes the existing categories from the challenges (without duplicates)
// and validates the submitted values against them. The checkboxes in register.html,
// the list in rules.html and the badge colors in challenges.js are written by hand,
// though: when a category is added or renamed, those must be updated too.
const CATEGORIES = [...new Set(challenges.map((ch) => ch.category))];
const LEVELS = ["beginner", "advanced", "pro"];

// Calculate the age from a date in "YYYY-MM-DD" format.
// For an invalid or non-existent date (e.g. 2005-02-30) it returns null.
function ageFromDate(text) {
  if (typeof text !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    return null;
  }
  const [year, month, day] = text.split("-").map(Number);
  const birth = new Date(year, month - 1, day);
  if (birth.getMonth() !== month - 1 || birth.getDate() !== day) {
    return null; // Date "rolled over" into the next month, so the day does not exist
  }

  const today = new Date();
  let age = today.getFullYear() - year;
  // If the birthday has not happened yet this year, the person is a year younger.
  const hadBirthday =
    today.getMonth() > month - 1 ||
    (today.getMonth() === month - 1 && today.getDate() >= day);
  if (!hadBirthday) {
    age--;
  }
  return age;
}

// Server-side validation of the registration data. It checks the same rules
// as the client, because client-side validation can be bypassed
// (e.g. by sending a request directly to the API).
// Returns a { fieldName: "error message" } object; if it is empty, there is no error.
function validateRegistration(data) {
  const errors = {};

  // Only Latin letters (accented ones too) are allowed, so that Cyrillic or Greek
  // look-alike letters (e.g. Cyrillic "а") cannot be used to imitate an existing team name.
  const name = normalizeName(data.name);
  if (!/^[\p{Script=Latin}\d _-]{3,20}$/u.test(name)) {
    errors.name = "The team name must be 3–20 characters: Latin letters, digits, space, _ or -.";
  }

  const bio = typeof data.bio === "string" ? data.bio.trim() : "";
  if (bio.length < 10 || bio.length > 300) {
    errors.bio = "The introduction must be 10–300 characters long.";
  }

  if (typeof data.color !== "string" || !/^#[0-9a-f]{6}$/i.test(data.color)) {
    errors.color = "Choose a team color.";
  }

  const age = ageFromDate(data.birthDate);
  if (age === null) {
    errors.birthDate = "Enter a valid date.";
  } else if (age < 18) {
    errors.birthDate = "You must be at least 18 years old to take part.";
  } else if (age > 120) {
    errors.birthDate = "Please check the date of birth.";
  }

  if (!LEVELS.includes(data.level)) {
    errors.level = "Choose an experience level.";
  }

  if (
    !Array.isArray(data.categories) ||
    data.categories.length === 0 ||
    !data.categories.every((c) => CATEGORIES.includes(c))
  ) {
    errors.categories = "Select at least one category.";
  }

  if (data.rulesAccepted !== true) {
    errors.rulesAccepted = "You must accept the rules to take part.";
  }

  return errors;
}

// ---------- Middleware ----------

// Turns the JSON in the request body (e.g. a submitted flag) into an object,
// so it is available as req.body in the endpoints.
app.use(express.json());

// Serves the files of the public/ folder (HTML, CSS, JS, robots.txt) unchanged.
// E.g. public/index.html appears at http://localhost:3000/.
app.use(express.static(path.join(__dirname, "public")));

// ---------- API endpoints ----------

// Health check endpoint: shows whether the server is running.
app.get("/api/status", (req, res) => {
  res.json({ ok: true });
});

// The list of challenges for the challenges page.
// The flagHash field is left out, the client never receives it.
// If a team name arrives in the ?team= parameter, every challenge also shows
// whether that team has already solved it.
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

// Flag submission. Expected body: { "team": "...", "challengeId": 1, "flag": "CTF{...}" }
// The hash of the submitted flag is compared with the stored hash.
app.post("/api/submit", (req, res) => {
  const { team: teamName, challengeId, flag } = req.body || {};

  // 1. Missing data
  if (!teamName || !challengeId || typeof flag !== "string" || flag.trim() === "") {
    return res.status(400).json({ error: "Missing data: team name, challenge or flag." });
  }

  // 2. Do the team and the challenge exist?
  const teams = readTeams();
  const team = teams.find((t) => t.name === teamName);
  if (!team) {
    return res.status(404).json({ error: "There is no such team. Register first!" });
  }

  const challenge = challengeById.get(Number(challengeId));
  if (!challenge) {
    return res.status(404).json({ error: "There is no such challenge." });
  }

  // 3. Is the flag correct? Surrounding spaces are trimmed, upper and lower case matter.
  if (sha256(flag.trim()) !== challenge.flagHash) {
    return res.json({ correct: false, message: "Wrong flag, try again!" });
  }

  // 4. Correct flag: if the team has not solved it yet, record it with the time.
  //    The time decides ties on the scoreboard.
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
      ? "Correct, but your team has already solved this challenge."
      : `Correct flag! +${challenge.points} points.`,
  });
});

// Scoreboard. The score is not stored but calculated from the solved challenges.
// Order: more points first; on a tie, whoever reached the score earlier
// (the time of the last solve is earlier). For teams without points the
// registration time decides.
app.get("/api/scoreboard", (req, res) => {
  const rows = readTeams().map((team) => {
    // Only solves of challenges that still exist count
    // (if a challenge were deleted from challenges.json, it should give no points).
    const solved = team.solved.filter((s) => challengeById.has(s.id));

    // The sum of the points of the solved challenges
    const points = solved.reduce((sum, s) => sum + challengeById.get(s.id).points, 0);

    // Solves are appended in time order, so the last element is the most recent.
    const lastSolve = solved.length > 0 ? solved[solved.length - 1].time : null;

    return {
      name: team.name,
      color: team.color,
      points,
      solvedCount: solved.length,
      lastSolve,
      sortTime: lastSolve || team.registered, // needed only for sorting
    };
  });

  rows.sort((a, b) => {
    if (b.points !== a.points) {
      return b.points - a.points; // descending score
    }
    // ISO-formatted times are in chronological order even when compared as strings.
    return a.sortTime.localeCompare(b.sortTime);
  });

  res.json({
    total: challenges.length,
    // The rank is the sorted position; the sortTime field is not sent out.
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

// Does the team exist? The challenges page uses this to check the name stored in the
// browser, and it lets a team log back in (e.g. after logging out or from another computer).
// There is no password, so this is not authentication, only a lookup of the name.
app.get("/api/teams/:name", (req, res) => {
  const team = findTeam(readTeams(), req.params.name);
  if (!team) {
    return res.status(404).json({ error: "There is no team with this name." });
  }
  // We return the exact (registered) spelling, and the client stores that.
  res.json({ name: team.name });
});

// Team registration. Expected body:
// { name, bio, color, birthDate, level, categories: [...], rulesAccepted: true }
app.post("/api/register", (req, res) => {
  const data = req.body || {};

  // 1. Field-by-field validation; on error we send back all errors at once,
  //    so the client can show each one next to its own field.
  const errors = validateRegistration(data);
  if (Object.keys(errors).length > 0) {
    return res.status(400).json({ errors });
  }

  // 2. Is the name taken? Upper/lower case and double spaces make no difference.
  const teams = readTeams();
  const name = normalizeName(data.name);
  if (findTeam(teams, name)) {
    return res.status(409).json({ errors: { name: "This team name is already taken." } });
  }

  // 3. Save. The date of birth is only checked, not stored:
  //    it is needed for the 18+ rule and nothing else (data minimization).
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

  res.status(201).json({ name, message: "Registration successful!" });
});

// ---------- Startup ----------

// Start the server. If the port is taken, it stops with an error message.
app.listen(PORT, (err) => {
  if (err) {
    console.error("The server did not start:", err.message);
    process.exit(1);
  }
  console.log(`Server running: http://localhost:${PORT}`);
});
