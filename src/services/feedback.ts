/**
 * In-app sensory feedback: haptics and the rest-complete chime.
 * Every call is best-effort: unsupported platforms or failures never break the workout.
 */
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

let player: AudioPlayer | null = null;
let audioConfigured = false;

async function ensurePlayer(): Promise<AudioPlayer | null> {
  try {
    if (!audioConfigured) {
      audioConfigured = true;
      // Play even in silent mode (it is an alarm the user asked for) and duck their music.
      await setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'duckOthers' });
    }
    player ??= createAudioPlayer(require('../../assets/sounds/rest-complete.wav'));
    return player;
  } catch (error) {
    console.warn('Rest sound unavailable', error);
    return null;
  }
}

export const feedback = {
  async restComplete(options: { sound: boolean; haptics: boolean }) {
    if (options.haptics && Platform.OS !== 'web') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    }
    if (options.sound) {
      const p = await ensurePlayer();
      if (p) {
        try {
          await p.seekTo(0);
          p.play();
        } catch (error) {
          console.warn('Rest sound failed', error);
        }
      }
    }
  },
  setCompleted(enabled: boolean) {
    if (enabled && Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    }
  },
  selection() {
    if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => undefined);
  },
};
