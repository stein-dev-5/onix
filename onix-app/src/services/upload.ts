import { File, UploadType } from 'expo-file-system';
import { Platform } from 'react-native';
import { API_URL, ApiError, getToken, http, readResponse } from './http';

type UploadPath = '/me/avatar' | '/me/voice' | '/me/verification/documents';

export async function uploadFile<T>(
  path: UploadPath,
  uri: string,
  name: string,
  mimeType: string,
): Promise<T> {
  const missing = new ApiError('Файл недоступен. Выберите его или запишите заново.', 'file_unavailable', 0);
  if (!uri) throw missing;
  if (Platform.OS === 'web') {
    const source = await fetch(uri).catch(() => null);
    if (!source?.ok) throw missing;
    const form = new FormData();
    form.append('file', await source.blob(), name);
    return http<T>('POST', path, form);
  }
  const file = new File(uri);
  if (!file.exists || !file.size) throw missing;
  const maxMB = path === '/me/avatar' ? 5 : 10;
  if (file.size > maxMB * 1024 * 1024) {
    throw new ApiError(`Выберите файл до ${maxMB} МБ`, 'file_too_large', 413);
  }
  const token = getToken();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 60000);
  try {
    const result = await file.upload(`${API_URL}/v1${path}`, {
      httpMethod: 'POST',
      uploadType: UploadType.MULTIPART,
      fieldName: 'file',
      mimeType,
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      signal: controller.signal,
    });
    let data: unknown;
    try {
      data = JSON.parse(result.body);
    } catch {
      data = null;
    }
    const response = readResponse<T>(result.status, data);
    if (!response) throw new ApiError('Сервер не подтвердил загрузку', 'invalid_response', result.status);
    return response;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (controller.signal.aborted)
      throw new ApiError('Время загрузки истекло. Повторите попытку.', 'timeout', 0);
    if (!file.exists) throw missing;
    throw new ApiError('Не удалось отправить файл на сервер. Повторите загрузку.', 'upload_failed', 0);
  } finally {
    clearTimeout(timeout);
  }
}
