import { useState } from 'react'
import { Modal, Pressable, ScrollView, StyleSheet, View, useColorScheme } from 'react-native'
import { Colors } from '../Constants/Colors'
import ThemedText from './ThemedText'

/**
 * Pick any number from a list. Nothing picked means no restriction - the
 * placeholder says so ("All manufacturers"), and Clear gets you back there.
 *
 * Same button-opens-a-sheet shape as Dropdown, so it looks and behaves the
 * same on web and phone. Ticking stays open, so several can be picked in one
 * go; tap outside or Done to close.
 */
const MultiSelect = ({ options, values, onChange, placeholder = 'All', width = 240 }) => {
    const colorScheme = useColorScheme()
    const theme = Colors[colorScheme] ?? Colors.light
    const [open, setOpen] = useState(false)

    const picked = options.filter((o) => values.includes(o.value))
    const summary = !picked.length
        ? placeholder
        : picked.length <= 2
            ? picked.map((o) => o.short ?? o.label).join(', ')
            : `${picked.length} selected`

    const toggle = (v) => onChange(values.includes(v) ? values.filter((x) => x !== v) : [...values, v])

    return (
        <>
            <Pressable
                onPress={() => setOpen(true)}
                accessibilityRole="button"
                accessibilityLabel={`${summary}. Opens a list to choose from.`}
                style={({ pressed }) => [
                    styles.field,
                    { backgroundColor: theme.uiBackground, borderColor: picked.length ? Colors.primary : theme.cardBorder, width },
                    pressed && { opacity: 0.7 },
                ]}
            >
                <ThemedText style={styles.fieldText} numberOfLines={1}>{summary}</ThemedText>
                <ThemedText style={[styles.caret, { color: theme.muted }]}>▾</ThemedText>
            </Pressable>

            <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
                <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
                    <View
                        style={[styles.sheet, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}
                        onStartShouldSetResponder={() => true}
                    >
                        <View style={[styles.head, { borderColor: theme.cardBorder }]}>
                            <Pressable onPress={() => onChange([])} accessibilityRole="button" hitSlop={8}>
                                <ThemedText style={[styles.headBtn, { color: picked.length ? Colors.primary : theme.muted }]}>
                                    Clear
                                </ThemedText>
                            </Pressable>
                            <Pressable onPress={() => setOpen(false)} accessibilityRole="button" hitSlop={8}>
                                <ThemedText style={[styles.headBtn, { color: Colors.primary }]}>Done</ThemedText>
                            </Pressable>
                        </View>
                        <ScrollView showsVerticalScrollIndicator>
                            {options.map((o) => {
                                const on = values.includes(o.value)
                                return (
                                    <Pressable
                                        key={String(o.value)}
                                        accessibilityRole="checkbox"
                                        accessibilityState={{ checked: on }}
                                        onPress={() => toggle(o.value)}
                                        style={({ pressed }) => [
                                            styles.option,
                                            { borderColor: theme.cardBorder },
                                            pressed && { backgroundColor: theme.uiBackground },
                                        ]}
                                    >
                                        <View style={[
                                            styles.box,
                                            { borderColor: on ? Colors.primary : theme.muted },
                                            on && { backgroundColor: Colors.primary },
                                        ]}>
                                            {on ? <ThemedText style={styles.tick}>✓</ThemedText> : null}
                                        </View>
                                        <ThemedText style={[styles.optionText, on && { fontWeight: '700' }]}>{o.label}</ThemedText>
                                    </Pressable>
                                )
                            })}
                        </ScrollView>
                    </View>
                </Pressable>
            </Modal>
        </>
    )
}

export default MultiSelect

const styles = StyleSheet.create({
    field: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
        borderWidth: 1, borderRadius: 8, paddingHorizontal: 14, paddingVertical: 11,
    },
    fieldText: { fontSize: 15, fontWeight: '600', flexShrink: 1 },
    caret: { fontSize: 12, marginLeft: 8 },

    backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center', padding: 24 },
    sheet: { width: 300, maxHeight: '75%', borderRadius: 10, borderWidth: 1, overflow: 'hidden' },
    head: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 12, paddingHorizontal: 16, borderBottomWidth: 1 },
    headBtn: { fontSize: 15, fontWeight: '700' },
    option: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 16, borderBottomWidth: 1 },
    box: { width: 20, height: 20, borderRadius: 4, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
    tick: { color: '#ffffff', fontSize: 13, fontWeight: '800', lineHeight: 16 },
    optionText: { fontSize: 15 },
})
