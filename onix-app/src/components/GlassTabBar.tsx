import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../theme';
export type TabIcons = Record<string, { icon: keyof typeof Ionicons.glyphMap; iconActive: keyof typeof Ionicons.glyphMap }>;

export function GlassTabBar({ state, descriptors, navigation, icons }: BottomTabBarProps & { icons: TabIcons }) {
 const insets = useSafeAreaInsets();
 return <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 12) }]}>
  {state.routes.filter(route => icons[route.name]).map(route => {
   const focused = state.routes[state.index].key === route.key;
   const label = descriptors[route.key].options.title || route.name;
   return <Pressable key={route.key} accessibilityRole="tab" accessibilityState={{ selected: focused }} accessibilityLabel={label} style={styles.item} onPress={() => {
    const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
    if (!focused && !event.defaultPrevented) { void Haptics.selectionAsync().catch(() => {}); navigation.navigate(route.name, route.params); }
   }} onLongPress={() => navigation.emit({type:'tabLongPress',target:route.key})}>
    <View style={[styles.icon, focused && styles.selected]}><Ionicons name={focused ? icons[route.name].iconActive : icons[route.name].icon} size={22} color={focused ? colors.accent : colors.textTertiary} /></View>
    <Text style={[styles.label, focused && {color:colors.accent}]} numberOfLines={1}>{label}</Text>
   </Pressable>;
  })}
 </View>;
}
const styles=StyleSheet.create({
 bar:{position:'absolute',bottom:0,left:0,right:0,flexDirection:'row',backgroundColor:colors.bgElevated,paddingTop:10,borderTopWidth:1,borderTopColor:colors.glassBorder},
 item:{flex:1,alignItems:'center',gap:4,paddingHorizontal:4}, icon:{width:49,height:30,borderRadius:10,alignItems:'center',justifyContent:'center'},
 selected:{backgroundColor:colors.sageSoft},label:{fontSize:10,fontWeight:'500',color:colors.textTertiary},
});
