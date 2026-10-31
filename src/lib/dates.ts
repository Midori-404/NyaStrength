/** Time-of-day greeting used on the Home screen. */
export function greetingFor(hour: number): string {
  if (hour < 5) return 'Late session';
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}
