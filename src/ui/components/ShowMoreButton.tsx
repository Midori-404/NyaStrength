import { Button } from './Button';

/** "Show 30 more (45 left)" under a paged list; renders nothing when everything is shown. */
export function ShowMoreButton({
  remaining,
  nextPage,
  onPress,
  testID,
}: {
  remaining: number;
  nextPage: number;
  onPress: () => void;
  testID?: string;
}) {
  if (remaining <= 0) return null;
  return (
    <Button
      label={`Show ${nextPage} more (${remaining} left)`}
      variant="ghost"
      onPress={onPress}
      testID={testID ?? 'show-more'}
    />
  );
}
