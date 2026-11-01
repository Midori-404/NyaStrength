/**
 * Options for full-screen flows that should feel like a sheet (the live workout, the
 * exercise picker): they slide up from the bottom and can be swiped down to close.
 *
 * They are deliberately NOT native iOS modals (presentation 'modal' / 'formSheet' /
 * 'pageSheet'): app dialogs, action sheets and toasts are rendered once at the root, and
 * iOS cannot show them above a natively presented modal — taps on "Finish" or "Cancel
 * workout" then appeared to do nothing because their confirmation was hidden.
 */
export const sheetScreenOptions = {
  presentation: 'card',
  animation: 'slide_from_bottom',
  gestureEnabled: true,
  gestureDirection: 'vertical',
} as const;
