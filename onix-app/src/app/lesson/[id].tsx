import { useLocalSearchParams } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { GlassCard } from '../../components/GlassCard';
import { Screen } from '../../components/Screen';
import * as api from '../../services/api';
import { categoryById } from '../../services/categories';
import { radius, type } from '../../theme';
import type { Lesson } from '../../types';
export default function LessonScreen() {
  const { id } = useLocalSearchParams<{
    id: string;
  }>();
  const [lesson, setLesson] = useState<Lesson | null>(null);
  useEffect(() => {
    api.getLesson(id).then(setLesson);
  }, [id]);
  const player = useVideoPlayer(lesson?.videoUrl ?? null, (p) => {
    p.loop = false;
  });
  return (
    <Screen back>
      <GlassCard padding={0} radius={radius.lg}>
        <VideoView
          player={player}
          style={styles.video}
          nativeControls
          contentFit="contain"
          fullscreenOptions={{ enable: true }}
        />
      </GlassCard>
      {lesson ? (
        <GlassCard>
          <Text style={type.caption}>
            {categoryById(lesson.category).title.toUpperCase()} · {lesson.durationMin} МИН
          </Text>
          <Text style={[type.title, { marginTop: 6 }]}>{lesson.title}</Text>
          <Text style={[type.callout, { marginTop: 2 }]}>{lesson.author}</Text>
          <Text style={[type.body, { marginTop: 12, lineHeight: 22 }]}>{lesson.description}</Text>
        </GlassCard>
      ) : null}
    </Screen>
  );
}
const styles = StyleSheet.create({
  video: { width: '100%', aspectRatio: 16 / 9, backgroundColor: '#000' },
});
