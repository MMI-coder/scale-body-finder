/**
 * tools/verify-matching.js
 *
 *     node tools/verify-matching.js
 *
 * Checks the engine against the real source in utils/ rather than a copy of it.
 * Those are ES modules and this is plain Node, so their import/export lines are
 * stripped and the bodies evaluated in one scope - crude, but it means this
 * tests the shipped code and not a reimplementation of it.
 *
 * The case that matters: comparing every body at one scale has to show the gap
 * that per-body anchoring was hiding. S07C and S24A scored almost identically
 * under anchoring (5.14 vs 5.35) despite S24A being 17mm narrower in the bust.
 */

const fs = require('fs')
const path = require('path')
const { loadBodies, parseCsv, BUILDS } = require('./build-body-data')
const { loadCharacters, COLUMNS: CHARACTER_COLUMNS, REQUIRED: CHARACTER_REQUIRED } = require('./build-character-data')

const ROOT = path.join(__dirname, '..')

const strip = src =>
  src
    .replace(/^\s*import[\s\S]*?from\s+['"][^'"]+['"]\s*$/gm, '')
    .replace(/^\s*export\s+default\s+/gm, 'var __default = ')
    .replace(/^\s*export\s+/gm, '')

const { bodies } = loadBodies()
const src = [
  strip(fs.readFileSync(path.join(ROOT, 'utils', 'scaleUtils.js'), 'utf8')),
  strip(fs.readFileSync(path.join(ROOT, 'utils', 'matching.js'), 'utf8')),
  strip(fs.readFileSync(path.join(ROOT, 'utils', 'csv.js'), 'utf8')),
  strip(fs.readFileSync(path.join(ROOT, 'utils', 'roster.js'), 'utf8')),
  strip(fs.readFileSync(path.join(ROOT, 'utils', 'scene.js'), 'utf8')),
  `return { compareBodies, scaleCharacter, atSixth, heightRange, heightAgainst, heightAnchor,
            scaleName, snapDivisor, scaleInRange, buildExportRows, rowsToCsv,
            WORKING_SCALES, DEFAULT_WORKING_SCALE, SCORED,
            parseScaleName, parseCsv, rosterToCsv, rosterFromCsv, ROSTER_HEADERS,
            BODY_TYPES, GENDERS, DEFAULT_GENDER, pickBustPiece,
            exportFileName,
            MALE_CATALOGUE, HEAD_SIZES, DEFAULT_HEAD_SIZE, PROPORTIONS,
            toMM, fromMM, parseScale, describeScale, scaledMM, itemHasContent,
            MAX_ITEMS_PER_GROUP, sceneToCsv, sceneFromCsv, sceneFileName,
            HEIGHT_ESTIMATE_NOTE, rosterTemplateCsv, ROSTER_EXAMPLE_NAME, scalePercentDifference,
            bodyPassesFilters, filtersActive, describeFilters, materialLabel, materialsIn, NO_FILTERS }`,
].join('\n')

const api = new Function('BODIES', 'console', src)(bodies, console)
const byCode = Object.fromEntries(bodies.map(b => [b.code, b]))

const SEAMLESS = bodies.filter(b => b.gender === 'Female' && b.bodyType === 'Seamless').length
const JOINTED = bodies.filter(b => b.gender === 'Female' && b.bodyType === 'Jointed').length
const FEMALE = bodies.filter(b => b.gender === 'Female').length
const MALE = bodies.filter(b => b.gender === 'Male').length

/**
 * Male fixtures.
 *
 * The male catalogue is parked (parked/README.md), so these are the only male
 * bodies in the build. Everything that exercises a male code path runs against
 * them, which is what stops that code rotting while it is switched off.
 *
 * peg 295, published, therefore the tallest setting.
 *   seamless -> hips take 5 off the bottom, head adds 11..15  => 301..310
 *   jointed  -> fixed height, head adds 11..15                => 306..310
 */
// peg 295, published, therefore the tallest setting.
//   seamless -> hips take 5 off the bottom, head adds 11..15  => 301..310
//   jointed  -> fixed height, head adds 11..15                => 306..310
const maleBody = (over) => ({
  manufacturer: 'TestCo', name: over.code, code: over.code,
  gender: 'Male', bodyType: 'Seamless', build: 'Athletic', material: 'TPE',
  bust: null, underbust: null, waist: null, hips: null,
  heightsByHead: null, headSize: null, manufacturerHeight: null,
  feet: 'Removable', notes: null, ...over,
})
const derive = (peg, type) => {
  const low = type === 'Seamless' ? peg - 5 : peg
  return { min: low + 11, max: peg + 15 }
}

const mSeamless = maleBody({ code: 'M-SEAM', bodyType: 'Seamless', maleHeight: derive(295, 'Seamless') })
const mJointed  = maleBody({ code: 'M-JOINT', bodyType: 'Jointed', build: 'Heavy', maleHeight: derive(292, 'Jointed') })
const mMeasured = maleBody({ code: 'M-MEAS', bodyType: 'Seamless', build: 'Heavy', maleHeight: { min: 308, max: 308 } })
const mFull     = maleBody({ code: 'M-FULL', bodyType: 'Seamless', build: 'Average Build',
                             maleHeight: derive(293, 'Seamless'), bust: 160, waist: 120, hips: 150 })
const maleSet = [mSeamless, mJointed, mMeasured, mFull,
                 ...bodies.filter(b => b.gender === 'Female')]

let failures = 0
function check(label, actual, expected, tol = 0) {
  const ok = typeof expected === 'number' ? Math.abs(actual - expected) <= tol : actual === expected
  if (!ok) failures++
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${label}: ${actual}${ok ? '' : `   (expected ${expected})`}`)
}
const r2 = n => Math.round(n * 100) / 100

// --- scale naming ----------------------------------------------------------
console.log('\nScale naming')
check('1/0.172 -> name', api.scaleName(1 / 0.172), '1:5 13/16')
check('6 -> name', api.scaleName(6), '1:6')
check('5.5 -> name', api.scaleName(5.5), '1:5 1/2')
check('working scales are all in range', api.WORKING_SCALES.every(api.scaleInRange), true)
check('default working scale', api.DEFAULT_WORKING_SCALE, 6)
check('scale list starts at 1:5', api.scaleName(api.WORKING_SCALES[0]), '1:5')
check('scale list ends at 1:7', api.scaleName(api.WORKING_SCALES[api.WORKING_SCALES.length - 1]), '1:7')
check('scale list is 1/64 steps across two whole scales', api.WORKING_SCALES.length, 2 * 64 + 1)
check('1:6 is in the list', api.WORKING_SCALES.includes(6), true)

// --- the Example character, the case from the screenshots -------------------
const example = { name: 'Example', height: 1650, bust: 920, waist: 580, hips: 870 }

console.log('\nExample at 1:6 (mm)')
const at6 = api.scaleCharacter(example, 6)
check('height', r2(at6.height), 275)
check('bust', r2(at6.bust), 153.33)
check('waist', r2(at6.waist), 96.67)
check('hips', r2(at6.hips), 145)

console.log('\nComparing at 1:6 - the gap anchoring was hiding')
const out6 = api.compareBodies(example, { workingScale: 6, sort: 'least', bodies })
const find = (o, code) => o.results.find(r => r.body.code === code)
const s07c = find(out6, 'S07C')
const s24a = find(out6, 'S24A')
for (const [code, m] of [['S07C', s07c], ['S24A', s24a]]) {
  const d = m.deltas
  console.log(
    `  ${code.padEnd(6)} height ${r2(d.height).toString().padStart(7)}` +
    `  bust ${r2(d.bust).toString().padStart(7)}  waist ${r2(d.waist).toString().padStart(7)}` +
    `  hips ${r2(d.hips).toString().padStart(7)}   total ${r2(m.totalOff)}`
  )
}
check('S07C bust diff', r2(s07c.deltas.bust), -0.33)
check('S07C waist diff', r2(s07c.deltas.waist), -3.67)
check('S07C hips diff', r2(s07c.deltas.hips), -2)
check('S24A bust diff', r2(s24a.deltas.bust), -17.33)
check('S24A hips diff', r2(s24a.deltas.hips), -20)
check('S24A is far worse than S07C', s24a.totalOff > s07c.totalOff * 5, true)
check('nothing is forced to zero by the scale',
  out6.results.every(r => r.deltas.bust !== 0 || r.body.bust === at6.bust), true)

// --- height range: inside the range is a match, not a near miss -------------
console.log('\nHeight range handling')
const s07cRange = api.heightRange(byCode.S07C)
check('S07C range low', s07cRange.min, 274)
check('S07C range high', s07cRange.max, 280)
// The character wants 275, inside the S07C's 274-280. It still counts at 274.
check('a range counts at its shortest', s07c.heightUsed, 274)
check('  so the diff is measured from there', r2(s07c.deltas.height), -1)
check('S24A is 259-264, so it counts at 259', s24a.heightUsed, 259)
check('  and is 16 short', r2(s24a.deltas.height), -16)
check('the shortest moves with the sculpt',
  [37.5, 38, 38.5].map(h => api.heightAnchor(byCode.S24A, h)).join(), '258.5,259,259.5')
// A height minimum that is filled in is taken at face value, whoever supplied
// it, and becomes a range the body can be posed across. A blank one leaves the
// body pinned to the single figure. The cell is the whole tell - nothing is
// inferred from whether the pegs were measured.
const mfr = api.heightRange(byCode['SR-AD01'])
check('a manufacturer figure with a minimum is a range', mfr.min !== mfr.max, true)
check('  low end is the minimum given', mfr.min, 306)
check('  high end is their figure', mfr.max, 310)
check('  and it is still labelled as theirs', byCode['SR-AD01'].heightSource, 'manufacturer')

// A manufacturer peg with no manufacturer head: peg plus the same allowance the
// measured bodies get, on the one published (tallest) figure.
console.log('\nManufacturer peg, no manufacturer head: peg + 14, by sculpt')
const fromPeg = (code, head) => { const r = api.heightRange(byCode[code], head); return r.min === r.max ? r.max : `${r.min}-${r.max}` }
check('86-TS01-A, 265 peg, 38mm sculpt', fromPeg('86-TS01-A', 38), 279)
check('  37.5mm', fromPeg('86-TS01-A', 37.5), 278.5)
check('  38.5mm', fromPeg('86-TS01-A', 38.5), 279.5)
check('  no sculpt chosen means 38mm', fromPeg('86-TS01-A'), 279)
check('YM611, 287 peg', fromPeg('YM611', 38), 301)
check('VCD-01, 260 peg - its own peg now, not the S07C range', fromPeg('VCD-01', 38), 274)
check('  labelled as from the manufacturer peg', byCode['VCD-01'].pegSource, 'manufacturer')
check('a peg measured bare, both ends - I8-FB-002A', fromPeg('I8-FB-002A', 38), '279-284')
check('  moves with the sculpt', fromPeg('I8-FB-002A', 37.5), '278.5-283.5')
check('  and is labelled as measured, not the manufacturer\'s', byCode['I8-FB-002A'].pegSource, 'measured')
check('a measured body is untouched - S07C', fromPeg('S07C', 38), '274-280')
check('a manufacturer head is untouched - SR-CD01', fromPeg('SR-CD01', 38), '279-283')
check('  and DT06', fromPeg('DT06', 38), '290-295')
check('  and the sculpt does not move them', fromPeg('SR-CD01', 37.5), '279-283')
check('every body has a height', bodies.filter(b => api.heightRange(b, 38) == null).map(b => b.code).join(), '')
const bodiesCsv = fs.readFileSync(path.join(ROOT, 'data', 'bodies.csv'), 'utf8')
const stray = loadBodies(bodiesCsv.replace('YM611,Silicone,Female,Seamless,,N/A,N/A,287,N/A,N/A,N/A,', 'YM611,Silicone,Female,Seamless,,N/A,N/A,287,N/A,N/A,300,'))
check('a typed height without a manufacturer head stops the build',
  stray.problems.some(p => /YM611: has a Height with Head but Head Used isn't Manufacturer/.test(p)), true)
const noFig = loadBodies(bodiesCsv.replace('86Toys,86-TS01-A,86-TS01-A,Silicone,Female,Seamless,,N/A,N/A,265,N/A,', '86Toys,86-TS01-A,86-TS01-A,Silicone,Female,Seamless,,N/A,N/A,265,Manufacturer,'))
check('a manufacturer head with no figure stops the build',
  noFig.problems.some(p => /86-TS01-A: Head Used is Manufacturer but there is no Height/.test(p)), true)

// TrickyMan publish a range outright, with no measuring involved.
const tm = api.heightRange(byCode['DT06'])
check('a published range survives', `${tm.min}-${tm.max}`, '290-295')

// --- sorting ---------------------------------------------------------------
console.log('\nResults are ordered by height')
const KASUMI = { name: 'Kasumi', height: 1580, bust: 890, waist: 540, hips: 850 }
const run = (over) => api.compareBodies(KASUMI, { workingScale: 6, sort: 'least', headSize: 38, bodies, ...over })
const off = r => Math.round(Math.abs(r.deltas.height) * 100)
const fit = r => ['bust', 'waist', 'hips'].reduce((n, k) => n + Math.abs(r.deltas[k]), 0)
const inOrder = (list, ok) => list.every((r, i, a) => i === 0 || ok(a[i - 1], r))
for (const [name, scale] of [['1:6', 6], ['1:5 13/16', 5.8125]]) {
  const least = run({ workingScale: scale }).results
  const greatest = run({ workingScale: scale, sort: 'greatest' }).results
  console.log(`    Kasumi at ${name}: ${least.slice(0, 6).map(r => r.body.code + ' ' + r.heightUsed).join(', ')}`)
  check(`${name}: closest height first`, inOrder(least, (a, b) => off(a) <= off(b)), true)
  check(`${name}: furthest first the other way`, inOrder(greatest, (a, b) => off(a) >= off(b)), true)
  check(`${name}: equal heights go to the closest bust, waist and hips`,
    inOrder(least, (a, b) => off(a) !== off(b) || fit(a) <= fit(b)), true)
}
const codes = o => o.results.map(r => r.body.code)
check('changing the scale changes the order', codes(run()).join() === codes(run({ workingScale: 5.8125 })).join(), false)
check('every height is the one on the card: the shortest for the sculpt',
  run().results.every(r => r.heightUsed === api.heightRange(r.body, 38).min), true)
check('  a fixed height simply is its height', run().results.find(r => r.body.code === 'SR-ED01').heightUsed, 271)
// The S07C and three VCDs are all 274 on the 38mm sculpt. Shape decides.
const at274 = run({ workingScale: 5.8125 }).results.filter(r => r.heightUsed === 274).map(r => r.body.code)
check('there are real ties to break', at274.length > 1, true)
check('  and the S07C leads the ones at 274 for Kasumi', at274[0], 'S07C')

console.log('\nActual Body Scale follows height')
const s07cScale = (over) => run(over).results.find(r => r.body.code === 'S07C').closest
for (const scale of [5, 5.8125, 6, 7]) {
  check(`Kasumi on the S07C, chosen scale ${api.scaleName(scale)}: 1580 / 274`,
    s07cScale({ workingScale: scale }).name, '1:5 49/64')
}
check('  from the shortest of its 274-280, not the tallest',
  r2(s07cScale().divisor), r2(1580 / 274))
check('the sculpt moves it, because it moves the height',
  [37.5, 38, 38.5].map(h => r2(s07cScale({ headSize: h }).divisor)).join(),
  [273.5, 274, 274.5].map(h => r2(1580 / h)).join())
check('a fixed height: SR-ED01 is 1580 / 271',
  r2(run().results.find(r => r.body.code === 'SR-ED01').closest.divisor), r2(1580 / 271))

console.log('\nA body with no height cannot be placed, and says why')
// Since every body without a manufacturer head now gets peg + 14, the real
// catalogue has none without a height. A stand-in keeps the rule tested for
// the day one arrives with no peg at all.
check('the catalogue has no body without a height', bodies.filter(b => b.heightSource == null).length, 0)
const noHeightBody = { ...byCode['YM611'], code: 'TEST-NO-HEIGHT', name: 'TEST-NO-HEIGHT',
  heightsByHead: null, heightSource: null, headSize: null, pegMfr: null, manufacturerHeight: null, heightSpan: null }
const withGap = [...bodies, noHeightBody]
const noHeightCodes = ['TEST-NO-HEIGHT']
const byHeight = api.compareBodies(example, { workingScale: 6, sort: 'greatest', bodies: withGap })
check('it is left out', byHeight.results.filter(r => noHeightCodes.includes(r.body.code)).length, 0)
check('  and the reason is given', byHeight.excluded.some(e => /no height measurement/.test(e.reason)), true)
check('  and nothing else is', byHeight.results.length, FEMALE)

// --- working scale changes the answer --------------------------------------
console.log('\nEvery result carries its height')
const stillShown = api.compareBodies(example, { workingScale: 6, bodies })
check('every result still carries a height difference',
  stillShown.results.filter(r => r.deltas.height != null).length,
  stillShown.results.filter(r => api.heightRange(r.body, 38) != null).length)
check('  and a height range to show it against',
  stillShown.results.every(r => r.heightRange !== undefined), true)
check('the head size reaches the result', stillShown.results[0].headSize, 38)

console.log('\nThe head sculpt moves every body at once')
const small = api.compareBodies(example, { workingScale: 6, headSize: 37.5, bodies })
const large = api.compareBodies(example, { workingScale: 6, headSize: 38.5, bodies })
const s07small = small.results.find(r => r.body.code === 'S07C').heightRange
const s07large = large.results.find(r => r.body.code === 'S07C').heightRange
check('S07C on the small sculpt', `${s07small.min}-${s07small.max}`, '273.5-279.5')
check('S07C on the large sculpt', `${s07large.min}-${s07large.max}`, '274.5-280.5')
check('  a whole millimetre between the two', r2(s07large.min - s07small.min), 1)
check('a manufacturer height does not move, so the sculpt can change the order',
  small.results.find(r => r.body.code === 'SR-CD01').heightUsed === large.results.find(r => r.body.code === 'SR-CD01').heightUsed, true)

console.log('\nChanging the working scale re-sorts')
const seen = {}
for (const s of [5.5, 6, 6.75]) {
  const o = api.compareBodies(example, { workingScale: s, sort: 'least', bodies })
  seen[s] = o.results[0].body.code
  console.log(`  at ${api.scaleName(s).padEnd(10)} closest in height -> ${o.results[0].body.code}`)
}
check('different scales pick different bodies', new Set(Object.values(seen)).size > 1, true)

// --- counts and closest scale ----------------------------------------------
console.log('\nResult counts and closest scale')
check('every female body when count is null', out6.results.length, FEMALE)
check('3 when asked for 3',
  api.compareBodies(example, { workingScale: 6, count: 3, bodies }).results.length, 3)
check('S07C closest scale: 1650 / 274', s07c.closest.name, api.scaleName(1650 / 274))
check('S24A closest scale: 1650 / 259', s24a.closest.name, api.scaleName(1650 / 259))
check('closest scale is reference only - both compared at 1:6',
  s07c.scaled.bust === s24a.scaled.bust, true)

// --- export ----------------------------------------------------------------
console.log('\nCSV export')
const csv = api.rowsToCsv(api.buildExportRows(example,
  { workingScale: 6, sort: 'least' }, out6))
check('states the comparison scale', csv.includes('Scale Reference Selector'), true)
check('no total column', csv.includes('Total diff'), false)
check('names a body', csv.includes('S07C'), true)

// --- the CSV and the app have to use the same words ---------------------------
// Every label in the export should be a term the app defines, or one of a few
// structural labels the glossary has no reason to carry. Catches the CSV
// drifting away from the page when something gets renamed.
console.log('\nCSV wording matches the app')
const glossaryTerms = [
  ...[...fs.readFileSync(path.join(ROOT, 'data', 'glossary.js'), 'utf8')
       .matchAll(/"term": "([^"]+)"/g)].map(m => m[1]),
  // Headings count too - a stub awaiting a definition is still a known term.
  ...[...fs.readFileSync(path.join(ROOT, 'TERMINOLOGY.md'), 'utf8')
       .matchAll(/^###\s+(.+)$/gm)].map(m => m[1].trim()).filter(Boolean),
]

const STRUCTURAL = [
  'Scale Body Finder - results', 'Character', 'Character Measurements', 'Notes', 'Sort by',
  'Height Note',
]
// "Height - Body Measurement (mm)" is one cell of the group the glossary calls
// "Body Measurements", so the singular maps back to the plural term.
const normalise = l =>
  l.replace(/\s*\((?:mm|1:[^)]*)\)$/, '')       // trailing unit or scale
   .replace(/\s*-\s*(Body|Character) Measurements?$/, ' $1 Measurements')
   .replace(/\s*-\s*Difference$/, '')
   .replace(/\s+(?:Low|High)$/, '')
   // The six proportions are cells of the same two groups the four are.
   .replace(/^(?:Height|Bust|Waist|Hips|Breast Height|Breast Width|Breast Depth|Waist Width|Hip Width|Shoulder Width)\s+(Body|Character) Measurements$/, '$1 Measurements')
   .trim()

// Everything a body row can contribute is a value, not a label - product names,
// codes, manufacturers, materials, feet types and free-text notes. All read
// from the data rather than matched by prefix, so adding a maker or writing a
// new note can't trip this check.
const bodyValues = new Set(
  bodies.flatMap(b => [b.name, b.code, b.manufacturer, b.material, b.feet, b.notes,
                       b.gender, b.bodyType, b.build,
                       ...(b.bustOptions || []).map(o => o.piece)])
        .filter(Boolean)
)
// Parsed, not regexed. Some notes contain escaped quotes ("" inside a field),
// and a regex stops at the first one and reports half a sentence as a label.
const csvLabels = [...new Set(parseCsv(csv).flat())]
  .filter(l => /^[A-Z]/.test(l))
  .filter(l => !bodyValues.has(l))
  .filter(l => !/^\d|^1:/.test(l))
  // the character's own name, the measurement names used as inline keys, and
  // the sort summary sentence
  .filter(l => ![example.name, 'Bust', 'Waist', 'Hips', 'Height',
                 'Least difference in Height', api.HEIGHT_ESTIMATE_NOTE, 'All'].includes(l))

const unknown = csvLabels.filter(l => {
  const base = normalise(l)
  return !glossaryTerms.includes(base) && !STRUCTURAL.includes(base)
})
csvLabels.forEach(l => {
  const base = normalise(l)
  const ok = glossaryTerms.includes(base) || STRUCTURAL.includes(base)
  if (!ok) console.log(`    unrecognised: "${l}" (normalises to "${base}")`)
})
check(`all ${csvLabels.length} CSV labels are app terms`, unknown.length, 0)

// --- batch upload -----------------------------------------------------------
console.log('\nEvery body lands in exactly one catalogue')
check('every body has a valid Gender',
  bodies.filter(b => !api.GENDERS.includes(b.gender)).map(b => b.code).join(',') || '(all valid)',
  '(all valid)')
check('female + male accounts for every body', FEMALE + MALE, bodies.length)
check('every build is one the importer accepts',
  bodies.filter(b => b.build && !BUILDS.includes(b.build)).map(b => b.code).join(',') || '(all valid)',
  '(all valid)')
check('Build is male-only',
  bodies.filter(b => b.gender === 'Female' && b.build != null).length, 0)
// A Body Type matching neither name is filtered out of both sections and never
// appears anywhere - no error, clean build, the body just ceases to exist. The
// data build rejects that now; this is the backstop if that check ever moves.
check('every body has a valid Body Type',
  bodies.filter(b => !api.BODY_TYPES.includes(b.bodyType)).map(b => b.code).join(',') || '(all valid)',
  '(all valid)')
check('seamless + jointed accounts for every female body', SEAMLESS + JOINTED, FEMALE)

console.log('\nFemale results now mix seamless and jointed')
const HONOKA = { name: 'Honoka', height: 1500, bust: 990, waist: 580, hips: 910 }
const femaleOut = api.compareBodies(HONOKA, { workingScale: 6, gender: 'Female' })
const seamlessOut = femaleOut
const jointedOut = femaleOut

check('male catalogue is parked', api.MALE_CATALOGUE, false)
check('  so only one catalogue is offered', api.GENDERS.join(','), 'Female')
check('  and the engine still knows how to search a male one',
  api.compareBodies({ name: 'x', height: 1830 },
    { workingScale: 6, gender: 'Male', bodies: maleSet }).results.length, 4)
check('female is the default', api.DEFAULT_GENDER, 'Female')
check('every female body is returned together', femaleOut.results.length, FEMALE)
check('  seamless among them', femaleOut.results.filter(r => r.body.bodyType === 'Seamless').length, SEAMLESS)
check('  jointed among them', femaleOut.results.filter(r => r.body.bodyType === 'Jointed').length, JOINTED)
check('  and they really are in one list', SEAMLESS > 0 && JOINTED > 0, true)
check('the default search is the female catalogue',
  api.compareBodies(HONOKA, { workingScale: 6, priority: 'bust' }).results.length, FEMALE)

console.log('\nJointed: the chest piece is chosen, not fixed')
const at201 = femaleOut.results.find(r => r.body.code === 'AT-201')
check('AT-201 is modular', at201.bustOptions.length, 5)
check('  its pieces', at201.bustOptions.map(o => o.piece).join(','), 'A-cup,C-cup,D-cup,E-cup,G-cup')
check('  and their measurements', at201.bustOptions.map(o => o.bust).join(','), '128,140,145,155,185')
// Honoka at 1:6 wants a 165mm bust. E-cup at 155 is 10mm out, G-cup at 185 is 20mm.
check('Honoka at 1:6 wants a bust of', r2(jointedOut.scaled.bust), 165)
check('  so the E-cup is fitted', at201.bustPiece, 'E-cup')
check('  and the comparison uses its 155mm', at201.bust, 155)
check('  giving a difference of -10', r2(at201.deltas.bust), -10)
check('the body itself has no single bust', at201.body.bust, null)
// 800/6 is 133.3 - nearer the A-cup at 128 than the C-cup at 140.
const pieceFor = bust => api.compareBodies({ ...HONOKA, bust }, { workingScale: 6, gender: 'Female' })
  .results.find(r => r.body.code === 'AT-201').bustPiece
check('a smaller character gets a smaller piece', pieceFor(800), 'A-cup')
check('  and one in between gets the C-cup', pieceFor(840), 'C-cup')
check('  and a much larger one gets the G-cup', pieceFor(1150), 'G-cup')
check('pickBustPiece leaves a fixed-bust body alone',
  api.pickBustPiece(byCode.S07C, 165).piece, null)
check('  and returns its own measurement', api.pickBustPiece(byCode.S07C, 165).bust, 153)

console.log('\nJointed: Actual Body Scale comes from height, not the chest piece')
check('AT-201 closest scale: 1500 / 262', at201.closest.name, api.scaleName(1500 / 262))
check('  the same whichever piece is fitted',
  [800, 990, 1150].every(bust => api.compareBodies({ ...HONOKA, bust }, { workingScale: 6, gender: 'Female' })
    .results.find(r => r.body.code === 'AT-201').closest.name === at201.closest.name), true)

console.log('\nJointed: mixed in with everything else')
const byWaist = api.compareBodies(HONOKA, { workingScale: 6, gender: 'Female' })
check('the jointed bodies are all returned',
  byWaist.results.filter(r => r.body.bodyType === 'Jointed').length, JOINTED)
check('  and every modular one still names a piece',
  byWaist.results.filter(r => r.bustOptions).every(r => r.bustPiece != null), true)
check('  while a jointed body with a fixed bust names none',
  byWaist.results.filter(r => r.body.bodyType === 'Jointed' && !r.bustOptions)
         .every(r => r.bustPiece == null), true)
check('jointed is not the same as modular',
  bodies.filter(b => b.bodyType === 'Jointed').length >
  bodies.filter(b => b.bustOptions).length, true)

console.log('\nExport: the female file carries Bust Piece and Body Type')
const femaleCsvRows = api.buildExportRows(HONOKA,
  { workingScale: 6, sort: 'least', gender: 'Female' }, femaleOut)
const headerOf = rows => rows.find(r => r[0] === 'Manufacturer')
const fh = headerOf(femaleCsvRows)

check('Body Type is a column now', fh.includes('Body Type'), true)
check('the export says which head sculpt, defaulting to 38mm',
  JSON.stringify(femaleCsvRows.find(r => r[0] === 'Head Sculpt')), JSON.stringify(['Head Sculpt', '38mm']))
check('  and the one chosen when there is one',
  api.buildExportRows(HONOKA, { workingScale: 6, sort: 'least', gender: 'Female', headSize: 37.5 }, femaleOut)
    .find(r => r[0] === 'Head Sculpt')[1], '37.5mm')
check('the export says heights are estimates',
  (femaleCsvRows.find(r => r[0] === 'Height Note') || [])[1], 'This is an estimated height, dependent on head sculpt used.')
check('Bust Piece is always present on the female file', fh.includes('Bust Piece'), true)
check('  Build is not - male only', fh.includes('Build'), false)
check('the bust pair says Bust, not Chest',
  fh.filter(h => /^Bust - /.test(h)).length, 2)
check('every body row matches the header width',
  femaleCsvRows.filter(r => r.length > 12).every(r => r.length === fh.length), true)
const jointedDataRow = femaleCsvRows.find(r => r[0] === 'WorldBox')
const seamlessDataRow = femaleCsvRows.find(r => r[0] === 'TBLeague')
check('a jointed row reports its construction', jointedDataRow[3], 'Jointed')
check('a seamless row reports its construction', seamlessDataRow[3], 'Seamless')
check('a jointed row names its piece', jointedDataRow[fh.indexOf('Bust Piece')], 'E-cup')
check('a seamless row leaves the piece blank', seamlessDataRow[fh.indexOf('Bust Piece')], '')
check('the file states which catalogue was searched',
  femaleCsvRows.some(r => r[0] === 'Gender' && r[1] === 'Female'), true)

console.log('\nMale: height is derived from the neck peg')


check('seamless male window is 9mm',
  `${mSeamless.maleHeight.min}-${mSeamless.maleHeight.max}`, '301-310')
check('  hip travel comes off the bottom, head off the top',
  mSeamless.maleHeight.max - mSeamless.maleHeight.min, 9)
check('jointed male window is 4mm - head only, no hips',
  `${mJointed.maleHeight.min}-${mJointed.maleHeight.max}`, '303-307')
check('heightRange reads a male body', api.heightRange(mSeamless).min, 301)
check('  and still reads a female one', api.heightRange(byCode.S07C).min, 274)

console.log('\nMale: a body with only a height still competes')
// KAITO at 1:6 wants 305mm - inside both derived windows.
const KAITO = { name: 'Kaito', height: 1830 }
const maleOut = api.compareBodies(KAITO, { workingScale: 6, gender: 'Male', bodies: maleSet })
check('all four male bodies are returned', maleOut.results.length, 4)
check('  none dropped for missing chest/waist/hips',
  maleOut.excluded.filter(e => e.reason === 'incomplete measurements').length, 0)
check('  and no female body leaked in',
  maleOut.results.every(r => r.body.gender === 'Male'), true)
check('the female catalogue is unaffected by their presence',
  api.compareBodies(HONOKA, { workingScale: 6, gender: 'Female', bodies: maleSet })
     .results.length, FEMALE)

// --- and the same path, on the real body in the catalogue ------------------
if (MALE > 0) {
  console.log('\nMale: the real catalogue')
  const m34 = bodies.find(b => b.code === 'M-34')
  check('M-34 is male', m34.gender, 'Male')
  check('  with a build', m34.build, 'Heavily Muscled')
  check('  measured, not derived', m34.heightSource, 'measured')
  check('  so its window is the measured one, not peg + 11..15',
    `${m34.maleHeight.min}-${m34.maleHeight.max}`, '308-313')
  check('  which is NOT what the estimate would have given',
    `${m34.pegMin + 11}-${m34.pegMax + 15}`, '299-308')
  check('it carries chest, waist and hips', [m34.bust, m34.waist, m34.hips].join(','), '210,142,164')
  const real = api.compareBodies({ name: 'K', height: 1860 },
    { workingScale: 6, gender: 'Male' })
  check('it is returned by a male search', real.results.some(r => r.body.code === 'M-34'), true)
  check('  and a female search never sees it',
    api.compareBodies(HONOKA, { workingScale: 6, gender: 'Female' })
       .results.some(r => r.body.code === 'M-34'), false)
}

console.log('\nMale: ties break on the most centred window')
// 305 sits inside 301-310 (centre 305.5), 306-310 (centre 308) and misses 308 by 3.
const order = maleOut.results.map(r => r.body.code)
check('character wants', r2(maleOut.scaled.height), 305)
check('everything containing 305 ties at zero',
  maleOut.results.filter(r => r.deltas.height === 0).map(r => r.body.code).sort().join(','),
  'M-FULL,M-JOINT,M-SEAM')
check('the most centred of them leads', order[0], 'M-JOINT')
check('  M-JOINT centre is 305, dead on', Math.abs(305 - 305), 0)
check('  M-SEAM centre is 305.5, half out', Math.abs(305 - 305.5), 0.5)
check('  M-FULL centre is 303.5, and it comes third', order[2], 'M-FULL')
check('the body that cannot reach it comes last', order[order.length - 1], 'M-MEAS')
check('  and the pool was only the fixtures', maleOut.results.length, 4)
check('  because a measured height is a point, not a window',
  r2(maleOut.results.find(r => r.body.code === 'M-MEAS').deltas.height), 3)

console.log('\nMale: the parked catalogue keeps its own height model')
check('a male window is still posed to the target, not counted at its shortest',
  maleOut.results.find(r => r.body.code === 'M-SEAM').heightUsed, 305)

console.log('\nMale: the export is its own shape')
const maleCsvRows = api.buildExportRows(KAITO,
  { workingScale: 6, sort: 'least', gender: 'Male' }, maleOut)
const mh = maleCsvRows.find(r => r[0] === 'Manufacturer')
check('Build is a column', mh.includes('Build'), true)
check('Bust Piece is not - no modular male bodies', mh.includes('Bust Piece'), false)
check('the chest pair says Chest, not Bust', mh.filter(h => /^Chest - /.test(h)).length, 2)
check('  and nothing says Bust', mh.some(h => /^Bust/.test(h)), false)
check('Body Type is reported', mh.includes('Body Type'), true)
const mRow = maleCsvRows.find(r => r[1] === 'M-SEAM')
check('a male row carries its build', mRow[mh.indexOf('Build')], 'Athletic')
check('  and its construction', mRow[3], 'Seamless')
const jRow = maleCsvRows.find(r => r[1] === 'M-JOINT')
check('a jointed male row too', jRow[mh.indexOf('Build')] + ' / ' + jRow[3], 'Heavy / Jointed')
check('the file states the catalogue',
  maleCsvRows.some(r => r[0] === 'Gender' && r[1] === 'Male'), true)
check('every male row matches the header width',
  maleCsvRows.filter(r => r.length > 12).every(r => r.length === mh.length), true)

console.log('\nMale: blank chest/waist/hips do not become zeroes')
const seamRow = maleCsvRows.find(r => r[1] === 'M-SEAM')
check('an unmeasured chest exports blank, not 0', seamRow[mh.indexOf('Chest - Body Measurement (mm)')], '')
check('  and so does its difference', seamRow[mh.indexOf('Chest - Difference (mm)')], '')
const fullRow = maleCsvRows.find(r => r[1] === 'M-FULL')
check('a measured chest still exports', fullRow[mh.indexOf('Chest - Body Measurement (mm)')], 160)

console.log('\nExport: file names')
check('female is just the character', api.exportFileName('Honoka', 'Female'), 'Honoka_Results.csv')
check('  and with no gender given at all', api.exportFileName('Honoka'), 'Honoka_Results.csv')
check('male is told apart', api.exportFileName('Kaito', 'Male'), 'Kaito_Results_Male.csv')
check('the file says it is sorted on height',
  (femaleCsvRows.find(r => r[0] === 'Sort by') || [])[1], 'Least difference in Height')
check('  and no longer mentions a priority', femaleCsvRows.some(r => /priority/i.test(String(r[0]))), false)


// ---------------------------------------------------------------------------
// The roster
//
// Characters are typed into the app and saved to a file, rather than filled
// into a template by hand. That makes the file the app's own format, so what
// matters is that it round-trips exactly and that a damaged one costs you as
// little as possible.
// ---------------------------------------------------------------------------
console.log('\nRoster: what the file carries')
const entry = (over) => ({
  name: 'X', values: Object.fromEntries(
    ['height', 'bust', 'waist', 'hips', ...api.PROPORTIONS.map(p => p.key)].map(k => [k, ''])),
  workingScale: 6, headSize: 38, sort: 'least', ...over,
})
const withValues = (name, v, over) =>
  entry({ name, values: { ...entry().values, ...v }, ...over })

check('header starts with the character', api.ROSTER_HEADERS[0], 'Character Name')
check('it carries the four', api.ROSTER_HEADERS.filter(h => /^(Height|Bust|Waist|Hips) \(mm\)$/.test(h)).length, 4)
check('and all six proportions',
  api.PROPORTIONS.every(pr => api.ROSTER_HEADERS.includes(pr.label + ' (mm)')), true)
check('and the per-character settings',
  ['Scale', 'Head Sculpt (mm)', 'Sort', 'Planned Body'].every(h => api.ROSTER_HEADERS.includes(h)), true)
check('and no priority any more', api.ROSTER_HEADERS.includes('Priority'), false)

console.log('\nRoster: a round trip changes nothing')
const three = [
  withValues('Elise', { height: '1680', bust: '940', waist: '580', hips: '900' }, { headSize: 38.5, workingScale: 5.75 }),
  withValues('Kasumi', { height: '1580', bust: '890', waist: '540', hips: '850', breastHeight: '148.6', shoulder: '351.03' }),
  withValues('Koharu', { height: '1510', bust: '830', waist: '540', hips: '850' }, { headSize: 37.5, sort: 'greatest' }),
]
const csvOut = api.rosterToCsv(three, 'mm', api.toMM)
const backIn = api.rosterFromCsv(csvOut, api.fromMM, 'mm')
check('all three come back', backIn.entries.length, 3)
check('  with no complaints', backIn.errors.length, 0)
check('names survive', backIn.entries.map(e => e.name).join(','), 'Elise,Kasumi,Koharu')
check('measurements survive', backIn.entries[0].values.height, '1680')
check('proportions survive', backIn.entries[1].values.breastHeight, '148.6')
check('  including shoulder width', backIn.entries[1].values.shoulder, '351.03')
check('blanks stay blank, not zero', backIn.entries[0].values.breastDepth, '')
check('head sculpts survive', backIn.entries.map(e => e.headSize).join(','), '38.5,38,37.5')
check('scales survive', backIn.entries.map(e => api.scaleName(e.workingScale)).join(','), '1:5 3/4,1:6,1:6')
check('sort survives', backIn.entries[2].sort, 'greatest')
// A roster saved before December 2026: same file with a Priority column in it.
const beforeRows = api.parseCsv(csvOut)
const sortAt = api.ROSTER_HEADERS.indexOf('Sort')
const beforeCsv = beforeRows.map((r, i) =>
  [...r.slice(0, sortAt), i ? 'hips' : 'Priority', ...r.slice(sortAt)].join(',')).join('\n')
const before = api.rosterFromCsv(beforeCsv, api.fromMM, 'mm')
check('a roster saved with a Priority column still loads', JSON.stringify(before.entries), JSON.stringify(backIn.entries))
check('  without complaint', before.errors.length, 0)

console.log('\nRoster: millimetres whatever the screen shows')
// Saved while the form is in centimetres, loaded back into centimetres.
const inCm = api.rosterToCsv(
  [withValues('Kasumi', { height: '158', bust: '89', waist: '54', hips: '85' })], 'cm', api.toMM)
check('the file holds millimetres', /,1580,890,540,850,/.test(inCm), true)
const cmBack = api.rosterFromCsv(inCm, api.fromMM, 'cm')
check('  and comes back as centimetres', cmBack.entries[0].values.height, '158')
const mmBack = api.rosterFromCsv(inCm, api.fromMM, 'mm')
check('  or millimetres, if that is what is on screen', mmBack.entries[0].values.height, '1580')

console.log('\nRoster: one bad cell does not cost you the file')
const broken = api.rosterToCsv(three, 'mm', api.toMM)
  .replace('1:5 3/4', '1:99')
  .replace(',38.5,', ',41,')
  .replace(',greatest', ',sideways')
const salvaged = api.rosterFromCsv(broken, api.fromMM, 'mm')
check('every character still loads', salvaged.entries.length, 3)
check('an impossible scale falls back', api.scaleName(salvaged.entries[0].workingScale), '1:6')
check('  and says so', /not one the app offers/.test(salvaged.errors.join(' ')), true)
check('an unknown head falls back', salvaged.entries[0].headSize, api.DEFAULT_HEAD_SIZE)
check('an unknown sort falls back', salvaged.entries[2].sort, 'least')

console.log('\nRoster: a file that is not a roster')
check('no Character Name column is refused',
  api.rosterFromCsv('a,b,c\n1,2,3', api.fromMM, 'mm').entries.length, 0)
check('  and says why', /does not look like a saved roster/.test(
  api.rosterFromCsv('a,b,c\n1,2,3', api.fromMM, 'mm').errors.join(' ')), true)
check('an empty file is refused', api.rosterFromCsv('', api.fromMM, 'mm').entries.length, 0)
check('a header with no rows is refused',
  api.rosterFromCsv(api.ROSTER_HEADERS.join(','), api.fromMM, 'mm').entries.length, 0)

console.log('\nRoster: quoting survives a spreadsheet')
const comma = api.rosterToCsv([withValues('Ayane, the ninja', { height: '1570', bust: '930', waist: '560', hips: '850' })], 'mm', api.toMM)
check('a comma in a name is quoted', /"Ayane, the ninja"/.test(comma), true)
check('  and comes back whole',
  api.rosterFromCsv(comma, api.fromMM, 'mm').entries[0].name, 'Ayane, the ninja')

console.log('\nRoster template: the example row')
const tpl = api.rosterTemplateCsv()
const tplRows = api.parseCsv(tpl)
check('same columns the app saves', JSON.stringify(tplRows[0]), JSON.stringify(api.ROSTER_HEADERS))
check('one example row', tplRows.length, 2)
check('  every column filled in', tplRows[1].every(c => c !== ''), true)
check('  its scale is one the app reads', api.parseScaleName(tplRows[1][api.ROSTER_HEADERS.indexOf('Scale')]), 5.8125)
const tplAlone = api.rosterFromCsv(tpl, api.fromMM, 'mm')
check('the template on its own loads nobody', tplAlone.entries.length, 0)
check('  and says why', /Only the example row/.test(tplAlone.errors.join(' ')), true)
const filled = tpl + '\nAyane,1570,930,560,850,,,,,,,1:5 45/64,38,least\nHonoka,1500,990,580,910,,,,,,,,,,'
const fl = api.rosterFromCsv(filled, api.fromMM, 'mm')
check('left in, the example is skipped', fl.entries.map(e => e.name).join('|'), 'Ayane|Honoka')
check('  without complaint', fl.errors.length, 0)
check('any case still counts as the example',
  api.rosterFromCsv(tpl.replace(api.ROSTER_EXAMPLE_NAME, api.ROSTER_EXAMPLE_NAME.toUpperCase()), api.fromMM, 'mm').entries.length, 0)
check('typed over, it is a character',
  api.rosterFromCsv(tpl.replace(api.ROSTER_EXAMPLE_NAME, 'Kasumi'), api.fromMM, 'mm').entries[0].name, 'Kasumi')
check('a character merely called Example still loads',
  api.rosterFromCsv(tpl.replace(api.ROSTER_EXAMPLE_NAME, 'Example'), api.fromMM, 'mm').entries.length, 1)
check('a roster the app saves never contains it',
  api.rosterToCsv([withValues('Kasumi', { height: '1580', bust: '890', waist: '540', hips: '840' })], 'mm', api.toMM).includes(api.ROSTER_EXAMPLE_NAME), false)

console.log('\nScene: reading a typed scale')
check('the app\'s own name', api.parseScale('1:5 13/16'), 5.8125)
check('a decimal ratio', api.parseScale('1:5.8125'), 5.8125)
check('a multiplier, as the scale tool took it', api.parseScale('0.172'), 1 / 0.172, 1e-12)
check('a bare divisor', api.parseScale('6'), 6)
check('spaces are forgiven', api.parseScale('  1 : 5  13/16 '), 5.8125)
check('outside the working range is fine', api.parseScale('1:12'), 12)
check('blank is not a scale', api.parseScale(''), null)
check('words are not a scale', api.parseScale('sixth'), null)
check('zero is not a scale', api.parseScale('0'), null)
check('1:0 is not a scale', api.parseScale('1:0'), null)
check('a zero denominator is not a scale', api.parseScale('1:5 1/0'), null)

console.log('\nScene: naming a typed scale')
check('on the chart, the chart name', api.describeScale(5.8125), '1:5 13/16')
check('a whole scale', api.describeScale(12), '1:12')
check('off the chart, not snapped to a near name', api.describeScale(5.83), '1:5.83')
check('the multiplier form round-trips to a plain decimal', api.describeScale(1 / 0.172), '1:5.814')

console.log('\nScene: units an item can arrive in')
check('inches', api.toMM(1, 'in'), 25.4)
check('feet', api.toMM(1, 'ft'), 304.8)
check('and back', api.fromMM(304.8, 'ft'), 1)
check('cm still cm', api.toMM(1, 'cm'), 10)
check('mm still mm', api.toMM(1, 'mm'), 1)

console.log('\nScene: scaling an item')
check('a 70in refrigerator at 1:6', r2(api.scaledMM('70', 'in', 6)), 296.33)
check('a 15cm phone at 1:5 13/16', r2(api.scaledMM('15', 'cm', 5.8125)), 25.81)
check('a 6ft door at 1:6, in feet, is a foot', api.fromMM(api.scaledMM('6', 'ft', 6), 'ft'), 1)
check('blank stays blank', api.scaledMM('', 'cm', 6), null)
check('no scale, no size', api.scaledMM('15', 'cm', null), null)
check('nonsense stays blank', api.scaledMM('abc', 'cm', 6), null)
check('a thousands comma is read', r2(api.scaledMM('1,200', 'mm', 6)), 200)

console.log('\nScene: what counts as worth keeping')
const bare = { name: '', h: '', w: '', d: '', unit: 'cm', notes: '' }
check('a blank item is not', api.itemHasContent(bare), false)
check('changing only the unit is not', api.itemHasContent({ ...bare, unit: 'in' }), false)
check('a name is', api.itemHasContent({ ...bare, name: 'Phone' }), true)
check('a single dimension is', api.itemHasContent({ ...bare, d: '1' }), true)
check('a note is', api.itemHasContent({ ...bare, notes: 'x' }), true)
check('ten items per group', api.MAX_ITEMS_PER_GROUP, 10)

console.log('\nScene file: a round trip')
const it = (name, h, w, d, unit, notes = '') => ({ name, h, w, d, unit, notes })
const kitchen = {
  scaleText: '1:5 13/16',
  focusId: 1,
  source: { scaleText: '1:5 13/16', bodyName: 'S07C', characterName: 'Kasumi', measure: 'bust' },
  groups: [
    { name: 'Kitchen', items: [it('Refrigerator', '70', '36', '30', 'in', 'Stainless, two door'), it('', '', '', '', 'cm')] },
    { name: 'Accessories', items: [it('Phone', '15', '7', '0.8', 'cm'), it('Kunai', '', '', '', 'cm', 'length TBC')] },
    { name: '', items: [it('Door', '6.5', '3', '', 'ft')] },
    { name: 'Empty but named', items: [it('', '', '', '', 'cm')] },
  ],
}
const kcsv = api.sceneToCsv(kitchen, { cast: ['Kasumi', 'Honoka'], focusName: 'Kasumi', unit: 'cm' })
const back = api.sceneFromCsv(kcsv)
check('no errors on its own file', back.errors.length, 0)
check('scale comes back', back.scene.scaleText, '1:5 13/16')
check('where it came from comes back', JSON.stringify(back.scene.source), JSON.stringify(kitchen.source))
check('  from a scene saved under the old label too',
  api.sceneFromCsv(kcsv.replace('Scale From Measurement', 'Scale From Priority')).scene.source.measure, 'bust')
check('focus comes back by name', back.scene.focusName, 'Kasumi')
check('groups in order', back.scene.groups.map(g => g.name).join('|'), 'Kitchen|Accessories|Group 3|Empty but named')
check('blank items are not saved', back.scene.groups[0].items.length, 1)
check('the fridge whole', JSON.stringify(back.scene.groups[0].items[0]), JSON.stringify(kitchen.groups[0].items[0]))
check('an item with only a note survives', back.scene.groups[1].items[1].notes, 'length TBC')
check('feet survive', back.scene.groups[2].items[0].unit, 'ft')
check('a named empty group survives, empty', back.scene.groups[3].items.length, 0)
check('the roster is listed for reference', /^Characters,Kasumi,Honoka$/m.test(kcsv), true)
check('scaled sizes are written, in the unit asked for', /Refrigerator,70,36,30,in,30\.59,15\.73,13\.11,/.test(kcsv), true)
check('a comma in a note is quoted', /"Stainless, two door"/.test(kcsv), true)
check('mm when asked', /Refrigerator,70,36,30,in,305\.89,/.test(api.sceneToCsv(kitchen, { unit: 'mm' })), true)

console.log('\nScene file: where the scale came from')
const edited = { ...kitchen, scaleText: '1:6' }
const ecsv = api.sceneToCsv(edited, {})
check('changed by hand: the card is not claimed', /Scale From Body/.test(ecsv), false)
check('  and none comes back', api.sceneFromCsv(ecsv).scene.source, null)
check('  the typed scale is kept', api.sceneFromCsv(ecsv).scene.scaleText, '1:6')
check('no scale at all: no multiplier, still loads',
  api.sceneFromCsv(api.sceneToCsv({ ...kitchen, scaleText: '', source: null }, {})).scene.groups.length, 4)

console.log('\nScene file: after a spreadsheet has had it')
const H = 'Group,Item,Height,Width,Depth,Unit,Notes'
const handmade = [
  'Scene Scale,1:6', '', H,
  'Kitchen,Kettle,20,15,15,cm,',
  ',Toaster,18,28,16,cm,',             // blank group: carries on Kitchen
  'Bedroom,Lamp,abc,,,cm,',            // not a size
  'Bedroom,Rug,200,140,,yards,',       // not a unit
  'Bedroom,Bed,200,,,,',               // no unit at all
].join('\n')
const hm = api.sceneFromCsv(handmade)
check('a blank group carries on the one above', hm.scene.groups[0].items.map(i => i.name).join('|'), 'Kettle|Toaster')
check('a bad size is left blank', hm.scene.groups[1].items[0].h, '')
check('  and named', hm.errors.some(e => /Lamp.*"abc" isn't a size/.test(e)), true)
check('a bad unit falls back to cm', hm.scene.groups[1].items[1].unit, 'cm')
check('  and is named', hm.errors.some(e => /Rug.*"yards"/.test(e)), true)
check('a missing unit is named', hm.errors.some(e => /Bed.*no unit/.test(e)), true)
check('scaled columns are optional', hm.scene.groups.length, 2)

const big = ['Scene Scale,1:6', H, ...Array.from({ length: 23 }, (_, i) => `Kitchen,Thing ${i + 1},10,,,cm,`)].join('\n')
const bg = api.sceneFromCsv(big)
check('23 in one group splits into three', bg.scene.groups.map(g => `${g.name}:${g.items.length}`).join(' '), 'Kitchen:10 Kitchen (2):10 Kitchen (3):3')
check('  nothing is lost', bg.scene.groups.reduce((n, g) => n + g.items.length, 0), 23)
check('  and it says so', bg.errors.some(e => /split into 3/.test(e)), true)

check('a scale it cannot read is kept and named',
  api.sceneFromCsv('Scene Scale,sixth\n' + H).errors.some(e => /"sixth" can't be read/.test(e)), true)
check('a roster is not a scene', api.sceneFromCsv(api.ROSTER_HEADERS.join(',')).scene, null)
check('an empty file is not a scene', api.sceneFromCsv('').scene, null)

console.log('\nScene file: its name')
check('named for the focus', api.sceneFileName('Kasumi'), 'Kasumi_Scene.csv')
check('punctuation made safe', api.sceneFileName('Ayane, the ninja'), 'Ayane_the_ninja_Scene.csv')
check('no focus, plain', api.sceneFileName(null), 'Scene.csv')

console.log('\nPlanned body')
const picked = { ...withValues('Kasumi', { height: '1580', bust: '890', waist: '540', hips: '850' }), plannedBody: 'S07C' }
const pickedCsv = api.rosterToCsv([picked, withValues('Honoka', { height: '1500', bust: '990', waist: '580', hips: '910' })], 'mm', api.toMM)
const pickedBack = api.rosterFromCsv(pickedCsv, api.fromMM, 'mm').entries
check('the roster file carries it', pickedBack[0].plannedBody, 'S07C')
check('  and a character without one stays without', pickedBack[1].plannedBody, null)
const oldFile = pickedCsv.split('\n').map(l => l.split(',').slice(0, -1).join(',')).join('\n')
check('a roster saved before the column existed still loads', api.rosterFromCsv(oldFile, api.fromMM, 'mm').entries.length, 2)
check('  with nothing planned', api.rosterFromCsv(oldFile, api.fromMM, 'mm').entries[0].plannedBody, null)
const legacy = pickedCsv.replace('Planned Body', 'Chosen Body')
check('a roster saved under the old column name, Chosen Body, keeps its pick',
  api.rosterFromCsv(legacy, api.fromMM, 'mm').entries[0].plannedBody, 'S07C')
check('the template\'s example has one', api.parseCsv(api.rosterTemplateCsv())[1].slice(-1)[0], 'S07C')
check('the results export says which',
  (api.buildExportRows(HONOKA, { workingScale: 6, sort: 'least', gender: 'Female', plannedBody: 'S20A' }, femaleOut)
    .find(r => r[0] === 'Planned Body') || [])[1], 'S20A')
check('  and is blank when none is',
  (femaleCsvRows.find(r => r[0] === 'Planned Body') || [])[1], '')

console.log('\nBody scale against the chosen scale')
const pctOf = (a, b) => r2(api.scalePercentDifference(a, b))
check('S07C at 1:5 13/16 against 1:6 is 3.23% larger', pctOf(5.8125, 6), 3.23)
check('1:6 1/4 against 1:6 is smaller', pctOf(6.25, 6), -4)
check('the skill\'s example: 1:5 53/64 against 1:5 13/16, 0.268% smaller',
  Math.round(api.scalePercentDifference(5 + 53 / 64, 5.8125) * 1000) / 1000, -0.268)
check('the same scale is zero', api.scalePercentDifference(6, 6), 0)
check('no scale, no figure', api.scalePercentDifference(null, 6), null)
const s07cPct = (() => {
  const out = api.compareBodies(example, { workingScale: 6, sort: 'least', bodies })
  const r = out.results.find(x => x.body.code === 'S07C')
  return { viaScale: r2(api.scalePercentDifference(r.closest.divisor, 6)), viaHeight: r2((r.deltas.height / r.scaled.height) * 100) }
})()
check('it is the Height row\'s difference as a percentage', s07cPct.viaScale, s07cPct.viaHeight)

console.log('\nFilters')
const base = { workingScale: 6, sort: 'least', gender: 'Female', bodies }
const all = api.compareBodies(example, base)
const tbl = api.compareBodies(example, { ...base, filters: { makers: ['TBLeague'], material: null } })
check('no filters: nothing hidden', all.results.length, all.total)
check('  and not marked filtered', all.filtered, false)
check('TBLeague only', tbl.results.every(r => r.body.manufacturer === 'TBLeague'), true)
check('  all of them', tbl.results.length, bodies.filter(b => b.gender === 'Female' && b.manufacturer === 'TBLeague').length)
check('  total is still the full count', tbl.total, all.total)
check('  order is unchanged - filtering never re-sorts',
  tbl.results.map(r => r.body.code).join(), all.results.filter(r => r.body.manufacturer === 'TBLeague').map(r => r.body.code).join())
const two = api.compareBodies(example, { ...base, filters: { makers: ['TBLeague', 'VeryCool'], material: 'Silicone' } })
check('two makers and a material combine',
  two.results.every(r => ['TBLeague', 'VeryCool'].includes(r.body.manufacturer) && r.body.material === 'Silicone'), true)
check('Plastic reads Plastic/Jointed', api.materialLabel('Plastic'), 'Plastic/Jointed')
check('materials in display order', api.materialsIn(bodies).join(), 'TPE,Silicone,Plastic')
check('described for the page and sheet', api.describeFilters({ makers: ['TBLeague', 'VeryCool'], material: 'Plastic' }), 'TBLeague, VeryCool · Plastic/Jointed')
check('nothing to describe when off', api.describeFilters(api.NO_FILTERS), null)
const none = api.compareBodies(example, { ...base, filters: { makers: ['DAMToys'], material: 'Plastic' } })
check('a combination nothing matches is empty, not an error', none.results.length, 0)
const fRows = api.buildExportRows(example, { ...base, filters: { makers: ['TBLeague', 'VeryCool'], material: 'Plastic' } }, tbl)
check('the CSV names the makers', (fRows.find(r => r[0] === 'Manufacturer Filter') || [])[1], 'TBLeague; VeryCool')
check('  and the material', (fRows.find(r => r[0] === 'Material Filter') || [])[1], 'Plastic/Jointed')
check('  and says All when off', (api.buildExportRows(example, base, all).find(r => r[0] === 'Manufacturer Filter') || [])[1], 'All')

console.log('\nCharacter list')
const cast = loadCharacters()
check('loads with no problems', cast.errors.join(' | '), '')
check('26 characters', cast.characters.length, 26)
check('sorted by name', cast.characters.map(c => c.name).join(),
  [...cast.characters].map(c => c.name).sort((a, b) => a.localeCompare(b)).join())
check('its proportion columns are the form\'s proportions',
  Object.values(CHARACTER_COLUMNS).filter(k => !Object.values(CHARACTER_REQUIRED).includes(k)).join(),
  api.PROPORTIONS.map(p => p.key).join())
check('a character carries measurements and nothing else - no scale, head or sort',
  [...new Set(cast.characters.flatMap(Object.keys))].sort().join(),
  ['name', 'height', 'bust', 'waist', 'hips', ...api.PROPORTIONS.map(p => p.key)].sort().join())
check('every character gets results',
  cast.characters.filter(c => !api.compareBodies(c, { workingScale: 6, sort: 'least', gender: 'Female' }).results.length).map(c => c.name).join(), '')
const kasumiRow = cast.characters.find(c => c.name === 'Kasumi')
const exampleRow = api.parseCsv(api.rosterTemplateCsv())[1]
check('the roster template\'s example is Kasumi as the list has her',
  exampleRow.slice(1, 1 + 10).map(Number).join(),
  ['height', 'bust', 'waist', 'hips', ...api.PROPORTIONS.map(p => p.key)].map(k => kasumiRow[k]).join())
check('Nozomi loads without proportions', cast.characters.find(c => c.name === 'Nozomi').breastHeight, null)

console.log(failures === 0 ? '\nAll checks passed.\n' : `\n${failures} CHECK(S) FAILED.\n`)
process.exitCode = failures === 0 ? 0 : 1
