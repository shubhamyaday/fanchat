import { router, Tabs } from 'expo-router';
import { Bell, Camera, Compass, ShieldAlert, Ticket, Video } from 'lucide-react-native';
import { Platform, Pressable, View } from 'react-native';
import { useStore } from '../../lib/store';
import { C, F } from '../../lib/theme';
import { Button, IconButton, Portrait, T } from '../../ui/kit';

export default function TabLayout() {
  const { state, signedIn } = useStore(), me = state?.me, unread = state?.notices.some((n) => !n.read);
  const icon = (I: any) => ({ color }: any) => <I size={23} color={color} />;
  return <Tabs screenOptions={{
    headerStyle: { backgroundColor: C.ink }, headerShadowVisible: false, headerTitleAlign: 'left', headerTitle: () => <T c={C.white} accessibilityLabel="Fanchat" style={{ fontFamily: F.display, fontSize: 25, lineHeight: 32 }}>Fanchat</T>,
    headerRight: () => me ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingRight: 14 }}><View><IconButton label={unread ? 'Alerts, new' : 'Alerts'} icon={Bell} color={C.white} onPress={() => router.push('/alerts')} />{unread && <View pointerEvents="none" style={{ position: 'absolute', top: 10, right: 11, width: 10, height: 10, borderRadius: 5, backgroundColor: C.flash }} />}</View><Pressable accessibilityRole="button" accessibilityLabel="Your account" onPress={() => router.push('/account')}><Portrait who={me} w={38} h={38} /></Pressable></View>
      : signedIn === false ? <View style={{ paddingRight: 14 }}><Button label="Sign in" look="white" small onPress={() => router.push('/join')} /></View> : null,
    tabBarStyle: { backgroundColor: C.ink, borderTopWidth: 0, ...(Platform.OS === 'web' && { height: 64, paddingBottom: 8 }) }, tabBarActiveTintColor: C.flash, tabBarInactiveTintColor: '#d9c6d5', tabBarLabelStyle: { fontFamily: F.mid, fontSize: 12 }, tabBarBadgeStyle: { backgroundColor: C.flash, color: C.ink }, sceneStyle: { backgroundColor: C.body },
  }}>
    <Tabs.Screen name="index" options={{ title: 'Hosts', tabBarIcon: icon(Compass) }} />
    <Tabs.Screen name="lines" options={{ title: 'My lines', tabBarIcon: icon(Ticket), tabBarBadge: state?.tickets.length || undefined, href: me ? undefined : null }} />
    <Tabs.Screen name="photos" options={{ title: 'Photos', tabBarIcon: icon(Camera), href: me ? undefined : null }} />
    <Tabs.Screen name="studio" options={{ title: 'Studio', tabBarIcon: icon(Video), href: state?.studio ? undefined : null }} />
    <Tabs.Screen name="safety" options={{ title: 'Safety', tabBarIcon: icon(ShieldAlert), tabBarBadge: state?.safety?.open.length || undefined, href: state?.safety ? undefined : null }} />
  </Tabs>;
}
