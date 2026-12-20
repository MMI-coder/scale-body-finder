# Scale Body Finder

Enter a character's real-world measurements and get their true 1:6 figures, plus
the 1:6-scale seamless bodies that come closest — and the scale each of those
bodies **actually** works out to.

Live: **https://mmi-coder.github.io/scale-body-finder/**

## The idea

Scale is an **output**, not an input. You don't shrink a character to 1:6 and
hunt for something that fits — you ask what scale each body would have to be for
it to fit, and report that.

Height is the anchor for that, with the head sculpt you choose:

```
scale = character.height / body.height   // 1:5 49/64 for Kasumi on an S07C, 38mm sculpt
```

For a body with a height range that is its shortest. At that scale the height
matches exactly, and the other measurements are the test of whether it holds up.

**Results are ordered by height**: how close each body, with the head sculpt you
choose, comes to the character at the scale you choose. A body with a height
range counts at its shortest. Bodies of the same height are ordered by how close
their bust, waist and hips come, added together.

Every height is an estimate that depends on the head fitted, and the card says
where each one came from. Everything else on a card is there to be read, not to
move it up or down the list.

## Running it

```bash
npm install
npm run web       # browser
npm start         # dev server, all platforms
```

## Changing the body data

`data/bodies.csv` is the only file you edit. One row per body, millimetres
throughout, `N/A` for anything unknown.

```bash
# edit data/bodies.csv, then:
npm run data      # regenerate data/bodies.js
npm run verify    # sanity-check the engine
git add data && git commit -m "..." && git push
```

`npm run data` is wired in as a `pre` step on `start`, `web`, `ios`, `android`
and `build:web`, so local runs can't use stale data. **CI regenerates it too and
fails the deploy if the committed copy differs** — you'll get a clear error
rather than a site that quietly serves old numbers.

Two columns are load-bearing beyond the obvious:

- **`Image`** names a file in `images/`. The build reads each JPEG's real
  dimensions and bakes them into `data/bodies.js`, so cards use each photo's own
  aspect ratio. (react-native-web has no `Image.resolveAssetSource`, so this
  can't be done at runtime.)
- **`Hand Measured?`** — `Yes` puts the ±1mm badge on the card and the note in
  the CSV export.

A row missing bust, waist or hips is skipped by the matcher; a row whose image
is missing fails the build loudly.

## Images

Used **exactly as supplied** — no cropping, resizing or re-encoding. They're
manufacturer material; see [`images/CREDITS.md`](images/CREDITS.md).

## Deploying

Every push to `main` triggers `.github/workflows/deploy.yml`, which installs,
regenerates the data, checks it isn't stale, runs the engine checks, builds the
web bundle and publishes to GitHub Pages.

The repo name has to stay **`scale-body-finder`** — it's the `baseUrl` in
`app.json`. Rename one without the other and you get a blank page.

## Layout

```
app/            screens (expo-router)
Components/     themed UI, plus BodyCard
utils/          matching.js is the engine; scaleUtils.js does units and scale names
data/           bodies.csv (edit this) -> bodies.js (generated)
images/         product photos, as supplied
tools/          build-body-data.js, verify-matching.js
```
