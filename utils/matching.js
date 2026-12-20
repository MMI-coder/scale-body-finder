/**
 * utils/matching.js
 *
 * Everything is compared at ONE scale - the working scale, 1:6 by default.
 *
 * An earlier version anchored each body on one measurement, deriving a
 * different scale for every body so that measurement always matched exactly.
 * That turned out to hide the thing the app exists to show: forcing the bust to
 * match absorbs the entire size difference into the scale, so a body 17mm too
 * small scores about the same as one that's 0.3mm out. Comparing every body
 * against the character at a single scale makes cards comparable to each other
 * and puts the real gap on screen.
 *
 * Results are ordered by height. "Closest scale" survives as a per-body readout,
 * shown as Actual Body Scale - the scale at which that body's bust would land
 * exactly. It's what you'd build props and clothing to. It doesn't decide the
 * order.
 */

import { BODIES } from '../data/bodies'
import { DEFAULT_WORKING_SCALE, scaleInRange, scaleName, snapDivisor } from './scaleUtils'

/** Everything that counts toward overall fit. Height included, by request. */
export const SCORED = ['height', 'bust', 'waist', 'hips']

export const SORTS = ['least', 'greatest']

/**
 * Proportions - shape, as against the size that bust/waist/hips measure.
 *
 * Flat-plane measurements, taken the way scale modellers take them. They are
 * never circumferences and nothing derives one from the other.
 *
 * These are shown and compared but never sorted on: bust/waist/hips stay the
 * anchor. Their job is to answer "is this the right shape" once the
 * circumferences have said "this is roughly the right size" - the question that
 * separates the S07C from the VCD-03, which share a bust to within 0.1mm.
 *
 * Coverage is partial by nature. A body measured off a front-view product image
 * has no depth, and nothing should invent one.
 */
export const PROPORTIONS = [
  { key: 'breastHeight', label: 'Breast Height' },
  { key: 'breastWidth', label: 'Breast Width' },
  { key: 'breastDepth', label: 'Breast Depth' },
  { key: 'waistWidth', label: 'Waist Width' },
  { key: 'hipWidth', label: 'Hip Width' },
  { key: 'shoulder', label: 'Shoulder Width' },
]

/**
 * The two catalogues. A search only ever looks in one of them.
 *
 * This used to be Seamless/Jointed. Male bodies span both constructions, so the
 * split moved to Gender and Seamless/Jointed became a note on the card. Female
 * results now mix the two, which they did not before.
 */
/**
 * The male catalogue is parked - see parked/README.md.
 *
 * Switched off rather than deleted: the bodies and their images live in
 * parked/, and every male code path below is still here and still tested. Set
 * this true and move the files back to have it again.
 */
export const MALE_CATALOGUE = false

export const GENDERS = MALE_CATALOGUE ? ['Female', 'Male'] : ['Female']
export const DEFAULT_GENDER = 'Female'

/** Construction. Reported, never filtered on. */
export const BODY_TYPES = ['Seamless', 'Jointed']

/**
 * What each catalogue can be sorted on.
 *
 * Male bodies are published with a neck peg height and little else - chest,
 * waist and hips are rarely stated - so height is the only thing there is
 * enough data to rank on. More can be added when the measurements exist.
 */
/**
 * Head sculpts, and which one the comparison uses.
 *
 * Height is derived from the neck peg plus a head, so which head you intend to
 * fit changes every body's height at once. That makes it a choice about the
 * character, not a property of a body - a short character wants the small
 * sculpt, a tall one the large - so it lives next to the scale rather than
 * being inherited per body from whatever happened to be used when measuring.
 */
/**
 * What the asterisk on every body height means - on the card, the printed
 * sheet and the export alike.
 *
 * The user's wording, and deliberately generic. A body's height is its neck
 * peg plus a head, and the head is whatever gets fitted: the 13.5 / 14 /
 * 14.5mm the app adds is an assumption about a 3D-printed sculpt, and the
 * heights measured with a head on vary by 14-20mm across the catalogue
 * depending on how each neck sits. Manufacturer heights are their own figure
 * with their own head. Either way it is an estimate.
 */
export const HEIGHT_ESTIMATE_NOTE = 'This is an estimated height, dependent on head sculpt used.'

export const HEAD_SIZES = [37.5, 38, 38.5]
export const DEFAULT_HEAD_SIZE = 38

/**
 * Results are always ordered by height: how close a body, with the chosen head
 * sculpt, comes to the character at the chosen scale.
 *
 * There used to be a Bust / Waist / Hips priority here, and height was left out
 * of it in October 2026 because it was the softest figure in the catalogue. By
 * December the user had measured enough pegs by hand to trust it, and was
 * getting more from reading the comparisons on a card than from re-sorting the
 * list, so height took over the order and the priority went.
 *
 * Actual Body Scale is a separate question and needs a measurement of its own.
 * For female bodies that is bust, which is what it has been all along and what
 * the user's dioramas are already built to: Kasumi on an S07C is 1:5 13/16.
 * Male bodies are published with little but a height, so theirs comes from
 * that. (Male is parked; see parked/README.md.)
 */
export const SCALE_BASIS = { Female: 'bust', Male: 'height' }

/** What counts toward overall fit, per catalogue. */
export const SCORED_BY_GENDER = {
  Female: ['height', 'bust', 'waist', 'hips'],
  Male: ['height', 'bust', 'waist', 'hips'],
}

/**
 * Which chest piece a modular body would wear to best match a target bust.
 *
 * Modular bodies ship a frame plus a set of chest pieces, so their bust isn't a
 * property of the body - it's a choice. This picks the closest, and the card
 * lets you cycle to the others afterwards. Selection always uses this one, so
 * cycling never reorders results.
 *
 * A body with a fixed bust just returns it, with no piece named.
 */
export function pickBustPiece(body, target) {
  if (!body.bustOptions || !body.bustOptions.length) {
    return { bust: body.bust, piece: null, options: null }
  }
  const best = body.bustOptions.reduce((a, b) =>
    Math.abs(b.bust - target) < Math.abs(a.bust - target) ? b : a)
  return { bust: best.bust, piece: best.piece, options: body.bustOptions }
}

/** A character's measurements at a given scale divisor. */
export function scaleCharacter(character, divisor) {
  const out = {}
  for (const k of ['height', 'bust', 'waist', 'hips', ...PROPORTIONS.map(p => p.key)]) {
    out[k] = character[k] == null ? null : character[k] / divisor
  }
  return out
}

/** The character at true 1:6, for the reference panel. */
export function atSixth(character) {
  return scaleCharacter(character, 6)
}

/** The height range a body can actually be posed to, for its default head. */
export function heightRange(body, headSize = null) {
  // Male heights are a span in their own right: the head allowance, plus hip
  // travel on a seamless body. Never keyed by head size - male sculpts have no
  // standard sizes to key on.
  if (body.maleHeight) return { min: body.maleHeight.min, max: body.maleHeight.max }
  if (body.heightsByHead) {
    // The chosen sculpt, falling back to whichever the body was measured with.
    const r = body.heightsByHead[headSize] ?? body.heightsByHead[body.headSize]
    if (r) return { min: r.min, max: r.max }
  }
  // Measured travel, but with a head that has no known size - so a real range
  // with no per-head breakdown behind it.
  if (body.heightSpan) return { min: body.heightSpan.min, max: body.heightSpan.max }
  if (body.manufacturerHeight != null) {
    return { min: body.manufacturerHeight, max: body.manufacturerHeight }
  }
  return null
}

/**
 * The height this body would sit at when trying to match a target.
 *
 * The hip joint gives real travel, so a body whose range contains the target
 * can simply be posed to it - that's a match, not a near miss. Outside the
 * range, the body is pinned to whichever end is closest and the shortfall is
 * what's left over.
 */
export function heightAgainst(body, targetHeight, headSize = null) {
  const r = heightRange(body, headSize)
  if (!r || targetHeight == null) return null
  if (targetHeight < r.min) return r.min
  if (targetHeight > r.max) return r.max
  return targetHeight
}

/**
 * The shortest height genuinely known for a body.
 *
 * What a female body is ordered on and shown against: a 280-286 body counts as
 * 280. The full range is still on the card, so the number beside the character
 * is always the number that put the card where it is.
 */
export function heightAnchor(body, headSize = null) {
  const r = heightRange(body, headSize)
  return r ? r.min : null
}

/**
 * Compare every body against a character at one scale.
 *
 * @param character     measurements in mm: { height, bust, waist, hips }
 * @param opts.workingScale  scale divisor, e.g. 6 for 1:6
 * @param opts.headSize      the head sculpt heights are worked out with
 * @param opts.sort          'least' | 'greatest' difference in height
 * @param opts.count         how many to return, or null for all
 */
// ---------------------------------------------------------------------------
// Filters
// ---------------------------------------------------------------------------

/**
 * How a material reads on screen. Every plastic body in the catalogue is
 * jointed, and Plastic/Jointed is the user's name for them.
 */
const MATERIAL_LABEL = { Plastic: 'Plastic/Jointed' }
export const materialLabel = (m) => MATERIAL_LABEL[m] ?? m

/** The order the material choices appear in; anything new goes after, A-Z. */
const MATERIAL_ORDER = ['TPE', 'Silicone', 'Plastic']

/** The materials present in a catalogue, in display order. */
export function materialsIn(bodies) {
  const all = [...new Set(bodies.map(b => b.material).filter(Boolean))]
  const known = MATERIAL_ORDER.filter(m => all.includes(m))
  return [...known, ...all.filter(m => !known.includes(m)).sort()]
}

/** No restriction. Manufacturers: any number, none = all. Material: one, null = all. */
export const NO_FILTERS = { makers: [], material: null }

export const filtersActive = (f) => !!(f && (f.makers?.length || f.material))

export function bodyPassesFilters(body, f) {
  if (!filtersActive(f)) return true
  if (f.makers?.length && !f.makers.includes(body.manufacturer)) return false
  if (f.material && body.material !== f.material) return false
  return true
}

/** "TBLeague, VeryCool · Silicone", or null when nothing is filtered. */
export function describeFilters(f) {
  if (!filtersActive(f)) return null
  return [f.makers?.length ? f.makers.join(', ') : null, f.material ? materialLabel(f.material) : null]
    .filter(Boolean).join(' · ')
}

export function compareBodies(character, opts = {}) {
  const {
    workingScale = DEFAULT_WORKING_SCALE,
    sort = 'least',
    count = null,
    gender = DEFAULT_GENDER,
    headSize = DEFAULT_HEAD_SIZE,
    bodies = BODIES,
    filters = null,
  } = opts

  const basis = SCALE_BASIS[gender] ?? 'bust'

  // Male heights keep the parked catalogue's own model: posed as near the
  // target as their window allows. Everyone else counts at their shortest.
  const heightOf = (body, target) => gender === 'Male'
    ? heightAgainst(body, target, headSize)
    : heightAnchor(body, headSize)

  const scaled = scaleCharacter(character, workingScale)
  const usable = (SCORED_BY_GENDER[gender] ?? SCORED).filter(k => scaled[k] != null)
  if (!usable.length) return { results: [], scaled, considered: 0, excluded: [] }

  const results = []
  const excluded = []

  // Female and male are separate catalogues, never mixed in one list.
  const pool = gender ? bodies.filter(b => b.gender === gender) : bodies

  for (const body of pool) {
    const chosen = pickBustPiece(body, scaled.bust)
    // Female bodies are only worth showing with a full set of measurements.
    // Male bodies are published with a peg height and often nothing else, so
    // requiring the same set would empty the catalogue. There, the height
    // check below is the only bar.
    if (gender !== 'Male' &&
        (chosen.bust == null || ['waist', 'hips'].some(k => body[k] == null))) {
      excluded.push({ body, reason: 'incomplete measurements' })
      continue
    }

    const deltas = {}
    let totalOff = 0
    for (const k of usable) {
      const bodyVal = k === 'height' ? heightOf(body, scaled.height)
                    : k === 'bust'   ? chosen.bust
                    : body[k]
      if (bodyVal == null) { deltas[k] = null; continue }
      deltas[k] = bodyVal - scaled[k]     // positive = body is larger
      totalOff += Math.abs(deltas[k])
    }

    // A body with no height can't be placed in a height ordering. Sorting it to
    // one end would be a lie in both directions - last under "least", first
    // under "greatest" - so it is left out and the reason recorded. The build
    // gives every body a height, so this should never have anything to catch.
    if (deltas.height == null) {
      excluded.push({ body, reason: 'no height measurement' })
      continue
    }

    // Closest scale: where this body's basis measurement would land exactly.
    // Reference only - it doesn't affect the comparison or the order.
    const bodyBasis = basis === 'height' ? heightAnchor(body, headSize) : chosen.bust
    const charBasis = character[basis]
    let closest = null
    if (bodyBasis != null && charBasis) {
      const divisor = charBasis / bodyBasis
      closest = {
        divisor,
        snapped: snapDivisor(divisor),
        name: scaleName(divisor),
        multiplier: 1 / divisor,
        inRange: scaleInRange(divisor),
      }
    }

    results.push({
      body,
      scaleBasis: basis,                        // what Actual Body Scale came from
      workingScale,
      scaled,                                   // character at the working scale
      deltas,                                   // body minus that, per measurement
      totalOff,                                 // sum of |delta| across all scored
      heightUsed: heightOf(body, scaled.height),
      heightRange: heightRange(body, headSize),
      headSize,
      proportions: PROPORTIONS.map(({ key, label }) => ({
        key,
        label,
        body: body[key] ?? null,
        character: scaled[key] ?? null,
        diff: body[key] != null && scaled[key] != null ? body[key] - scaled[key] : null,
      })),
      bust: chosen.bust,            // the chosen piece's measurement
      bustPiece: chosen.piece,      // null on a fixed-bust body
      bustOptions: chosen.options,  // null on a fixed-bust body
      closest,
    })
  }

  // To the hundredth of a millimetre, so two bodies that read the same height
  // tie rather than being split by floating-point dust.
  const key = m => Math.round(Math.abs(m.deltas.height) * 100)

  /**
   * How far the target sits from the middle of a body's height window.
   *
   * Male bodies carry a 9mm window when seamless - head allowance plus hip
   * travel - so most of them match any given character exactly, and a list
   * sorted on height alone would be a pile of zeroes in data order. Everything
   * inside the window still matches; this only decides which match leads.
   *
   * Female bodies settle ties on shape instead - see fitOff.
   */
  const centreOff = m => {
    const r = m.heightRange
    if (!r || m.scaled.height == null) return 0
    return Math.abs(m.scaled.height - (r.min + r.max) / 2)
  }
  // Plenty of bodies share a height - three VCDs are all 274 - so those are
  // ordered by how close their bust, waist and hips come, added together. It
  // only ever decides between equal heights, and the closest leads whichever
  // way the list is sorted.
  const fitOff = m => ['bust', 'waist', 'hips']
    .reduce((sum, k) => sum + Math.abs(m.deltas[k] ?? 0), 0)
  const tie = gender === 'Male'
    ? (a, b) => centreOff(a) - centreOff(b)
    : (a, b) => fitOff(a) - fitOff(b)

  results.sort((a, b) => {
    const primary = sort === 'greatest' ? key(b) - key(a) : key(a) - key(b)
    return primary !== 0 ? primary : tie(a, b)
  })

  // Filters hide bodies after ranking, so filtering never reorders what is
  // left - the top filtered result is the best of those, not a re-sort.
  // total is the unfiltered count, for "12 of 43".
  const shown = filtersActive(filters) ? results.filter(r => bodyPassesFilters(r.body, filters)) : results

  return {
    results: count ? shown.slice(0, count) : shown,
    scaled,
    considered: results.length,
    total: results.length,
    filtered: filtersActive(filters),
    excluded,
  }
}

/** Rows for the CSV export - mirrors what's on screen. */
export function buildExportRows(character, opts, outcome) {
  const { workingScale, sort, gender = DEFAULT_GENDER, headSize = DEFAULT_HEAD_SIZE, plannedBody = null, filters = null } = opts
  // The two files have different shapes because the two catalogues hold
  // different facts. Female carries Bust Piece, because a female export can now
  // contain modular WorldBox bodies alongside seamless ones. Male carries Build
  // and drops Bust Piece, there being no modular male bodies.
  const male = gender === 'Male'
  const mm = v => (v == null ? '' : parseFloat(v.toFixed(2)))
  const cap = w => (w ? w.charAt(0).toUpperCase() + w.slice(1) : w)
  const s = outcome.scaled

  const rows = [
    ['Scale Body Finder - results'],
    ['Character', character.name || '(unnamed)'],
    // Every label below is a term the app also uses on screen, capitalised the
    // same way. A spreadsheet opened a week later should read like the page it
    // came from.
    ['Gender', gender],
    ['Scale Reference Selector', scaleName(workingScale)],
    ['Sort by', `${cap(sort)} difference in Height`],
    // Every body height below depends on this. The numbers stay plain so the
    // file still sorts and sums; the note says what they are.
    ['Head Sculpt', `${headSize}mm`],
    ['Planned Body', plannedBody || ''],
    // A filtered file says so, so it is never mistaken for the full list.
    ['Manufacturer Filter', filters?.makers?.length ? filters.makers.join('; ') : 'All'],
    ['Material Filter', filters?.material ? materialLabel(filters.material) : 'All'],
    ['Height Note', HEIGHT_ESTIMATE_NOTE],
    [],
    ['Character Measurements (1:1)', 'Height', mm(character.height), 'Bust', mm(character.bust), 'Waist', mm(character.waist), 'Hips', mm(character.hips)],
    [`Character Measurements (${scaleName(workingScale)})`, 'Height', mm(s.height), 'Bust', mm(s.bust), 'Waist', mm(s.waist), 'Hips', mm(s.hips)],
    [],
    [
      'Manufacturer', 'Product Name', 'Material', 'Body Type',
      ...(male ? ['Build'] : []),
      'Actual Body Scale', 'Scale Multiplier',
      'Height - Body Measurement (mm)', 'Height - Difference (mm)',
      'Height Range Low (mm)', 'Height Range High (mm)',
      ...(male ? [] : ['Bust Piece']),
      `${male ? 'Chest' : 'Bust'} - Body Measurement (mm)`, `${male ? 'Chest' : 'Bust'} - Difference (mm)`,
      'Waist - Body Measurement (mm)', 'Waist - Difference (mm)',
      'Hips - Body Measurement (mm)', 'Hips - Difference (mm)',
      'Underbust (mm)',
      ...PROPORTIONS.map(p => `${p.label} - Body Measurement (mm)`),
      ...PROPORTIONS.map(p => `${p.label} - Difference (mm)`),
      'Arm Length (mm)', 'Leg Inseam (mm)',
      'Feet Type', 'Notes',
    ],
  ]

  for (const r of outcome.results) {
    const b = r.body
    rows.push([
      b.manufacturer || '', b.name || b.code, b.material || '', b.bodyType || '',
      ...(male ? [b.build || ''] : []),
      r.closest ? r.closest.name : '',
      r.closest ? parseFloat(r.closest.multiplier.toFixed(5)) : '',
      mm(r.heightUsed), mm(r.deltas.height),
      mm(r.heightRange?.min), mm(r.heightRange?.max),
      ...(male ? [] : [r.bustPiece || '']),
      mm(r.bust ?? b.bust), mm(r.deltas.bust),
      mm(b.waist), mm(r.deltas.waist),
      mm(b.hips), mm(r.deltas.hips),
      mm(b.underbust),
      ...PROPORTIONS.map(p => mm(b[p.key])),
      ...PROPORTIONS.map(p => {
        const r2 = r.proportions?.find(x => x.key === p.key)
        return mm(r2 ? r2.diff : null)
      }),
      mm(b.arm), mm(b.inseam),
      b.feet || '', b.notes || '',
    ])
  }
  return rows
}

export function rowsToCsv(rows) {
  return rows
    .map(r => r.map(cell => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(','))
    .join('\n')
}
