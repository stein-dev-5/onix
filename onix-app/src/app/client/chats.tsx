import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { GlassButton } from '../../components/GlassButton';
import { GlassCard } from '../../components/GlassCard';
import { Screen } from '../../components/Screen';
import { colors, type } from '../../theme';

export default function ClientChats() {
 return <Screen tabs title="Чаты" subtitle="Отдельное пространство для консультаций в переписке.">
  <GlassCard tinted radius={24} padding={24}>
   <View style={styles.icon}><Ionicons name="chatbubbles-outline" size={30} color={colors.accent} /></View>
   <Text style={[type.eyebrow, {marginTop:22}]}>ГОТОВИМ К ЗАПУСКУ</Text>
   <Text style={[type.editorial, {fontSize:30,lineHeight:36,marginTop:12}]}>Когда проще написать.</Text>
   <Text style={[type.callout, {lineHeight:23,marginTop:16}]}>Здесь появятся специалисты, которые консультируют сообщениями — без звонка и камеры.</Text>
   <View style={styles.notice}><Ionicons name="information-circle-outline" size={20} color={colors.textSecondary} /><Text style={styles.noticeText}>Консультации будут платными. Условия и стоимость покажем до начала переписки. Сейчас чат ещё недоступен, деньги не списываются.</Text></View>
  </GlassCard>
  <GlassButton title="Выбрать специалиста для звонка" icon="people-outline" variant="glass" onPress={() => router.navigate('/client')} />
 </Screen>;
}
const styles = StyleSheet.create({
 icon:{width:64,height:64,borderRadius:20,alignItems:'center',justifyContent:'center',backgroundColor:colors.bgElevated},
 notice:{flexDirection:'row',gap:10,marginTop:24,paddingTop:20,borderTopWidth:1,borderTopColor:colors.glassBorder},
 noticeText:{flex:1,fontSize:13,lineHeight:21,color:colors.textSecondary},
});
