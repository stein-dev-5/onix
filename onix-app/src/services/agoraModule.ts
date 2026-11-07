// Web: react-native-agora is native-only (the site will use agora-rtc-sdk-ng).
export type AgoraModule = typeof import('react-native-agora');

export const agora: AgoraModule | null = null;
