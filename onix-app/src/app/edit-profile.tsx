import { Ionicons } from '@expo/vector-icons';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { VoiceEditor } from '../components/VoiceIntro';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { Avatar } from '../components/Avatar';
import { ChipRow, Segmented } from '../components/Controls';
import { GlassButton } from '../components/GlassButton';
import { GlassCard } from '../components/GlassCard';
import { GlassInput } from '../components/GlassInput';
import { Screen, SectionTitle } from '../components/Screen';
import * as api from '../services/api';
import { CATEGORIES } from '../services/categories';
import { useAuth } from '../store/auth';
import { colors, type } from '../theme';
import type { CategoryId, Gender } from '../types';
export default function EditProfile() {
  const { user, setUser } = useAuth();
  const isOp = user?.role === 'operator';
  const [name, setName] = useState(user?.name ?? '');
  const [avatarUri, setAvatarUri] = useState(user?.avatarUri);
  const [uploading, setUploading] = useState(false);
  const [age, setAge] = useState(user?.age ? String(user.age) : '');
  const [gender, setGender] = useState<Gender | undefined>(user?.gender);
  const [about, setAbout] = useState(user?.about ?? '');
  const [category, setCategory] = useState<CategoryId>(isOp ? user.category : 'psychology');
  const [education, setEducation] = useState(isOp ? (user.education ?? '') : '');
  const [experience, setExperience] = useState(
    isOp && user.experienceYears ? String(user.experienceYears) : '',
  );
  const [saving, setSaving] = useState(false);
  if (!user) return null;
  const pickAvatar = async () => {
    if (uploading || saving) return;
    setUploading(true);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 1,
      });
      if (result.canceled) return;
      const asset = result.assets[0];
      const photo = await manipulateAsync(asset.uri, asset.width > 960 ? [{ resize: { width: 960 } }] : [], {
        compress: 0.84,
        format: SaveFormat.JPEG,
      });
      const next = await api.uploadAvatar(photo.uri);
      setAvatarUri(next.avatarUri);
      setUser(next);
    } catch (e) {
      Alert.alert(
        'Не удалось загрузить фото',
        e instanceof Error && /[а-яё]/i.test(e.message)
          ? e.message
          : 'Не удалось обработать фото. Выберите другое изображение.',
      );
    } finally {
      setUploading(false);
    }
  };
  const save = async () => {
    if (uploading || saving) return;
    const ageNum = age ? Number(age) : undefined;
    if (ageNum !== undefined && (!Number.isInteger(ageNum) || ageNum < 16 || ageNum > 110)) {
      return Alert.alert('Проверьте возраст', 'Укажите возраст от 16 до 110 лет');
    }
    const expNum = experience ? Number(experience) : undefined;
    if (expNum !== undefined && (!Number.isInteger(expNum) || expNum < 0 || expNum > 80)) {
      return Alert.alert('Проверьте стаж');
    }
    if (name.trim().length < 2) return Alert.alert('Укажите имя');
    setSaving(true);
    try {
      const next = await api.updateProfile({
        name: name.trim(),
        age: ageNum ?? 0,
        gender: gender ?? '',
        about: about.trim(),
        ...(isOp
          ? {
              category,
              education: education.trim(),
              ...(expNum !== undefined ? { experienceYears: expNum } : {}),
            }
          : {}),
      });
      setUser(next);
      if (router.canGoBack()) router.back();
      else router.replace('/');
    } catch (e) {
      Alert.alert('Ошибка', (e as Error).message);
    } finally {
      setSaving(false);
    }
  };
  return (
    <Screen
      back
      title="Профиль"
      subtitle={
        isOp
          ? 'Изменения анкеты потребуют повторной проверки администратора'
          : 'Видно только специалисту во время звонка'
      }
    >
      <View style={{ alignItems: 'center' }}>
        <Pressable onPress={pickAvatar}>
          <Avatar name={name || user.name} uri={avatarUri} size={112} />
          <View style={styles.camera}>
            <Ionicons name="camera" size={18} color="#111" />
          </View>
        </Pressable>
        <Text style={[type.caption, { marginTop: 10 }]}>{uploading ? 'Загрузка…' : 'Изменить фото'}</Text>
      </View>

      {user.role === 'operator' && <VoiceEditor user={user} onChange={setUser} />}
      <GlassCard padding={18}>
        <View style={{ gap: 14 }}>
          <GlassInput label="Имя" value={name} onChangeText={setName} placeholder="Имя и фамилия" />
          <GlassInput
            label="Возраст"
            value={age}
            onChangeText={(t) => setAge(t.replace(/\D/g, '').slice(0, 3))}
            keyboardType="number-pad"
            placeholder="Например, 28"
          />
          <View style={{ gap: 6 }}>
            <Text style={styles.label}>Пол</Text>
            <Segmented<Gender>
              value={gender ?? ('' as Gender)}
              onChange={setGender}
              items={[
                { id: 'female', label: 'Женский' },
                { id: 'male', label: 'Мужской' },
                { id: 'other', label: 'Другой' },
              ]}
            />
          </View>
        </View>
      </GlassCard>

      {isOp ? (
        <>
          <SectionTitle>Специализация</SectionTitle>
          <ChipRow<CategoryId>
            value={category}
            onChange={setCategory}
            items={CATEGORIES.map((c) => ({
              id: c.id,
              label: c.title,
              icon: c.icon as keyof typeof Ionicons.glyphMap,
            }))}
          />

          <GlassCard padding={18}>
            <View style={{ gap: 14 }}>
              <GlassInput
                label="Образование или квалификация"
                maxLength={200}
                value={education}
                onChangeText={setEducation}
                placeholder="ВУЗ, курсы, сертификаты"
              />
              <GlassInput
                label="Опыт, лет"
                value={experience}
                onChangeText={(t) => setExperience(t.replace(/\D/g, '').slice(0, 2))}
                keyboardType="number-pad"
                placeholder="Например, 5"
              />
            </View>
          </GlassCard>
        </>
      ) : null}

      <GlassCard padding={18}>
        <GlassInput
          label="О себе"
          value={about}
          onChangeText={(t) => setAbout(t.slice(0, 600))}
          multiline
          placeholder={
            isOp
              ? 'С какими запросами работаете, ваш подход, чем можете помочь'
              : 'Что вас беспокоит или что важно знать специалисту'
          }
        />
        <Text style={[type.caption, { textAlign: 'right', marginTop: 6 }]}>{about.length}/600</Text>
      </GlassCard>

      <GlassButton title="Сохранить" disabled={uploading} loading={saving} onPress={save} />
    </Screen>
  );
}
const styles = StyleSheet.create({
  label: { color: colors.textSecondary, fontSize: 13, fontWeight: '500', marginLeft: 4 },
  camera: {
    position: 'absolute',
    right: 2,
    bottom: 2,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: colors.bg,
  },
});
