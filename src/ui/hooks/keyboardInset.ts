/**
 * How much of a view the on-screen keyboard covers, so screens and sheets can add that much
 * bottom padding and keep focused inputs (and footer buttons) visible.
 *
 * Measured, not assumed: the view's bottom edge in window coordinates is compared with the
 * keyboard's top edge. This works on iOS (the window never resizes), on Android edge-to-edge
 * (the keyboard draws over the app) and on Android when the window does resize (the overlap
 * is then 0, so nothing is added twice).
 */
import { useEffect, useRef, useState, type ComponentRef, type RefObject } from 'react';
import { Keyboard, Platform, TextInput, type View } from 'react-native';

type Measurable = Pick<ComponentRef<typeof View>, 'measureInWindow'>;

export function keyboardOverlap(viewBottom: number, keyboardTop: number): number {
  return Math.max(0, Math.round(viewBottom - keyboardTop));
}

const SHOW = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
const HIDE = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

export type KeyboardInset = {
  /** Bottom padding to add to the view. */
  inset: number;
  /** Top edge of the keyboard in window coordinates, or null when it's hidden. */
  keyboardTop: number | null;
};

export function useKeyboardInset(ref: RefObject<Measurable | null>): KeyboardInset {
  const [state, setState] = useState<KeyboardInset>({ inset: 0, keyboardTop: null });
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const show = Keyboard.addListener(SHOW, (e) => {
      const top = e.endCoordinates.screenY;
      const view = ref.current;
      if (!view) {
        setState({ inset: e.endCoordinates.height, keyboardTop: top });
        return;
      }
      view.measureInWindow((_x, y, _w, h) => {
        setState({ inset: keyboardOverlap(y + h, top), keyboardTop: top });
      });
    });
    const hide = Keyboard.addListener(HIDE, () => setState({ inset: 0, keyboardTop: null }));
    return () => {
      show.remove();
      hide.remove();
    };
  }, [ref]);
  return state;
}

/**
 * Scrolls a ScrollView so the focused text input sits above the keyboard (with a margin).
 * Call with the current keyboard top whenever it changes.
 */
export function useRevealFocusedInput(
  keyboardTop: number | null,
  scrollTo: (deltaY: number) => void,
  margin = 24,
) {
  const scrollToRef = useRef(scrollTo);
  useEffect(() => {
    scrollToRef.current = scrollTo;
  });
  useEffect(() => {
    if (keyboardTop === null) return;
    // Let the padding apply first, then measure.
    const handle = setTimeout(() => {
      const input = TextInput.State.currentlyFocusedInput() as unknown as Measurable | null;
      input?.measureInWindow?.((_x, y, _w, h) => {
        const hidden = y + h + margin - keyboardTop;
        if (hidden > 0) scrollToRef.current(hidden);
      });
    }, 60);
    return () => clearTimeout(handle);
  }, [keyboardTop, margin]);
}
