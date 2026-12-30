import { router } from 'expo-router';
import { C } from '../lib/theme';
import { T, Tick } from './kit';
export function Agree({ on, onChange }: { on: boolean; onChange: () => void }) {
  const link = (to: any, l: string) => <T accessibilityRole="link" onPress={() => router.push(to)} style={{ color: '#b00d44', textDecorationLine: 'underline' }}>{l}</T>;
  return <Tick on={on} onChange={onChange}><T>I'm 18 or over, and I accept the {link('/terms', 'Terms of use')} and {link('/privacy', 'Privacy policy')}.</T></Tick>;
}
