/**
 * Imperative, cross-platform dialogs and toasts.
 *   await dialogs.confirm({...}) → boolean
 *   await dialogs.prompt({...})  → string | null
 *   dialogs.actions({...})       → shows an action sheet
 *   toast.show('Saved')
 * Rendered by <OverlayHost/> mounted once in the root layout.
 */
import type { KeyboardTypeOptions } from 'react-native';
import { create } from 'zustand';

import { errorMessage } from '@/lib/errors';
import type { IconName } from '../components/IconButton';

export type SheetAction = {
  label: string;
  icon?: IconName;
  destructive?: boolean;
  onPress: () => void;
};

export type DialogRequest =
  | { kind: 'actions'; title?: string; message?: string; actions: SheetAction[] }
  | {
      kind: 'confirm';
      title: string;
      message?: string;
      confirmLabel: string;
      destructive?: boolean;
      resolve: (ok: boolean) => void;
    }
  | {
      kind: 'prompt';
      title: string;
      message?: string;
      initialValue?: string;
      placeholder?: string;
      confirmLabel?: string;
      keyboardType?: KeyboardTypeOptions;
      multiline?: boolean;
      validate?: (value: string) => string | null;
      resolve: (value: string | null) => void;
    }
  | {
      kind: 'datetime';
      title: string;
      message?: string;
      initial: number;
      /** Latest allowed instant (e.g. now: no future dates). */
      max?: number;
      weekStartsOn?: 0 | 1 | 6;
      confirmLabel?: string;
      resolve: (value: number | null) => void;
    };

type DialogState = {
  current: DialogRequest | null;
  open: (r: DialogRequest) => void;
  close: () => void;
};

export const useDialogStore = create<DialogState>((set, get) => ({
  current: null,
  open: (request) => {
    // Only one dialog at a time: a newer one cancels the older.
    const previous = get().current;
    if (previous?.kind === 'confirm') previous.resolve(false);
    if (previous?.kind === 'prompt' || previous?.kind === 'datetime') previous.resolve(null);
    set({ current: request });
  },
  close: () => {
    const previous = get().current;
    if (previous?.kind === 'confirm') previous.resolve(false);
    if (previous?.kind === 'prompt' || previous?.kind === 'datetime') previous.resolve(null);
    set({ current: null });
  },
}));

export const dialogs = {
  actions(options: Omit<Extract<DialogRequest, { kind: 'actions' }>, 'kind'>) {
    useDialogStore.getState().open({ kind: 'actions', ...options });
  },
  confirm(options: Omit<Extract<DialogRequest, { kind: 'confirm' }>, 'kind' | 'resolve'>) {
    return new Promise<boolean>((resolve) =>
      useDialogStore.getState().open({ kind: 'confirm', ...options, resolve }),
    );
  },
  /** A calendar plus hour and minute: resolves to the chosen instant, or null if cancelled. */
  dateTime(options: Omit<Extract<DialogRequest, { kind: 'datetime' }>, 'kind' | 'resolve'>) {
    return new Promise<number | null>((resolve) =>
      useDialogStore.getState().open({ kind: 'datetime', ...options, resolve }),
    );
  },
  prompt(options: Omit<Extract<DialogRequest, { kind: 'prompt' }>, 'kind' | 'resolve'>) {
    return new Promise<string | null>((resolve) =>
      useDialogStore.getState().open({ kind: 'prompt', ...options, resolve }),
    );
  },
};

export type ToastTone = 'default' | 'success' | 'error';
export type Toast = {
  id: number;
  message: string;
  tone: ToastTone;
  action?: { label: string; onPress: () => void };
};

type ToastState = {
  toasts: Toast[];
  push: (t: Omit<Toast, 'id'>) => void;
  dismiss: (id: number) => void;
  /** Removes every toast and its pending timer (used on teardown). */
  clear: () => void;
};

let toastSeq = 0;
const toastTimers = new Map<number, ReturnType<typeof setTimeout>>();
export const useToastStore = create<ToastState>((set) => ({
  toasts: [],
  push: (t) => {
    const id = ++toastSeq;
    set((s) => ({ toasts: [...s.toasts.slice(-2), { ...t, id }] }));
    const handle = setTimeout(
      () => {
        toastTimers.delete(id);
        set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) }));
      },
      t.action ? 4500 : 2800,
    );
    toastTimers.set(id, handle);
  },
  dismiss: (id) => {
    clearTimeout(toastTimers.get(id));
    toastTimers.delete(id);
    set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) }));
  },
  clear: () => {
    toastTimers.forEach((handle) => clearTimeout(handle));
    toastTimers.clear();
    set({ toasts: [] });
  },
}));

export const toast = {
  show(message: string, options: { tone?: ToastTone; action?: Toast['action'] } = {}) {
    useToastStore
      .getState()
      .push({ message, tone: options.tone ?? 'default', action: options.action });
  },
  error(error: unknown) {
    toast.show(errorMessage(error), { tone: 'error' });
  },
};
