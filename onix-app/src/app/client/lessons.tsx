import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ChipRow } from '../../components/Controls';
import { GlassCard } from '../../components/GlassCard';
import { Screen } from '../../components/Screen';
import * as api from '../../services/api';
import { CATEGORIES, categoryById } from '../../services/categories';
import { type } from '../../theme';
import type { CategoryId, Lesson } from '../../types';

type Filter = 'all' | CategoryId;

export default function Lessons() {
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [filter, setFilter] = useState<Filter>('all');

  useEffect(() => {
    api.listLessons().then(setLessons);
  }, []);

  const visible = lessons.filter((l) => filter === 'all' || l.category === filter);
  const usedCategories = CATEGORIES.filter((c) => lessons.some((l) => l.category === c.id));

  return (
    <Screen tabs title="Видеоуроки" subtitle="Полезное от наших специалистов">
      <ChipRow<Filter>
        value={filter}
        onChange={setFilter}
        items={[{ id: 'all', label: 'Все' }, ...usedCategories.map((c) => ({ id: c.id, label: c.title }))]}
      />
      {visible.map((l) => (
        <Pressable
          key={l.id}
          onPress={() => router.push({ pathname: '/lesson/[id]', params: { id: l.id } })}
          style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.985 : 1 }] })}
        >
          <GlassCard padding={0}>
            <LinearGradient colors={l.cover} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.cover}>
              <View style={styles.play}>
                <Ionicons name="play" size={26} color="#fff" style={{ marginLeft: 3 }} />
              </View>
              <View style={styles.duration}>
                <Text style={styles.durationText}>{l.durationMin} мин</Text>
              </View>
            </LinearGradient>
            <View style={{ padding: 16, gap: 4 }}>
              <Text style={type.caption}>{categoryById(l.category).title.toUpperCase()}</Text>
              <Text style={type.headline}>{l.title}</Text>
              <Text style={type.callout}>{l.author}</Text>
            </View>
          </GlassCard>
        </Pressable>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  cover: { height: 160, alignItems: 'center', justifyContent: 'center' },
  play: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.22)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.45)',
  },
  duration: {
    position: 'absolute',
    right: 12,
    bottom: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  durationText: { color: '#fff', fontSize: 12, fontWeight: '600' },
});
