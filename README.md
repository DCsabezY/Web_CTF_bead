# Flag Hunter CTF

A Capture the Flag platform for beginners. Assignment for the Web Technologies 1 course (University of Miskolc, autumn 2026).

Teams register, solve challenges and submit the `CTF{...}` flags they find. A correct flag earns points, and the scoreboard shows the standings. Flags are checked only by the server, and stored only as SHA-256 hashes.

## Technologies

HTML, CSS, Bootstrap 5.3, JavaScript and jQuery 3.7 for the frontend; Node.js and Express for the backend. There is no database, the data is kept in JSON files.

## Running

Node.js is required (development was done with version 26).

```
npm install
npm start
```

Then open http://localhost:3000.

| Command | Purpose |
| --- | --- |
| `npm run dev` | for development: the server restarts on every save |
| `npm run demo` | loads five demo teams (overwrites `data/teams.json`) |

## Pages

- **Home:** introduction, live statistics
- **Challenges:** challenge cards and flag submission; log in with an existing team
- **Scoreboard:** sorted by score, on a tie the earlier solve wins
- **Register:** team registration with client- and server-side validation
- **Rules:** the rules and the categories

## API

| Endpoint | Description |
| --- | --- |
| `GET /api/challenges` | the list of challenges (without the flag hash) |
| `POST /api/submit` | submit a flag |
| `POST /api/register` | team registration |
| `GET /api/scoreboard` | scoreboard |
| `GET /api/teams/:name` | does the team exist (used for logging in) |

## Documentation

[docs/documentation.pdf](docs/documentation.pdf)

## Author

Deák Csaba (ILQ2OX)
