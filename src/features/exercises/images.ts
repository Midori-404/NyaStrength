/**
 * Exercise illustrations from the public-domain free-exercise-db (Unlicense). Loaded on demand
 * and cached on disk by expo-image, so an image viewed once is available offline afterwards.
 */
const BASE = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises';

export function exerciseImageUrl(imageKey: string, frame: 0 | 1 = 0): string {
  return `${BASE}/${encodeURIComponent(imageKey)}/${frame}.jpg`;
}
