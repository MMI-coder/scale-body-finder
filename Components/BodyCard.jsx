import { useEffect, useState } from 'react'
import { Image, Modal, Pressable, StyleSheet, View, useColorScheme, useWindowDimensions } from 'react-native'
import { Colors } from '../Constants/Colors'
import { bodyImage } from '../data/bodies'
import { define } from '../data/glossary'
import { HEIGHT_ESTIMATE_NOTE } from '../utils/matching'
import { fmtDelta, fmtMM, realWorldEquivalent, scaleName, scalePercentDifference } from '../utils/scaleUtils'
import InfoBubble from './InfoBubble'
import ThemedCard from './ThemedCard'
import ThemedText from './ThemedText'

const LABELS = { height: 'Height', bust: 'Bust', waist: 'Waist', hips: 'Hips' }
const MALE_LABELS = { ...LABELS, bust: 'Chest' }
const ROWS = ['height', 'bust', 'waist', 'hips']

/**
 * A bubble's text: the glossary definition if one is written, otherwise the
 * wording below. Keeping the fallbacks means clearing a definition out of
 * TERMINOLOGY.md empties the glossary entry without emptying the card.
 */
const info = (term, fallback) => define(term) ?? fallback

export const SCALE_INFO =
    'For reference purposes only. This scale number is provided so the user can accurately ' +
    'create any clothing, accessories, props, and/or environments for their character that may ' +
    'benefit from being made to the same perceived scale as the character itself.'

export const BUST_PIECE_INFO =
    'This body is modular - the chest is a separate part, and the manufacturer sells several. ' +
    'The card opens on the piece closest to your character, and you can switch between the ' +
    'others to see what each one would measure. Switching only changes the Bust row: the results ' +
    'stay in the order they were found, and Actual Body Scale stays on the closest piece.'

export const HEIGHT_INFO =
    'For reference purposes only. Height is measured by hand using a shoeless body and a ' +
    'standardized head sculpt. This measurement is an estimate and will fluctuate depending on ' +
    'the actual sculpt used, shoes/accessories, and the natural adjustments that can be made to ' +
    'the body.'

/**
 * "3.23% larger than your chosen 1:6" - this body's Actual Body Scale against
 * the Scale Reference Selector. A rounded zero is the same scale, not 0.00%.
 */
const versusChosen = (bodyDivisor, chosen) => {
    const pct = scalePercentDifference(bodyDivisor, chosen)
    if (pct == null) return ''
    const shown = Math.abs(pct).toFixed(2)
    if (shown === '0.00') return `Same as your chosen ${scaleName(chosen)}`
    return `${shown}% ${pct > 0 ? 'larger' : 'smaller'} than your chosen ${scaleName(chosen)}`
}

/**
 * One number in a body-versus-character row.
 *
 * Whichever of the pair is larger sits in a pill, so you can see at a glance
 * which way each measurement goes without reading the sign on the difference.
 * Compared as displayed: two numbers that show the same - Bust 160 and 160 -
 * are a tie, and a tie gets no pill on either side.
 */
const Num = ({ mm, other, unit, suffix = '', muted, theme }) => {
    const shown = fmtMM(mm, unit)
    const larger = mm != null && other != null && shown !== fmtMM(other, unit) && mm > other
    if (!larger) {
        return (
            <ThemedText style={[styles.td, muted && { color: theme.muted }]}>
                {shown}{mm != null ? suffix : ''}
            </ThemedText>
        )
    }
    return (
        <View style={styles.pillCell}>
            <View style={[styles.pill, { backgroundColor: Colors.primary }]}>
                <ThemedText style={styles.pillText}>{shown}{suffix}</ThemedText>
            </View>
        </View>
    )
}

/**
 * One body. Compact by default - image, name, manufacturer - and expands on tap
 * to the full comparison. The image has its own control to pop out full size,
 * so tapping it doesn't fight with the expand.
 */
const BodyCard = ({ result, unit, expanded, onToggle, onUseForScene, inScene, planned, onPlan, plannedLabel }) => {
    const colorScheme = useColorScheme()
    const theme = Colors[colorScheme] ?? Colors.light
    const { width, height: winH } = useWindowDimensions()
    const [lightbox, setLightbox] = useState(false)

    const { body, scaled, deltas, heightRange, heightUsed, closest, scaleBasis, bustOptions } = result

    // Shape, as against the size the table above measures. Shown whenever the
    // body has any of them - a body's own figure is worth seeing even with
    // nothing to compare it to.
    const proportions = (result.proportions || []).filter((p) => p.body != null)
    const labels = body.gender === 'Male' ? MALE_LABELS : LABELS

    // Modular bodies open on the piece nearest the character and can be cycled
    // from there. The pick is display only - it never reorders the results and
    // never moves Actual Body Scale, both of which are fixed on the piece the
    // engine chose. Re-pick when the engine's choice changes underneath, which
    // happens when the scale or the character does.
    const [piece, setPiece] = useState(result.bustPiece)
    useEffect(() => setPiece(result.bustPiece), [result.bustPiece])

    const shown = bustOptions?.find((o) => o.piece === piece)
    const shownBust = shown ? shown.bust : result.bust ?? body.bust
    const bustDelta = shownBust == null || scaled.bust == null ? null : shownBust - scaled.bust
    const swapped = bustOptions && piece !== result.bustPiece
    const src = bodyImage(body.image)
    const ratio = body.imageW && body.imageH ? body.imageW / body.imageH : 0.75

    // Shoulder Width lives in the Proportions block now, with a comparison
    // beside it. Repeating it here as a bare number says less, twice.
    const extras = [
        ['Underbust', body.underbust],
        ['Arm Length', body.arm],
        ['Leg Inseam', body.inseam],
    ].filter(([, v]) => v != null)

    // Every body height carries an asterisk - see HEIGHT_ESTIMATE_NOTE.
    const rangeText = heightRange
        ? heightRange.min === heightRange.max
            ? `${fmtMM(heightRange.min, unit)}${unit}*`
            : `${fmtMM(heightRange.min, unit)}–${fmtMM(heightRange.max, unit)}${unit}*`
        : '—'

    // A body whose range contains the target can simply be posed to it.
    // Asked of the whole range, not the shortest height the row above shows.
    const heightMet = heightRange && scaled.height != null &&
        scaled.height >= heightRange.min && scaled.height <= heightRange.max

    return (
        <ThemedCard style={[styles.card, planned && { borderColor: Colors.primary, borderWidth: 2 }]}>
            <Pressable onPress={onToggle} accessibilityRole="button">
                {/* Collapsed cards sit in a grid, so they get a fixed tile height -
                    otherwise a portrait shot next to a wide model-line shot makes
                    the rows ragged. Expanding drops back to the image's own aspect
                    ratio, and the pop-out shows it full size either way. */}
                {src ? (
                    <View
                        style={[
                            styles.imageTile,
                            { backgroundColor: theme.imageTile },
                            expanded ? { aspectRatio: ratio } : styles.imageTileCompact,
                        ]}
                    >
                        <Image source={src} style={styles.image} resizeMode="contain" />
                        <Pressable
                            onPress={() => setLightbox(true)}
                            accessibilityRole="button"
                            accessibilityLabel="View image full size"
                            style={[styles.expandBtn, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}
                            hitSlop={8}
                        >
                            <ThemedText style={styles.expandIcon}>⤢</ThemedText>
                        </Pressable>
                    </View>
                ) : null}

                <View style={styles.headRow}>
                    <View style={styles.headText}>
                        <ThemedText style={styles.name}>{body.name}</ThemedText>
                        <ThemedText style={[styles.sub, { color: theme.muted }]}>
                            {[body.manufacturer, body.material, body.bodyType].filter(Boolean).join(' · ')}
                        </ThemedText>
                        {body.build ? (
                            <ThemedText style={[styles.build, { color: Colors.primary }]}>
                                {body.build}
                            </ThemedText>
                        ) : null}
                        {/* Shown collapsed too, so the pick stands out in the grid. */}
                        {planned ? (
                            <View style={[styles.plannedBadge, { backgroundColor: Colors.primary }]}>
                                <ThemedText style={styles.plannedBadgeText}>✓ {plannedLabel}</ThemedText>
                            </View>
                        ) : null}
                    </View>
                    <ThemedText style={[styles.chevron, { color: theme.muted }]}>
                        {expanded ? '▲' : '▼'}
                    </ThemedText>
                </View>
            </Pressable>

            {expanded ? (
                <>
                    {/* The buying decision. Separate from Use for scene on purpose:
                        planning to buy a body does not make it the scene's scale.
                        Press again to cancel. */}
                    {onPlan ? (
                        <Pressable
                            onPress={onPlan}
                            accessibilityRole="button"
                            accessibilityState={{ selected: !!planned }}
                            style={[
                                styles.planBtn,
                                { borderColor: Colors.primary },
                                planned && { backgroundColor: Colors.primary },
                            ]}
                        >
                            <ThemedText style={[styles.planBtnText, { color: planned ? '#ffffff' : Colors.primary }]}>
                                {planned ? `✓ ${plannedLabel} - press to cancel` : 'Plan to buy'}
                            </ThemedText>
                        </Pressable>
                    ) : null}

                    <View style={[styles.scaleBox, { borderColor: theme.cardBorder }]}>
                        <InfoBubble
                            label="Actual Body Scale"
                            text={info('Actual Body Scale', SCALE_INFO)}
                            labelStyle={[styles.scaleLabel, { color: theme.muted }]}
                        />
                        <ThemedText style={[styles.scaleValue, { color: Colors.primary }]}>
                            {closest ? closest.name : '—'}
                        </ThemedText>
                        {closest ? (
                            <ThemedText style={[styles.scaleLabel, { color: theme.muted }]}>
                                Scale Multiplier ×{closest.multiplier.toFixed(5)} · from {labels[scaleBasis]}
                            </ThemedText>
                        ) : null}
                        {/* The same readout as under the Scale Reference Selector, at this
                            body's own scale - the one named above, which is what gets
                            built to. */}
                        {closest ? (
                            <ThemedText style={[styles.scaleLabel, { color: theme.muted, marginTop: 2 }]}>
                                Real World Equivalent: 1{unit} = {realWorldEquivalent(closest.snapped).toFixed(2)}{unit} in 1:1 scale
                            </ThemedText>
                        ) : null}
                        {/* This body's scale against the one you chose: both as named, so
                            the percentage agrees with the two scale names on screen. */}
                        {closest ? (
                            <ThemedText style={[styles.scaleCompare, { color: theme.text }]}>
                                {versusChosen(closest.snapped, result.workingScale)}
                            </ThemedText>
                        ) : null}
                        {/* Copies the scale as named above - the 1/64 name, which is
                            what gets built to - into the scene, once. */}
                        {closest && onUseForScene ? (
                            <Pressable
                                onPress={onUseForScene}
                                accessibilityRole="button"
                                accessibilityState={{ selected: !!inScene }}
                                style={[
                                    styles.sceneBtn,
                                    { borderColor: Colors.primary },
                                    inScene && { backgroundColor: Colors.primary },
                                ]}
                            >
                                <ThemedText style={[styles.sceneBtnText, { color: inScene ? '#ffffff' : Colors.primary }]}>
                                    {inScene ? '✓ Scene scale' : 'Use for scene'}
                                </ThemedText>
                            </Pressable>
                        ) : null}
                    </View>

                    <View style={styles.table}>
                        <View style={[styles.tr, { borderColor: theme.cardBorder }]}>
                            <ThemedText style={[styles.th, styles.colName, { color: theme.muted }]}> </ThemedText>
                            <ThemedText style={[styles.th, { color: theme.muted }]}>Body{'\n'}Measurements</ThemedText>
                            <ThemedText style={[styles.th, { color: theme.muted }]}>Character{'\n'}Measurements</ThemedText>
                            <ThemedText style={[styles.th, { color: theme.muted }]}>Difference</ThemedText>
                        </View>
                        {ROWS.map((k) => {
                            const bodyVal = k === 'height' ? heightUsed
                                          : k === 'bust'   ? shownBust
                                          : body[k]
                            const delta = k === 'bust' ? bustDelta : deltas[k]
                            if (bodyVal == null && scaled[k] == null) return null
                            return (
                                <View key={k} style={[styles.tr, { borderColor: theme.cardBorder }]}>
                                    <ThemedText style={[styles.td, styles.colName, k === 'height' && styles.sortedOn]}>
                                        {labels[k]}
                                    </ThemedText>
                                    <Num mm={bodyVal} other={scaled[k]} unit={unit} theme={theme}
                                        suffix={k === 'height' ? '*' : ''} />
                                    <Num mm={scaled[k]} other={bodyVal} unit={unit} theme={theme} muted />
                                    <ThemedText style={[styles.td, styles.diff]}>
                                        {fmtDelta(delta, unit)}
                                    </ThemedText>
                                </View>
                            )
                        })}
                        {heightUsed != null ? (
                            <ThemedText style={[styles.footnote, { color: theme.muted }]}>
                                * {HEIGHT_ESTIMATE_NOTE}
                            </ThemedText>
                        ) : null}
                    </View>

                    {proportions.length ? (
                        <View style={[styles.table, styles.proportions, { borderColor: theme.cardBorder }]}>
                            <ThemedText style={[styles.extraLabel, styles.proportionsHead, { color: theme.muted }]}>
                                Proportions
                            </ThemedText>
                            {proportions.map((p) => (
                                <View key={p.key} style={[styles.tr, { borderColor: theme.cardBorder }]}>
                                    <ThemedText style={[styles.td, styles.colName]}>{p.label}</ThemedText>
                                    <Num mm={p.body} other={p.character} unit={unit} theme={theme} />
                                    <Num mm={p.character} other={p.body} unit={unit} theme={theme} muted />
                                    <ThemedText style={[styles.td, styles.diff]}>
                                        {p.diff == null ? '—' : fmtDelta(p.diff, unit)}
                                    </ThemedText>
                                </View>
                            ))}
                        </View>
                    ) : null}

                    {bustOptions ? (
                        <View style={[styles.pieces, { borderColor: theme.cardBorder }]}>
                            <InfoBubble
                                label="Bust Piece"
                                text={info('Bust Piece', BUST_PIECE_INFO)}
                                labelStyle={[styles.extraLabel, { color: theme.muted }]}
                            />
                            <View style={styles.pieceRow}>
                                {bustOptions.map((o) => {
                                    const on = o.piece === piece
                                    return (
                                        <Pressable
                                            key={o.piece}
                                            onPress={() => setPiece(o.piece)}
                                            accessibilityRole="button"
                                            accessibilityState={{ selected: on }}
                                            style={[
                                                styles.pieceChip,
                                                { borderColor: on ? Colors.primary : theme.cardBorder },
                                                on && { backgroundColor: Colors.primary },
                                            ]}
                                        >
                                            <ThemedText
                                                style={[styles.pieceText, on && styles.pieceTextOn]}
                                            >
                                                {o.piece}
                                            </ThemedText>
                                            <ThemedText
                                                style={[
                                                    styles.pieceMM,
                                                    { color: theme.muted },
                                                    on && styles.pieceTextOn,
                                                ]}
                                            >
                                                {fmtMM(o.bust, unit)}{unit}
                                            </ThemedText>
                                        </Pressable>
                                    )
                                })}
                            </View>
                            <ThemedText style={[styles.pieceNote, { color: theme.muted }]}>
                                {swapped
                                    ? `Showing ${piece}. This body was placed in the results on its ${result.bustPiece}, which is the closest to your character.`
                                    : `${result.bustPiece} is the closest piece to your character.`}
                            </ThemedText>
                        </View>
                    ) : null}

                    {heightMet ? (
                        <ThemedText style={[styles.metNote, { color: Colors.primary }]}>
                            This body can potentially match your character's scaled height.
                        </ThemedText>
                    ) : null}

                    <View style={[styles.heights, { borderColor: theme.cardBorder }]}>
                        <InfoBubble
                            label="Height Range"
                            text={info('Height Range', HEIGHT_INFO)}
                            labelStyle={[styles.extraLabel, { color: theme.muted }]}
                        />
                        <ThemedText style={styles.heightPrimary}>{rangeText}</ThemedText>
                        <ThemedText style={[styles.heightHead, { color: theme.muted }]}>
                            {body.heightsByHead
                                ? `${body.pegSource === 'manufacturer' ? "manufacturer's " : ''}neck peg plus the ${result.headSize}mm sculpt`
                                : "the manufacturer's own figure, with their head"}
                        </ThemedText>
                    </View>

                    {extras.length ? (
                        <View style={[styles.extras, { borderColor: theme.cardBorder }]}>
                            {extras.map(([label, v]) => (
                                <View key={label} style={styles.extraItem}>
                                    <ThemedText style={[styles.extraLabel, { color: theme.muted }]}>{label}</ThemedText>
                                    <ThemedText style={styles.extraValue}>{fmtMM(v, unit)}{unit}</ThemedText>
                                </View>
                            ))}
                            {body.feet ? (
                                <View style={styles.extraItem}>
                                    <ThemedText style={[styles.extraLabel, { color: theme.muted }]}>Feet Type</ThemedText>
                                    <ThemedText style={styles.extraValue}>{body.feet}</ThemedText>
                                </View>
                            ) : null}
                        </View>
                    ) : null}

                    {body.notes ? (
                        <ThemedText style={[styles.notes, { color: theme.muted }]}>{body.notes}</ThemedText>
                    ) : null}
                </>
            ) : null}

            <Modal visible={lightbox} transparent animationType="fade" onRequestClose={() => setLightbox(false)}>
                <Pressable style={styles.backdrop} onPress={() => setLightbox(false)}>
                    {src ? (
                        <Image
                            source={src}
                            style={{ width: width * 0.94, height: winH * 0.88 }}
                            resizeMode="contain"
                        />
                    ) : null}
                    <ThemedText style={styles.closeHint}>Tap anywhere to close</ThemedText>
                </Pressable>
            </Modal>
        </ThemedCard>
    )
}

export default BodyCard

const styles = StyleSheet.create({
    build: { fontSize: 13, fontWeight: '700', marginTop: 2 },
    proportions: { marginTop: 14, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10 },
    proportionsHead: { marginBottom: 4 },
    pieces: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 12, marginTop: 12 },
    pieceRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 },
    pieceChip: { borderWidth: 1, borderRadius: 8, paddingVertical: 6, paddingHorizontal: 10, alignItems: 'center' },
    pieceText: { fontSize: 13, fontWeight: '700' },
    pieceMM: { fontSize: 11, marginTop: 1, fontVariant: ['tabular-nums'] },
    pieceTextOn: { color: '#ffffff' },
    pieceNote: { fontSize: 12, lineHeight: 17, marginTop: 8 },

    card: { padding: 16, gap: 14 },
    plannedBadge: { alignSelf: 'flex-start', borderRadius: 999, paddingVertical: 4, paddingHorizontal: 12, marginTop: 8 },
    plannedBadgeText: { color: '#ffffff', fontSize: 13, fontWeight: '700' },
    planBtn: { borderWidth: 2, borderRadius: 8, paddingVertical: 10, alignItems: 'center' },
    planBtnText: { fontSize: 15, fontWeight: '700' },
    // The larger of body and character, per row - see Num.
    pillCell: { flex: 1, alignItems: 'flex-end', justifyContent: 'center' },
    pill: { borderRadius: 999, paddingVertical: 3, paddingHorizontal: 10 },
    pillText: { color: '#ffffff', fontSize: 16, fontWeight: '800', fontVariant: ['tabular-nums'] },
    imageTile: { width: '100%', borderRadius: 8, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
    imageTileCompact: { height: 300 },
    image: { width: '100%', height: '100%' },
    expandBtn: {
        position: 'absolute', right: 8, bottom: 8,
        width: 34, height: 34, borderRadius: 17, borderWidth: 1,
        alignItems: 'center', justifyContent: 'center',
    },
    expandIcon: { fontSize: 16, fontWeight: '700' },

    headRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12 },
    headText: { flex: 1 },
    name: { fontSize: 21, fontWeight: '700' },
    sub: { fontSize: 14, marginTop: 2 },
    chevron: { fontSize: 12 },

    scaleBox: { borderWidth: 1, borderRadius: 8, paddingVertical: 12, paddingHorizontal: 12, alignItems: 'center' },
    scaleLabel: { fontSize: 12 },
    scaleValue: { fontSize: 24, fontWeight: '800', marginVertical: 4 },
    scaleCompare: { fontSize: 13, fontWeight: '700', marginTop: 4 },
    sceneBtn: { marginTop: 10, borderWidth: 1, borderRadius: 8, paddingVertical: 8, paddingHorizontal: 16 },
    sceneBtnText: { fontSize: 14, fontWeight: '700' },

    table: { marginTop: 2 },
    tr: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, paddingVertical: 8 },
    th: { flex: 1, fontSize: 11, textAlign: 'right', fontWeight: '600' },
    td: { flex: 1, fontSize: 16, textAlign: 'right', fontVariant: ['tabular-nums'] },
    colName: { flex: 1.1, textAlign: 'left' },
    sortedOn: { fontWeight: '800' },
    diff: { fontWeight: '700' },

    metNote: { fontSize: 12, fontWeight: '600', lineHeight: 17 },

    heights: { borderTopWidth: 1, paddingTop: 12, gap: 4 },
    heightPrimary: { fontSize: 18, fontWeight: '700', fontVariant: ['tabular-nums'] },
    headList: { marginTop: 4, gap: 2 },
    heightRow: { flexDirection: 'row', alignItems: 'baseline', gap: 10 },
    heightHead: { fontSize: 12 },
    footnote: { fontSize: 12, marginTop: 8, lineHeight: 16 },
    heightAlt: { fontSize: 13, fontVariant: ['tabular-nums'] },

    extras: { flexDirection: 'row', flexWrap: 'wrap', gap: 16, borderTopWidth: 1, paddingTop: 12 },
    extraItem: { minWidth: 84 },
    extraLabel: { fontSize: 11 },
    extraValue: { fontSize: 15, fontWeight: '600' },

    notes: { fontSize: 12, fontStyle: 'italic', lineHeight: 17 },

    backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', alignItems: 'center', justifyContent: 'center', gap: 14 },
    closeHint: { color: '#ffffff', fontSize: 13, opacity: 0.7 },
})
