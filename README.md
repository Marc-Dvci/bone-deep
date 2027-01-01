# Bone Deep

[![tests](https://github.com/Marc-Dvci/bone-deep/actions/workflows/tests.yml/badge.svg)](https://github.com/Marc-Dvci/bone-deep/actions/workflows/tests.yml)
[![licence: MIT](https://img.shields.io/badge/licence-MIT-1557c0)](LICENSE)
[![open the app](https://img.shields.io/badge/open-bone--deep.pages.dev-1557c0)](https://bone-deep.pages.dev)

[![A skeleton on X-ray film, month by month: the spine lights up when barbell lifts begin, then the page opens the hips and ranks each lift](docs/images/months.gif)](https://bone-deep.pages.dev)

**Bone Deep shows your Hevy log on your skeleton: which bones your training loads, which it forgets, and the one change that would reach them.**

[Open it](https://bone-deep.pages.dev) · [Method](docs/METHOD.md) · [How it works](#how-it-works) · [Run it](#run-it)

Every gym app colours in your muscles. The bones underneath feel your training too, and they feel it very differently. A leg press at your full body weight loads your hips
[14 to 25% less than walking](https://pubmed.ncbi.nlm.nih.gov/35402408/) does, as seven people with force sensors in an artificial hip have shown. A bent-over row
hardly looks like a leg exercise, and yet with 40 kg on the bar, the [lever model](https://bone-deep.pages.dev/method#levers) puts it above walking.

Connect Hevy and you get an X-ray of a skeleton, lit by your own sets at the lower spine, the hips and the shins. One sentence says what the weight on the bar doesn't: that your 80 kg row loads your hips more than your 200 kg leg press, or
that your hips haven't had a strong set for six weeks, and which of your own lifts would change that.

![The hips opened in place: the X-ray moves closer, and each lift shows its force next to walking with a link to its source](docs/images/hips.png)

## For judges

| Criterion (Data visualization) | Where it is answered |
|---|---|
| Clear presentation | One sentence, one picture, one change. A row opens in place and ranks your lifts for that bone |
| Accurate use of training data | Every lift links to the study or the model behind its number, and [`docs/METHOD.md`](docs/METHOD.md) lists them all. [`data/model.json`](data/model.json) holds the numbers |
| Thoughtful design | [`film.ts`](src/film/film.ts) adds up the thickness of bone along each ray, as an X-ray does |
| Something hard to see before | The same log read by bone instead of muscle, with the highest force of each month on each bone, and the lighter lift that does more than a heavier one ([`surprise.ts`](src/core/surprise.ts)) |

To try it with your own account, open [bone-deep.pages.dev](https://bone-deep.pages.dev), press **Connect Hevy** and type your body weight. The latest workouts appear at once and the
older ones follow. The page also opens on an example log, without an account.

## How it works

1. The server signs you in with Hevy and passes your requests on. It stores nothing: the sign-in lives in an encrypted cookie in your browser.
2. Your browser reads the workouts, newest first, and keeps them on your device. The next visit only asks Hevy for what changed.
3. Each set becomes a force on the lower spine, the hips and the shins, next to the force of walking ([`src/core`](src/core)).
4. The picture lights each bone by the highest force of the last 28 days. Below it, each of the last 24 months of the calendar has a small film and a bar for each bone, dark when the month held a strong set, with a line across at 2×.
5. For the first bone without a strong set in two weeks, Bone Deep looks through your own lifts and picks the one that loads it hardest, at a weight your log
   supports. Then come the lifts of the past year, at 80% of their weight, a lift that is nearly heavy enough, with the weight to work up to, a run for a runner, a squat or a deadlift to build up over months, and a jump for a log where nothing comes near. After six weeks away, every weight starts again at 80%. It places the exercise in the
   workout where you used to do it, in the latest one that already works that bone, or in a routine of its own. One press shows the new routine, and a second one saves it to Hevy. It starts from your
   routine of that name or, if you log without routines, from your last workout. What you had stays as it was.

| Hevy API | What it does here |
|---|---|
| OAuth | Connects the account, with read access to workouts and exercises, and permission to add a routine |
| `GET /v1/workouts`, `/v1/workouts/events` | The whole history once, then only the changes |
| `GET /v1/exercise_templates` | Recognises the exercises you made yourself, by their name in six languages or by their muscle and equipment |
| `GET /v1/user/info` | Shows weights in your unit |
| `GET /v1/routines`, `POST /v1/routines` | Shows and saves the new routine |

## Run it

Node 22 or newer.

```sh
npm ci
npm run dev            # the page on the example log, no keys: http://localhost:5173
```

With sign-in, create an app at [developers.hevy.com/apps](https://developers.hevy.com/apps) with `http://localhost:8787/auth/callback` as its redirect address and the permissions
`read-workout`, `read-exercise`, `modify-routine` and `read-profile`. Copy `.dev.vars.example` to `.dev.vars`, fill it in, then:

```sh
npm run build
npm start              # http://localhost:8787
```

## Tests

| Kind | Tests | What they cover |
|---|---|---|
| Unit | 115 | Forces against published studies, the reading, the advice, the routine, the words |
| Integration | 19 | Sign-in, the encrypted session, the short list of Hevy calls the server passes on |
| Browser | 26 | The built page at five sizes and in distant time zones, a ten-year history, the months, the routine, axe-core accessibility rules |

`npm test` runs the first two in a new random order, with 99% of the lines and 95% of the branches of `src/core` covered. `npm run test:e2e` runs the third.

## Layout

- `src/core/` from a workout to a force, a reading and a change
- `src/film/` the X-ray, in plain WebGL
- `src/app/` the page, `src/hevy/` the calls to Hevy
- `worker/` sign-in and relay, on Cloudflare Pages
- `data/` the force of each exercise with its source, and Hevy's exercises by ID
- `scripts/` build the data, the skeleton and the method page

## Licence

Code: [MIT](LICENSE). Skeleton: BodyParts3D, © The Database Center for Life Science, licensed under
[CC Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/). Bone Deep is an independent companion for Hevy.
