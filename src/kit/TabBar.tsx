import { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useWindowDimensions } from '@/kit/appWindow';
import { usePathname, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, IconName } from '@/kit/Icon';
import { usePress } from '@/kit/Motion';
import { Glass } from '@/kit/Glass';
import { AppearanceControl } from '@/kit/AppearanceControl';
import { useTheme } from '@/theme/ThemeProvider';
import { AssistantDock } from '@/features/assistant/AssistantDock';
import { onChloeModeOpenChange, openChloeMode } from '@/features/assistant/openAssistant';

// The main bar keeps discovery and Chloe one tap away.
const ITEMS: { key: string; label: string; href: string; icon: IconName }[] = [
  { key: 'home', label: 'Home', href: '/home', icon: 'home' },
  { key: 'discover', label: 'Discover', href: '/home/discover', icon: 'explore' },
  { key: 'kitchen', label: 'Kitchen', href: '/kitchen', icon: 'basket' },
  { key: 'community', label: 'Community', href: '/challenges/feed', icon: 'users' },
];

// Which tab a screen belongs to. Cooking mode, recipes and Discover keep the tab they were opened from
// in spirit: recipes are part of Explore, cooking help and Discover are part of Home.
const PLAN = ['/home/meal-plan', '/home/prep', '/profile/plan'];
const OCCASIONS = ['/home/occasions', '/home/celebration'];
const AI = ['/home/assistant', '/chef/talk'];
const GROCERIES = ['/cookbook/shopping'];
const MARKET = ['/home/market'];
const DINING = ['/home/dining'];
const STUDIO = ['/studio'];
const SAVED = ['/cookbook', '/profile/saved', '/profile/saved-posts'];
const KITCHEN = ['/kitchen', '/home/pantry', '/profile/pantry', '/explore/pantry-update', '/home/ingredients', '/home/ingredients-discovery', '/home/results', '/camera', '/profile/life'];
const COMMUNITY = ['/challenges', '/explore/kitchen', '/explore/story', '/live', '/shorts'];
const EXPLORE = ['/home/discover', '/explore', '/home/atlas', '/home/dishes', '/home/dish', '/home/search', '/home/cuisines'];
const ELSEWHERE = ['/home/notifications', '/sign-in'];

function under(pathname: string, roots: string[]) {
  return roots.some((root) => pathname === root || pathname.startsWith(root.endsWith('/') ? root : `${root}/`));
}

function section(pathname: string) {
  if (pathname === '/create') return 'create';
  if (under(pathname, ['/menu'])) return 'more';
  if (under(pathname, PLAN)) return 'plan';
  if (under(pathname, OCCASIONS)) return 'more';
  if (under(pathname, COMMUNITY)) return 'community';
  if (under(pathname, KITCHEN)) return 'kitchen';
  if (under(pathname, GROCERIES) || under(pathname, SAVED) || under(pathname, MARKET) || under(pathname, DINING)) return 'more';
  if (under(pathname, STUDIO) || under(pathname, AI) || pathname.startsWith('/profile')) return 'more';
  if (pathname === '/explore' || pathname.startsWith('/explore/') || under(pathname, EXPLORE)) return 'discover';
  if (under(pathname, ELSEWHERE)) return '';
  return 'home';
}

function selected(pathname: string, key: string) {
  const active = section(pathname);
  if (key === 'discover') return active === 'discover';
  if (key === 'community') return active === 'community';
  if (key === 'kitchen') return active === 'kitchen';
  if (key === 'more') return active === 'more' || active === 'plan' || active === 'create';
  return active === key;
}

// The desktop sidebar lists each destination on its own. A phone tab groups several routes together, so the sidebar uses the real path.
function sidebarSelected(pathname: string, key: string) {
  if (key === 'create') return pathname === '/create';
  if (key === 'market') return under(pathname, MARKET);
  if (key === 'dining') return under(pathname, DINING);
  if (under(pathname, MARKET) || under(pathname, DINING)) return false;
  if (key === 'groceries') return under(pathname, GROCERIES);
  if (under(pathname, GROCERIES)) return false;
  if (key === 'saved') return under(pathname, SAVED);
  if (under(pathname, SAVED)) return false;
  if (key === 'kitchen') return under(pathname, KITCHEN);
  if (under(pathname, KITCHEN)) return false;
  if (key === 'occasions') return under(pathname, OCCASIONS);
  if (under(pathname, OCCASIONS)) return false;
  if (under(pathname, AI)) return false;
  if (key === 'plan') return under(pathname, PLAN);
  if (key === 'studio') return under(pathname, STUDIO);
  if (key === 'menu') return under(pathname, ['/menu']);
  if (key === 'profile') return under(pathname, ['/profile']) && section(pathname) !== 'plan';
  if (key === 'community') return under(pathname, COMMUNITY);
  if (key === 'discover') return under(pathname, EXPLORE) && !under(pathname, COMMUNITY);
  return key === 'home' && section(pathname) === 'home';
}

export function TabBar(_props: BottomTabBarProps) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const wide = width >= 1024;
  const pathname = usePathname();
  const router = useRouter();
  // While Chloe Mode is open, the bar hides so there is one voice control on screen.
  const [chloeOpen, setChloeOpen] = useState(false);
  useEffect(() => onChloeModeOpenChange(setChloeOpen), []);
  const talk = () => { if (!openChloeMode({ returnTo: { pathname } })) router.push('/home/assistant?voice=1' as never); };
  const go = (href: string) => {
    if (pathname === href) return;
    if (!wide && href !== '/create' && pathname !== '/create' && ITEMS.some(item => item.href === pathname)) router.replace(href as never);
    else router.push(href as never);
  };

  const assistants = <AssistantDock />;
  if (wide) return <>{!chloeOpen ? <Sidebar pathname={pathname} onOpen={go} onTalk={talk} /> : null}{assistants}</>;

  return (
    <>{!chloeOpen ? (<Glass tone="strong" kind="frosted" radius={0} blur={22}
      {...({ dataSet: { chrome: 'true' } } as object)}
      style={[
        styles.bar,
        {
          borderColor: colors.line,
          paddingBottom: Math.max(insets.bottom, 8),
        },
      ]}
    >
      {ITEMS.map((item, index) => (
        <React.Fragment key={item.key}>
          {index === -1 ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Ask Chloe" onPress={talk} style={[styles.mic, { width: width < 380 ? 48 : 64 }]}>
              <View style={[styles.micInner, { backgroundColor: colors.accentFill }]}><Icon name="mic" size={24} color={colors.onAccent} /></View>
              <Text numberOfLines={1} style={[styles.micLabel, { color: colors.accent }]}>Chloe</Text>
            </Pressable>
          ) : null}
          <TabItem
            item={item}
            on={selected(pathname, item.key)}
            narrow={width < 380}
            onOpen={() => go(item.href)}
          />
        </React.Fragment>
      ))}
      <Pressable accessibilityRole="button" accessibilityLabel="Ask Chloe" onPress={talk} style={styles.tab}><View style={[styles.micInner,{backgroundColor:colors.accentFill}]}><Icon name="sparkle" size={20} color={colors.onAccent}/></View><Text style={[styles.micLabel,{color:colors.accent}]}>Chloe</Text></Pressable>
    </Glass>) : null}{assistants}</>
  );
}

const SIDE_PRIMARY: { key: string; label: string; access: string; href: string; icon: IconName }[] = [
  { key: 'home', label: 'Home', access: 'Home', href: '/home', icon: 'home' },
  { key: 'discover', label: 'Discover', access: 'Discover', href: '/home/discover', icon: 'explore' },
  { key: 'plan', label: 'Plan', access: 'Plan Week', href: '/home/meal-plan', icon: 'cal' },
  { key: 'kitchen', label: 'Kitchen', access: 'My Kitchen', href: '/kitchen', icon: 'basket' },
  { key: 'community', label: 'Community', access: 'Community', href: '/challenges/feed', icon: 'users' },
  { key: 'create', label: 'Create', access: 'Create', href: '/create', icon: 'plus' },
  { key: 'studio', label: 'Studio', access: 'Studio', href: '/studio/create', icon: 'camera' },
];

const SIDE_SECONDARY: { key: string; label: string; access: string; href: string; icon: IconName }[] = [
  { key: 'groceries', label: 'Groceries', access: 'Grocery List', href: '/cookbook/shopping', icon: 'cart' },
  { key: 'market', label: 'Market', access: 'Market', href: '/home/market', icon: 'cart' },
  { key: 'dining', label: 'Dining out', access: 'Dining out', href: '/home/dining', icon: 'utensils' },
  { key: 'saved', label: 'Saved recipes', access: 'Saved recipes', href: '/cookbook?section=saved', icon: 'bookmark' },
  { key: 'occasions', label: 'Occasions', access: 'Occasions', href: '/home/occasions', icon: 'cal' },
  { key: 'menu', label: 'All destinations', access: 'All destinations', href: '/menu', icon: 'more' },
];

function Sidebar({pathname,onOpen,onTalk}:{pathname:string;onOpen:(href:string)=>void;onTalk:()=>void}) {
 const {colors}=useTheme();const router=useRouter();const links=[SIDE_PRIMARY[0],SIDE_PRIMARY[1],SIDE_PRIMARY[3],SIDE_PRIMARY[2],SIDE_PRIMARY[4]];
 return <Glass tone="strong" kind="frosted" radius={0} blur={24} style={{position:'absolute',top:0,left:0,right:0,height:72,zIndex:20,paddingHorizontal:26,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:12,borderBottomWidth:1,borderColor:colors.line}}><Pressable accessibilityRole="button" accessibilityLabel="Cuisine home" onPress={()=>onOpen('/home')} style={{minHeight:44,flexDirection:'row',alignItems:'center',gap:8}}><View style={{width:30,height:30,borderRadius:11,backgroundColor:colors.accentFill,justifyContent:'center',alignItems:'center'}}><Icon name="utensils" size={17} color={colors.onAccent}/></View><Text style={{fontFamily:'Figtree_700Bold',fontSize:24,letterSpacing:-1.1,color:colors.text}}>cuisine.</Text></Pressable><View style={{flexDirection:'row',alignItems:'center',gap:8}}>{links.map(item=>{const on=sidebarSelected(pathname,item.key);return <Pressable key={item.key} accessibilityRole="button" accessibilityLabel={item.access} accessibilityState={{selected:on}} onPress={()=>onOpen(item.href)} style={{minHeight:46,paddingHorizontal:12,flexDirection:'row',alignItems:'center',gap:7,borderBottomWidth:2,borderBottomColor:on?colors.accent:'transparent'}}><Icon name={item.icon} size={19} color={on?colors.accent:colors.textMuted}/><Text style={{fontFamily:on?'Figtree_700Bold':'Figtree_500Medium',fontSize:14,color:on?colors.text:colors.textMuted}}>{item.label}</Text></Pressable>})}</View><View style={{flexDirection:'row',alignItems:'center',gap:6}}><AppearanceControl/><Pressable accessibilityRole="button" accessibilityLabel="All destinations" onPress={()=>onOpen('/menu')} style={{minHeight:44,minWidth:44,alignItems:'center',justifyContent:'center'}}><Icon name="list" size={22} color={colors.text}/></Pressable><Pressable accessibilityRole="button" accessibilityLabel="Profile" onPress={()=>router.push('/profile')} style={{minHeight:44,minWidth:44,alignItems:'center',justifyContent:'center'}}><Icon name="user" size={21} color={colors.text}/></Pressable><Pressable accessibilityRole="button" accessibilityLabel="Ask Chloe" onPress={onTalk} style={{minHeight:44,paddingHorizontal:15,borderRadius:14,flexDirection:'row',gap:7,alignItems:'center',backgroundColor:colors.accentFill}}><Icon name="sparkle" size={18} color={colors.onAccent}/><Text style={{fontFamily:'Figtree_700Bold',fontSize:13,color:colors.onAccent}}>Chloe</Text></Pressable></View></Glass>;
}

function TabItem({
  item,
  on,
  narrow,
  onOpen,
}: {
  item: (typeof ITEMS)[number];
  on: boolean;
  narrow: boolean;
  onOpen: () => void;
}) {
  const { colors } = useTheme();
  const press = usePress();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      aria-current={on ? 'page' : undefined}
      accessibilityLabel={on ? `${item.label}, selected` : item.label}
      onPress={(event) => press.onPress(event, onOpen)}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      style={styles.tab}
    >
      <Animated.View style={[styles.iconWrap, press.style, { backgroundColor: on ? colors.accentSoft : 'transparent' }]}>
        <Icon name={item.icon} color={on ? colors.accent : colors.textMuted} strokeWidth={on ? 2.2 : 1.8} />
      </Animated.View>
      <Text style={[styles.label, { color: on ? colors.accent : colors.textMuted, fontSize: narrow ? 10 : 11 }]} numberOfLines={1}>
        {item.label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    borderTopWidth: 1, marginHorizontal: 0, marginBottom: 0, marginTop: 0,
    flexDirection: 'row',
    paddingTop: 5,
    paddingHorizontal: 6, width:'100%', alignSelf:'stretch',
  },
  tab: {
    flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  mic: { width: 64, alignItems: 'center', justifyContent: 'center', minHeight: 56 },
  micLabel: { fontFamily: 'Figtree_600SemiBold', fontSize: 10 },
  micInner: { width: 30, height: 30, borderRadius: 12, borderWidth:1, borderColor:'rgba(255,255,255,0.55)', alignItems: 'center', justifyContent: 'center' },
  iconWrap: { minWidth: 40, height: 29, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  label: { fontFamily: 'Figtree_600SemiBold', fontSize: 11 },
  brand: { alignItems: 'flex-start', justifyContent: 'center', paddingHorizontal: 10, minHeight: 54, marginBottom: 12 },
  sideWordmark: { fontFamily: 'Fraunces_600SemiBold', fontSize: 37, letterSpacing: -1.4 },
  sideContent: { gap: 0, paddingBottom: 16 },
  sideLink: { minHeight: 44, borderRadius: 6, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center', gap: 9 },
  sideGlyph: { width: 26, height: 26, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  groupLabel: { fontFamily: 'Figtree_700Bold', fontSize: 12, paddingHorizontal: 9, marginVertical: 5 },
  sideTools: { borderTopWidth: 1, marginTop: 10, paddingTop: 10, gap: 3 },
  side: { position: 'absolute', top: 12, bottom: 12, left: 12, width: 224, borderWidth: 1, paddingHorizontal: 12, paddingTop: 18, paddingBottom: 12, zIndex: 20 },
  voiceAction: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, flexShrink:0, borderRadius: 12, marginTop:8, paddingHorizontal: 14, marginBottom: 8 },

});

// Screens outside the tab layout (Studio) still get the same way around the app:
// the bottom bar on a phone, the sidebar on a wide screen.
export function WithNavigation({ children }: { children: React.ReactNode }) {
  const { width } = useWindowDimensions();
  const wide = width >= 1024;
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flex: 1, marginTop: wide ? 72 : 0 }}>{children}</View>
      <TabBar {...({} as BottomTabBarProps)} />
    </View>
  );
}
