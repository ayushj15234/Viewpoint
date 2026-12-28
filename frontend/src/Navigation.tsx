import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import FontAwesome5 from '@expo/vector-icons/FontAwesome5';
import { colors, Press } from './HikeScreens';

export type Tab = 'My hikes' | 'Friends' | 'Rankings' | 'Profile';

const tabs = [
  { tab: 'Friends', label: 'Feed', icon: 'home' },
  { tab: 'My hikes', label: 'Your lists', icon: 'list' },
  { tab: 'Rankings', label: 'Rankings', icon: 'bar-chart-2' },
  { tab: 'Profile', label: 'Profile', icon: 'user' },
] as const;

// Laptop-sized windows get the left menu. Anything narrower gets the header and bottom tabs.
export const useWide = () => useWindowDimensions().width >= 900;

function Brand() {
  return <View style={s.brand}><FontAwesome5 name="mountain" size={22} color={colors.green} /><Text style={s.wordmark}>viewpoint</Text></View>;
}

export function Header({ onSettings }: { onSettings: () => void }) {
  return <View style={s.header}>
    <Brand />
    <Press accessibilityRole="button" accessibilityLabel="Open settings" onPress={onSettings} style={s.menu}><Feather name="menu" size={25} color={colors.green} /></Press>
  </View>;
}

type NavProps = { tab: Tab; onTab: (tab: Tab) => void; onLog: () => void; requests: number };

// Follow requests wait behind Profile, so its tab says when there are any.
const labelOf = ({ tab, label }: typeof tabs[number], requests: number) => tab === 'Rankings' ? 'Your rankings' : tab === 'Profile' && requests ? `Profile, ${requests} follow ${requests === 1 ? 'request' : 'requests'}` : label;
const Badge = ({ count }: { count: number }) => <View style={s.badge}><Text maxFontSizeMultiplier={1.2} style={s.badgeText}>{count > 9 ? '9+' : count}</Text></View>;

export function BottomNav({ tab, onTab, onLog, requests }: NavProps) {
  const items = tabs.map(item => {
    const selected = tab === item.tab;
    return <Press key={item.tab} accessibilityRole="tab" accessibilityLabel={labelOf(item, requests)} accessibilityState={{ selected }} onPress={() => onTab(item.tab)} style={s.navItem}>
      <View><Feather name={item.icon} size={23} color={selected ? colors.green : colors.muted} />{item.tab === 'Profile' && requests > 0 && <View style={s.corner}><Badge count={requests} /></View>}</View>
      <Text style={[s.navLabel, selected && s.navSelected]}>{item.label}</Text>
    </Press>;
  });
  return <View style={s.bottomNav}>
    {items.slice(0, 2)}
    <Press accessibilityRole="button" accessibilityLabel="Log a hike" onPress={onLog} style={s.navItem}><View style={s.logIcon}><Feather name="plus" size={24} color={colors.white} /></View></Press>
    {items.slice(2)}
  </View>;
}

export function SideNav({ tab, onTab, onLog, requests, onSettings, inSettings }: NavProps & { onSettings: () => void; inSettings: boolean }) {
  return <View style={s.sideNav}>
    <View style={s.sideBrand}><Brand /></View>
    <Press accessibilityRole="button" accessibilityLabel="Log a hike" onPress={onLog} style={s.sideLog}><Feather name="plus" size={20} color={colors.white} /><Text style={s.sideLogText}>Log a hike</Text></Press>
    {tabs.map(item => {
      const selected = !inSettings && tab === item.tab;
      return <Press key={item.tab} accessibilityRole="tab" accessibilityLabel={labelOf(item, requests)} accessibilityState={{ selected }} onPress={() => onTab(item.tab)} style={[s.sideItem, selected && s.sideSelected]}>
        <Feather name={item.icon} size={21} color={selected ? colors.green : colors.muted} />
        <Text style={[s.sideLabel, selected && s.navSelected]}>{item.label}</Text>
        {item.tab === 'Profile' && requests > 0 && <Badge count={requests} />}
      </Press>;
    })}
    <View style={s.spacer} />
    <Press accessibilityRole="button" accessibilityLabel="Open settings" accessibilityState={{ selected: inSettings }} onPress={onSettings} style={[s.sideItem, inSettings && s.sideSelected]}>
      <Feather name="settings" size={21} color={inSettings ? colors.green : colors.muted} />
      <Text style={[s.sideLabel, inSettings && s.navSelected]}>Settings</Text>
    </Press>
  </View>;
}

const s = StyleSheet.create({
  brand: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  wordmark: { fontSize: 23, fontWeight: '600', letterSpacing: -0.5, color: colors.green },
  header: { paddingHorizontal: 24, paddingTop: 12, paddingBottom: 28, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  menu: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  bottomNav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', paddingHorizontal: 4, paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, backgroundColor: colors.white },
  navItem: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 52, minWidth: 48, gap: 5 },
  // Matches the other tabs' icon + gap + label height (23 + 5 + ~14).
  logIcon: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' },
  badge: { minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' }, badgeText: { color: colors.white, fontSize: 12, fontWeight: '700' }, corner: { position: 'absolute', top: -7, left: 14 },
  navLabel: { color: colors.muted, fontSize: 11, textAlign: 'center' },
  navSelected: { color: colors.green, fontWeight: '600' },
  sideNav: { width: 248, paddingHorizontal: 16, paddingVertical: 24, gap: 4, backgroundColor: colors.white, borderRightWidth: StyleSheet.hairlineWidth, borderRightColor: colors.line },
  sideBrand: { paddingHorizontal: 12, marginBottom: 24 },
  sideLog: { minHeight: 48, borderRadius: 12, backgroundColor: colors.green, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginBottom: 16 },
  sideLogText: { color: colors.white, fontSize: 16, fontWeight: '600' },
  sideItem: { minHeight: 48, borderRadius: 12, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 14 },
  sideSelected: { backgroundColor: colors.soft },
  sideLabel: { fontSize: 16, color: colors.muted },
  spacer: { flex: 1 },
});
