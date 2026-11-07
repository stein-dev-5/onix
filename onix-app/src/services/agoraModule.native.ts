// Loaded lazily: Expo Go has no Agora native module, and a static import
// would crash the whole app there. In a dev/production build it is present.
export type AgoraModule = typeof import('react-native-agora');

let mod: AgoraModule | null = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  mod = require('react-native-agora') as AgoraModule;
} catch {
  mod = null;
}

export const agora = mod;
