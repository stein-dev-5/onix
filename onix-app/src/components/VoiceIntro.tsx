import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioPlayer,
  useAudioPlayerStatus,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import { useEffect, useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { useNavigation } from 'expo-router';
import { GlassButton } from './GlassButton';
import { GlassCard } from './GlassCard';
import { type } from '../theme';
import { http } from '../services/http';
import { uploadFile } from '../services/upload';
import type { OperatorUser } from '../types';

export function VoicePlayer({ uri }: { uri: string }) {
  const player = useAudioPlayer(uri);
  const status = useAudioPlayerStatus(player);
  const navigation = useNavigation();
  useEffect(() => navigation.addListener('blur', () => player.pause()), [navigation, player]);
  return (
    <View style={{ gap: 6 }}>
      <GlassButton
        variant="glass"
        size="md"
        icon={status.playing ? 'pause' : 'play'}
        title={status.playing ? 'Пауза · ' + Math.floor(status.currentTime) + ' с' : 'Послушать голос'}
        onPress={() => {
          if (status.playing) player.pause();
          else {
            if (status.didJustFinish || (status.duration > 0 && status.currentTime >= status.duration))
              void player.seekTo(0);
            player.play();
          }
        }}
      />
      {status.error ? <Text style={type.caption}>Не удалось воспроизвести запись</Text> : null}
    </View>
  );
}

export function VoiceEditor({ user, onChange }: { user: OperatorUser; onChange: (u: OperatorUser) => void }) {
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY, (result) => {
    if (result.isFinished && !result.hasError && result.url) {
      setDraft(result.url);
      void setAudioModeAsync({ allowsRecording: false }).catch(() => {});
    }
  });
  const state = useAudioRecorderState(recorder, 250);
  const navigation = useNavigation();
  useEffect(() => {
    const resetMode = () => void setAudioModeAsync({ allowsRecording: false }).catch(() => {});
    const unsubscribe = navigation.addListener('blur', () => {
      if (recorder.isRecording) void recorder.stop().catch(() => {});
      resetMode();
    });
    return () => {
      unsubscribe();
      resetMode();
    };
  }, [navigation, recorder]);
  async function act(action: () => Promise<void>) {
    setBusy(true);
    try {
      await action();
    } catch (e) {
      Alert.alert(
        'Голосовая визитка',
        e instanceof Error && /[а-яё]/i.test(e.message)
          ? e.message
          : 'Не удалось записать или отправить голос. Проверьте доступ к микрофону.',
      );
    } finally {
      setBusy(false);
    }
  }
  async function toggle() {
    if (recorder.isRecording) {
      await recorder.stop();
      await setAudioModeAsync({ allowsRecording: false });
      setDraft(recorder.uri || '');
      return;
    }
    if (!(await requestRecordingPermissionsAsync()).granted) throw new Error('Разрешите доступ к микрофону');
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    await recorder.prepareToRecordAsync();
    recorder.record({ forDuration: 60 });
  }
  const uri = draft;
  async function publish() {
    if (!uri) return;
    onChange(await uploadFile<OperatorUser>('/me/voice', uri, 'voice.m4a', 'audio/mp4'));
    setDraft('');
  }
  return (
    <GlassCard padding={18}>
      <View style={{ gap: 12 }}>
        <Text style={type.headline}>Голосовая визитка</Text>
        <Text style={type.callout}>Представьтесь за минуту. После публикации запись услышат клиенты.</Text>
        {!state.isRecording && (uri || user.voiceUri) ? (
          <VoicePlayer key={uri || user.voiceUri} uri={(uri || user.voiceUri)!} />
        ) : null}
        {uri && !state.isRecording ? (
          <>
            <GlassButton disabled={busy} title="Опубликовать запись" onPress={() => void act(publish)} />
            <GlassButton disabled={busy} title="Отменить" variant="glass" onPress={() => setDraft('')} />
          </>
        ) : (
          <GlassButton
            disabled={busy}
            variant="glass"
            title={
              state.isRecording
                ? 'Остановить · ' + Math.floor(state.durationMillis / 1000) + ' с'
                : 'Записать голос'
            }
            onPress={() => void act(toggle)}
          />
        )}
        {user.voiceUri && !uri && !state.isRecording ? (
          <GlassButton
            disabled={busy}
            size="md"
            variant="glass"
            title="Удалить визитку"
            onPress={() =>
              Alert.alert('Удалить визитку?', undefined, [
                { text: 'Отмена' },
                {
                  text: 'Удалить',
                  onPress: () =>
                    void act(async () => onChange(await http<OperatorUser>('DELETE', '/me/voice'))),
                },
              ])
            }
          />
        ) : null}
      </View>
    </GlassCard>
  );
}
