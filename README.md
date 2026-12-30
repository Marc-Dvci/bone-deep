# Bone Deep

**Bone Deep shows your Hevy log on your skeleton: which bones your training loads, which it forgets, and the one change that would reach them.**

[Method](docs/METHOD.md) · [How it works](#how-it-works) · [Run it](#run-it)

Every gym app colours in your muscles. The bones underneath feel your training too, and they feel it very differently. A leg press at your full body weight loads your hips
[14 to 25% less than walking](https://pubmed.ncbi.nlm.nih.gov/35402408/) does, as seven people with force sensors in an artificial hip have shown. A bent-over row
hardly looks like a leg exercise, and yet it does more for them.

Connect Hevy and you get an X-ray of a skeleton, lit by your own sets. It says in one sentence which bone has gone quiet, and which of your own lifts would wake it up.

## For judges

| Criterion (Data visualization) | Where it is answered |
|---|---|
| Clear presentation | One sentence, one film, one change. A row opens in place and ranks your lifts for that bone |
| Accurate use of training data | [`docs/METHOD.md`](docs/METHOD.md): every force has a source, and the page names it |
| Thoughtful design | [`src/film/film.ts`](src/film/film.ts): the film adds up the thickness of bone along each ray, as an X-ray does |
| Something hard to see before | The same log read by bone instead of muscle, month by month |

To try it with your own account: open the site, press **Connect Hevy**, type your body weight. The site also opens on an example log, without an account.

## How it works

1. The server signs you in with Hevy and passes your requests on. It stores nothing: the sign-in lives in an encrypted cookie in your browser.
2. Your browser reads the workouts, newest first, and keeps them on your device. The next visit only asks Hevy for what changed.
3. Each set becomes a force on the lower spine, the hips and the shins, next to the force of walking ([`src/core`](src/core)).
4. The picture lights each bone by the highest force of the last 28 days, and the strip below holds one small film for every month.
5. For the first bone that has gone two weeks without a strong set, Bone Deep looks through your own lifts, picks the one that loads it hardest at a weight your log supports,
   and places it in the workout where you used to do it. One press shows a copy of that routine, and a second one saves it to Hevy. Your own routine stays as it was.

| Hevy API | What it does here |
|---|---|
| OAuth | Connects the account, with read access to workouts and exercises, and permission to add a routine |
| `GET /v1/workouts`, `/v1/workouts/events` | The whole history once, then only the changes |
| `GET /v1/exercise_templates` | Recognises the exercises you made yourself |
| `GET /v1/routines`, `POST /v1/routines` | Shows and saves the copy |

## Run it

Node 22 or newer.

```sh
npm ci
npm run dev            # the page on the example log, no keys: http://localhost:5173
```

With sign-in, create an app at [developers.hevy.com/apps](https://developers.hevy.com/apps), copy `.dev.vars.example` to `.dev.vars`, fill it in, then:

```sh
npm run build
npm start              # http://localhost:8787
```

Tests: `npm test` runs the unit and integration tests in a new random order, and `npm run test:e2e` drives the built page in a browser at five screen sizes, with the
accessibility rules of axe-core.

## Layout

- `src/core/` from a workout to a force, a reading and a change
- `src/film/` the X-ray, in plain WebGL
- `src/app/` the page, `src/hevy/` the calls to Hevy
- `worker/` sign-in and relay, on Cloudflare Workers
- `data/` the force of each exercise with its source, and Hevy's exercises by ID
- `scripts/` build the data, the skeleton and the method page

## Licence

Code: [MIT](LICENSE). Skeleton: BodyParts3D, © The Database Center for Life Science, licensed under
[CC Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/). Bone Deep is an independent companion for Hevy.
