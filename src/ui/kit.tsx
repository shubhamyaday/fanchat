import { Image } from 'expo-image';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text as RNText, TextInput, View, type StyleProp, type TextProps, type TextStyle, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Check, X, type LucideIcon } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { C, F, tones } from '../lib/theme';
import { faceUrl } from '../lib/supabase';
import type { Face, Host } from '../lib/types';

const type = { hero: [38, 42, F.display], h1: [30, 34, F.display], h2: [20, 26, F.head], lead: [18, 26, F.body], body: [16, 23, F.body], strong: [16, 23, F.bold], small: [14, 20, F.body] } as const;
export function T({ v = 'body', c = C.ink, style, center, ...p }: TextProps & { v?: keyof typeof type; c?: string; center?: boolean }) {
  const [fontSize, lineHeight, fontFamily] = type[v];
  return <RNText accessibilityRole={v === 'hero' || v === 'h1' || v === 'h2' ? 'header' : undefined} maxFontSizeMultiplier={v === 'hero' || v === 'h1' ? 1.3 : 1.7} {...p} style={[{ fontSize, lineHeight, fontFamily, color: c }, center && { textAlign: 'center' }, style]} />;
}

const looks = { primary: [C.rasp, C.white], flash: [C.flash, C.ink], plain: [C.soft, C.ink], white: [C.white, C.ink], danger: [C.danger, C.dangerInk], ghost: ['transparent', C.ink], ghostWhite: ['transparent', C.white] } as const;
export function Button({ label, onPress, look = 'plain', busy, icon: Icon, wide, small, style }: { label: string; onPress: () => void | Promise<any>; look?: keyof typeof looks; busy?: boolean; icon?: LucideIcon; wide?: boolean; small?: boolean; style?: StyleProp<ViewStyle> }) {
  const [own, setOwn] = useState(false), [bg, fg] = looks[look], on = busy || own;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ busy: on, disabled: on }} disabled={on}
      onPress={async () => { const r = onPress(); if (r instanceof Promise) { setOwn(true); await r.catch(() => {}); setOwn(false); } }}
      style={({ pressed }) => [s.button, small && s.small, { backgroundColor: bg, opacity: pressed ? 0.75 : 1 }, wide && { alignSelf: 'stretch' }, style]}>
      {on ? <ActivityIndicator color={fg} /> : <>{Icon && <Icon size={19} color={fg} />}<T v="strong" c={fg} numberOfLines={1} style={{ fontFamily: F.mid }}>{label}</T></>}
    </Pressable>
  );
}
export function IconButton({ label, icon: Icon, onPress, color = C.ink, bg = 'transparent' }: { label: string; icon: LucideIcon; onPress: () => void; color?: string; bg?: string }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={4} style={({ pressed }) => [s.icon, { backgroundColor: bg, opacity: pressed ? 0.6 : 1 }]}><Icon size={22} color={color} /></Pressable>;
}

export function Field({ label, hint, error, value, onChange, max, lines, ...p }: { label: string; hint?: string; error?: string; value: string; onChange: (v: string) => void; max?: number; lines?: number } & Omit<React.ComponentProps<typeof TextInput>, 'onChange'>) {
  const [focus, setFocus] = useState(false);
  return (
    <View style={{ gap: 4 }}>
      <T style={{ fontFamily: F.mid }}>{label}</T>{!!hint && <T v="small" c={C.mute}>{hint}</T>}
      <TextInput accessibilityLabel={label} value={value} onChangeText={onChange} maxLength={max} multiline={!!lines} maxFontSizeMultiplier={1.5} placeholderTextColor="#8d7588" onFocus={() => setFocus(true)} onBlur={() => setFocus(false)} {...p}
        style={[s.input, !!lines && { height: 24 * lines + 24, paddingTop: 12, textAlignVertical: 'top' }, { borderColor: error || focus ? C.rasp : '#b9a5b5' }]} />
      <View style={{ flexDirection: 'row' }}>{!!error && <T v="small" c={C.rasp} style={{ flex: 1 }} accessibilityLiveRegion="polite">{error}</T>}{!!max && !!lines && <T v="small" c={C.mute} style={{ marginLeft: 'auto' }}>{value.length}/{max}</T>}</View>
    </View>
  );
}
export function Choice<K extends string>({ label, value, onChange, options }: { label: string; value: K; onChange: (v: K) => void; options: [K, string][] }) {
  return <View accessibilityRole="radiogroup" accessibilityLabel={label} style={s.choice}>{options.map(([k, l]) => <Pressable key={k} accessibilityRole="radio" accessibilityState={{ checked: k === value }} accessibilityLabel={l} onPress={() => onChange(k)} style={[s.option, k === value && { backgroundColor: C.white }]}><T style={{ fontFamily: k === value ? F.bold : F.body }}>{l}</T></Pressable>)}</View>;
}
export function Tick({ on, onChange, children, round, role = 'checkbox', light }: { on: boolean; onChange: () => void; children: ReactNode; round?: boolean; role?: 'checkbox' | 'radio'; light?: boolean }) {
  return <Pressable accessibilityRole={role} accessibilityState={{ checked: on }} onPress={onChange} style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start', paddingVertical: 6 }}>
    <View style={[s.tick, round && { borderRadius: 20 }, { borderColor: on ? C.rasp : light ? C.white : '#8d7588', backgroundColor: on ? C.rasp : 'transparent' }]}>{on && <Check size={16} color={C.white} strokeWidth={3.5} />}</View><View style={{ flex: 1 }}>{typeof children === 'string' ? <T>{children}</T> : children}</View></Pressable>;
}

export const initials = (n: string) => n.split(' ').map((w) => [...w][0]).slice(0, 2).join('').toUpperCase();
export function Portrait({ who, w, h, r = 12, style }: { who: Face; w: number | `${number}%`; h?: number; r?: number; style?: StyleProp<ViewStyle> }) {
  const [bg, fg] = tones[who.color % 5];
  return <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={[{ width: w, borderRadius: r, backgroundColor: bg, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }, h ? { height: h } : { aspectRatio: 4 / 5 }, style]}>
    {who.photo ? <Image source={faceUrl(who.photo)} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} /> : <RNText allowFontScaling={false} style={{ fontFamily: F.display, color: fg, fontSize: typeof w === 'number' ? w * 0.38 : 64 }}>{initials(who.name)}</RNText>}</View>;
}
export const LiveTag = () => <View style={s.live}><T v="small" c={C.white} style={{ fontFamily: F.bold }}>Live</T></View>;

/** The line itself: the host at the head, everyone ahead, you in yellow. */
export function LineView({ host, ahead, total }: { host: Host; ahead: number; total: number }) {
  const MAX = 6, hidden = Math.max(0, ahead - MAX), behind = Math.min(2, Math.max(0, total - ahead - 1));
  return <View accessible accessibilityLabel={ahead === 0 ? `You are first in line for ${host.name}` : `${ahead} ahead of you in the line for ${host.name}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 7, marginVertical: 22 }}>
    <Portrait who={host} w={56} h={70} />{Array.from({ length: ahead - hidden }, (_, i) => <View key={i} style={s.dot} />)}{hidden > 0 && <T v="strong" c={C.white}>+{hidden}</T>}
    <View style={s.you}><T v="small" style={{ fontFamily: F.bold }}>You</T></View>{Array.from({ length: behind }, (_, i) => <View key={`b${i}`} style={[s.dot, { backgroundColor: 'transparent', borderWidth: 2, borderColor: '#7d5a76' }]} />)}</View>;
}

export function Page({ children, dark, center }: { children: ReactNode; dark?: boolean; center?: boolean }) {
  return <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: dark ? C.ink : C.body }}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[s.page, center && { flexGrow: 1, justifyContent: 'center' }]}>{children}</ScrollView></KeyboardAvoidingView>;
}
export function Empty({ title, body, action }: { title: string; body: string; action?: ReactNode }) { return <View style={{ alignItems: 'center', gap: 10, paddingVertical: 48, paddingHorizontal: 12 }}><T v="h2" center>{title}</T><T c={C.mute} center>{body}</T>{action && <View style={{ marginTop: 8 }}>{action}</View>}</View>; }
export function Note({ title, body, action }: { title: string; body: string; action?: ReactNode }) { return <View style={s.note}><T v="strong">{title}</T><T v="small">{body}</T>{action && <View style={{ marginTop: 8, alignItems: 'flex-start' }}>{action}</View>}</View>; }

/** A panel that slides up. On top of everything, calls included. */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  return <Modal visible={open} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1, justifyContent: 'flex-end' }}>
      <Pressable accessibilityLabel="Close" style={[StyleSheet.absoluteFill, { backgroundColor: '#2b0f26b3' }]} onPress={onClose} />
      <SafeAreaView edges={['bottom']} style={s.sheet}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><T v="h2" style={{ flex: 1 }}>{title}</T><IconButton label="Close" icon={X} onPress={onClose} /></View>
        <ScrollView keyboardShouldPersistTaps="handled" style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 14, paddingBottom: 18 }}>{children}</ScrollView></SafeAreaView>
    </KeyboardAvoidingView></Modal>;
}
export const row: StyleProp<ViewStyle & TextStyle> = { flexDirection: 'row', flexWrap: 'wrap', gap: 10, alignItems: 'center' };
const s = StyleSheet.create({
  button: { minHeight: 50, paddingHorizontal: 20, borderRadius: 12, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' }, small: { minHeight: 44, paddingHorizontal: 14 },
  icon: { width: 46, height: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  input: { minHeight: 50, borderWidth: 1.5, borderRadius: 12, paddingHorizontal: 14, fontSize: 16, fontFamily: F.body, color: C.ink, backgroundColor: C.white },
  choice: { flexDirection: 'row', backgroundColor: C.soft, borderRadius: 14, padding: 4 }, option: { flex: 1, minHeight: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 11 },
  tick: { width: 24, height: 24, borderRadius: 7, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  live: { position: 'absolute', top: 12, left: 12, backgroundColor: C.rasp, paddingHorizontal: 10, paddingVertical: 3, borderRadius: 8 },
  dot: { flexShrink: 1, width: 26, aspectRatio: 1, borderRadius: 20, backgroundColor: '#7d5a76' }, you: { width: 52, height: 52, borderRadius: 26, backgroundColor: C.flash, alignItems: 'center', justifyContent: 'center' },
  page: { padding: 20, paddingBottom: 48, gap: 16, width: '100%', maxWidth: 640, alignSelf: 'center' }, note: { backgroundColor: '#fff3bf', borderRadius: 16, padding: 16, gap: 2 },
  sheet: { backgroundColor: C.white, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, paddingTop: 14, maxHeight: '92%', width: '100%', maxWidth: 560, alignSelf: 'center' },
});
