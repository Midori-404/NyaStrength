import { sheetScreenOptions } from './sheetScreen';

describe('sheet-style screens', () => {
  it('are never native iOS modals (root dialogs could not appear above them)', () => {
    expect(['modal', 'formSheet', 'pageSheet', 'fullScreenModal', 'containedModal']).not.toContain(
      sheetScreenOptions.presentation,
    );
    expect(sheetScreenOptions).toMatchObject({
      animation: 'slide_from_bottom',
      gestureDirection: 'vertical',
    });
  });
});
