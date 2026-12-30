import { Image } from 'expo-image';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text as RNText, TextInput, View, type StyleProp, type TextProps, type TextStyle, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Check, X, type LucideIcon } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { C, F, paper } from '../lib/theme';
import { faceUrl } from '../lib/supabase';
import type { Face, Host } from '../lib/types';

const type = { hero: [60, 56, F.display], h1: [42, 41, F.display], h2: [28, 30, F.display], lead: [20, 28, F.body], body: [17, 24, F.body], strong: [17, 24, F.bold], small: [15, 21, F.body] } as const;
export function T({ v = 'body', c = C.ink, style, center, ...p }: TextProps & { v?: keyof typeof type; c?: string; center?: boolean }) {
  const [fontSize, lineHeight, fontFamily] = type[v];
  return <RNText accessibilityRole={v === 'hero' || v === 'h1' || v === 'h2' ? 'header' : undefined} maxFontSizeMultiplier={v === 'hero' || v === 'h1' ? 1.3 : 1.7} {...p} style={[{ fontSize, lineHeight, fontFamily, color: c }, center && { textAlign: 'center' }, style]} />;
}

// [background, text, edge]
const looks = { primary: [C.ink, C.white, C.ink], plain: [C.white, C.ink, C.ink], invert: [C.white, C.ink, C.white], outline: ['transparent', C.white, C.white], danger: [C.white, C.red, C.red], text: ['transparent', C.ink, 'transparent'] } as const;
export function Button({ label, onPress, look = 'plain', busy, icon: Icon, wide, small, style }: { label: string; onPress: () => void | Promise<any>; look?: keyof typeof looks; busy?: boolean; icon?: LucideIcon; wide?: boolean; small?: boolean; style?: StyleProp<ViewStyle> }) {
  const [own, setOwn] = useState(false), [bg, fg, edge] = looks[look], on = busy || own;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ busy: on, disabled: on }} disabled={on}
      onPress={async () => { const r = onPress(); if (r instanceof Promise) { setOwn(true); await r.catch(() => {}); setOwn(false); } }}
      style={({ pressed }) => [s.button, small && s.small, { backgroundColor: bg, borderColor: edge, opacity: pressed ? 0.6 : 1 }, look === 'text' && !wide && { paddingHorizontal: 0 }, wide && { alignSelf: 'stretch' }, style]}>
      {on ? <ActivityIndicator color={fg} /> : <>{Icon && <Icon size={19} color={fg} />}<T c={fg} numberOfLines={1} style={[{ fontFamily: F.bold }, look === 'text' && { textDecorationLine: 'underline' }]}>{label}</T></>}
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
      <T style={{ fontFamily: F.bold }}>{label}</T>{!!hint && <T v="small" c={C.mute}>{hint}</T>}
      <TextInput accessibilityLabel={label} value={value} onChangeText={onChange} maxLength={max} multiline={!!lines} maxFontSizeMultiplier={1.5} placeholderTextColor="#767676" onFocus={() => setFocus(true)} onBlur={() => setFocus(false)} {...p}
        style={[s.input, !!lines && { height: 24 * lines + 24, paddingTop: 12, textAlignVertical: 'top' }, { borderColor: error ? C.red : focus ? C.ink : '#8c8c8c' }]} />
      <View style={{ flexDirection: 'row' }}>{!!error && <T v="small" c={C.red} style={{ flex: 1 }} accessibilityLiveRegion="polite">{error}</T>}{!!max && !!lines && <T v="small" c={C.mute} style={{ marginLeft: 'auto' }}>{value.length}/{max}</T>}</View>
    </View>
  );
}
export function Tick({ on, onChange, children, round, role = 'checkbox' }: { on: boolean; onChange: () => void; children: ReactNode; round?: boolean; role?: 'checkbox' | 'radio' }) {
  return <Pressable accessibilityRole={role} accessibilityState={{ checked: on }} onPress={onChange} style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start', paddingVertical: 6 }}>
    <View style={[s.tick, round && { borderRadius: 20 }, { borderColor: C.ink, backgroundColor: on ? C.ink : 'transparent' }]}>{on && <Check size={16} color={C.white} strokeWidth={3.5} />}</View><View style={{ flex: 1 }}>{typeof children === 'string' ? <T>{children}</T> : children}</View></Pressable>;
}

export const initials = (n: string) => n.split(' ').map((w) => [...w][0]).slice(0, 2).join('').toUpperCase();
/** Someone's picture. Without one, their initials on their own ticket paper. */
export function Portrait({ who, w, h, style }: { who: Face; w: number | `${number}%`; h?: number; style?: StyleProp<ViewStyle> }) {
  return <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={[{ width: w, backgroundColor: paper(who), overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }, h ? { height: h } : { aspectRatio: 4 / 5 }, style]}>
    {who.photo ? <Image source={faceUrl(who.photo)} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} /> : <RNText allowFontScaling={false} style={{ fontFamily: F.display, color: C.ink, fontSize: typeof w === 'number' ? w * 0.52 : 150 }}>{initials(who.name)}</RNText>}</View>;
}
export const LiveTag = () => <View style={s.live}><T v="small" c={C.white} style={{ fontFamily: F.bold }}>Live now</T></View>;

const suffix = (n: number) => (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
/** A paper ticket: your place on the big part, your question on the stub. */
export function Ticket({ host, place, next, status, children, behind = C.white }: { host: Host; place: number; next: boolean; status: string; children: ReactNode; behind?: string }) {
  const [width, setWidth] = useState(0), big = Math.min(210, width * 0.56) * (place > 99 ? 0.72 : 1);
  return <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ backgroundColor: paper(host) }}>
    <View style={{ padding: 18, paddingBottom: 14 }}>
      <T style={{ fontFamily: F.bold }}>{host.name}</T>
      <View accessible accessibilityRole="header" accessibilityLabel={next ? `You're next in line for ${host.name}` : `You're ${place}${suffix(place)} in line for ${host.name}`} style={{ flexDirection: 'row', alignItems: 'flex-end', minHeight: big * 0.9 }}>
        <RNText allowFontScaling={false} style={{ fontFamily: F.display, fontSize: next ? big * 0.86 : big, lineHeight: big * 0.94, letterSpacing: -2, color: C.ink }}>{next ? 'Next' : place}</RNText>{!next && <T v="h2" style={{ marginBottom: big * 0.13, marginLeft: 6 }}>{suffix(place)} in line</T>}
      </View>
      <T>{status}</T>
    </View>
    <View style={{ height: 22, justifyContent: 'center' }}><View style={[s.notch, { left: -11, backgroundColor: behind }]} /><View style={[s.notch, { right: -11, backgroundColor: behind }]} /><View style={{ flexDirection: 'row', justifyContent: 'space-between', marginHorizontal: 18 }}>{Array.from({ length: Math.max(0, Math.floor((width - 36) / 11)) }, (_, i) => <View key={i} style={{ width: 5, height: 1.5, backgroundColor: C.ink }} />)}</View></View>
    <View style={{ padding: 18, paddingTop: 8, gap: 10 }}>{children}</View>
  </View>;
}
/** One thing per line, split by a thin rule. */
export const Rows = ({ children }: { children: ReactNode }) => <View style={{ borderTopWidth: 1, borderColor: C.rule }}>{children}</View>;
export const line: ViewStyle = { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, borderBottomWidth: 1, borderColor: C.rule };

export function Page({ children, center }: { children: ReactNode; center?: boolean }) {
  return <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: C.white }}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[s.page, center && { flexGrow: 1, justifyContent: 'center' }]}>{children}</ScrollView></KeyboardAvoidingView>;
}
export function Empty({ title, body, action }: { title: string; body: string; action?: ReactNode }) { return <View style={{ alignItems: 'flex-start', gap: 8, paddingVertical: 12 }}><T v="h2">{title}</T><T c={C.mute}>{body}</T>{action && <View style={{ marginTop: 8 }}>{action}</View>}</View>; }

/** A panel that slides up. On top of everything, calls included. */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  return <Modal visible={open} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1, justifyContent: 'flex-end' }}>
      <Pressable accessibilityLabel="Close" style={[StyleSheet.absoluteFill, { backgroundColor: '#000000a6' }]} onPress={onClose} />
      <SafeAreaView edges={['bottom']} style={s.sheet}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><T v="h2" style={{ flex: 1 }}>{title}</T><IconButton label="Close" icon={X} onPress={onClose} /></View>
        <ScrollView keyboardShouldPersistTaps="handled" style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 14, paddingBottom: 18 }}>{children}</ScrollView></SafeAreaView>
    </KeyboardAvoidingView></Modal>;
}
export const row: StyleProp<ViewStyle & TextStyle> = { flexDirection: 'row', flexWrap: 'wrap', gap: 10, alignItems: 'center' };
const s = StyleSheet.create({
  button: { minHeight: 52, paddingHorizontal: 20, borderRadius: 3, borderWidth: 1.5, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' }, small: { minHeight: 44, paddingHorizontal: 14 },
  icon: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  input: { minHeight: 52, borderWidth: 1.5, borderRadius: 3, paddingHorizontal: 14, fontSize: 17, fontFamily: F.body, color: C.ink, backgroundColor: C.white },
  tick: { width: 24, height: 24, borderRadius: 2, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  live: { position: 'absolute', left: 0, bottom: 0, backgroundColor: C.red, paddingHorizontal: 10, paddingVertical: 4 },
  notch: { position: 'absolute', width: 22, height: 22, borderRadius: 11 },
  page: { padding: 18, paddingBottom: 48, gap: 16, width: '100%', maxWidth: 600, alignSelf: 'center' },
  sheet: { backgroundColor: C.white, paddingHorizontal: 18, paddingTop: 14, maxHeight: '92%', width: '100%', maxWidth: 560, alignSelf: 'center' },
});
