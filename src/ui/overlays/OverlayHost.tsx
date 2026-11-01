import Ionicons from '@expo/vector-icons/Ionicons';
import { format, startOfMonth } from 'date-fns';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { dayKey } from '@/core/analytics/analytics';
import { combineDateTime, splitDateTime } from '@/core/dates/dateTime';
import { Button } from '../components/Button';
import { MonthCalendar } from '../components/MonthCalendar';
import { Stepper } from '../components/Stepper';
import { Sheet } from '../components/Sheet';
import { Text } from '../components/Text';
import { TextField } from '../components/TextField';
import { colors, radius, spacing, touch } from '../theme/tokens';
import { useDialogStore, useToastStore, type DialogRequest } from './store';

function PromptBody({ request }: { request: Extract<DialogRequest, { kind: 'prompt' }> }) {
  const [value, setValue] = useState(request.initialValue ?? '');
  const [error, setError] = useState<string | null>(null);
  const submit = () => {
    const problem = request.validate?.(value) ?? null;
    if (problem) {
      setError(problem);
      return;
    }
    request.resolve(value);
    useDialogStore.setState({ current: null });
  };
  return (
    <View style={styles.body}>
      {request.message ? (
        <Text variant="bodySmall" tone="secondary">
          {request.message}
        </Text>
      ) : null}
      <TextField
        autoFocus
        value={value}
        onChangeText={(v) => {
          setValue(v);
          setError(null);
        }}
        placeholder={request.placeholder}
        keyboardType={request.keyboardType}
        multiline={request.multiline}
        error={error}
        onSubmitEditing={request.multiline ? undefined : submit}
        returnKeyType="done"
        testID="prompt-input"
      />
      <Button label={request.confirmLabel ?? 'Save'} onPress={submit} testID="prompt-confirm" />
    </View>
  );
}

const two = (n: number) => String(n).padStart(2, '0');

function DateTimeBody({ request }: { request: Extract<DialogRequest, { kind: 'datetime' }> }) {
  const initial = splitDateTime(request.initial);
  const [day, setDay] = useState(initial.day);
  const [month, setMonth] = useState(startOfMonth(request.initial).getTime());
  const [hour, setHour] = useState(initial.hour);
  const [minute, setMinute] = useState(initial.minute);
  const value = combineDateTime(day, hour, minute);
  const tooLate = request.max !== undefined && value > request.max;
  const submit = () => {
    if (tooLate) return;
    request.resolve(value);
    useDialogStore.setState({ current: null });
  };
  return (
    <View style={styles.body}>
      {request.message ? (
        <Text variant="bodySmall" tone="secondary">
          {request.message}
        </Text>
      ) : null}
      <Text variant="label" numeric testID="datetime-value">
        {format(value, 'EEEE d MMMM yyyy, HH:mm')}
      </Text>
      <MonthCalendar
        month={month}
        onMonthChange={setMonth}
        weekStartsOn={request.weekStartsOn ?? 1}
        selected={dayKey(day)}
        onSelectDay={setDay}
        maxDate={request.max}
        testID="datetime-calendar"
      />
      <View style={styles.timeRow}>
        <View style={styles.flex}>
          <Stepper label="Hour" value={hour} min={0} max={23} onChange={setHour} format={two} />
        </View>
        <View style={styles.flex}>
          <Stepper
            label="Minute"
            value={minute}
            min={0}
            max={59}
            step={5}
            onChange={setMinute}
            format={two}
          />
        </View>
      </View>
      {tooLate ? (
        <Text variant="caption" tone="danger" role="alert">
          That time is in the future.
        </Text>
      ) : null}
      <Button
        label={request.confirmLabel ?? 'Save'}
        onPress={submit}
        disabled={tooLate}
        testID="datetime-confirm"
      />
    </View>
  );
}

function DialogHost() {
  const current = useDialogStore((s) => s.current);
  const close = useDialogStore((s) => s.close);
  const finish = () => useDialogStore.setState({ current: null });
  if (!current) return null;
  return (
    <Sheet visible presentation="overlay" onClose={close} title={current.title}>
      {current.kind === 'actions' ? (
        <View>
          {current.message ? (
            <Text variant="bodySmall" tone="secondary" style={styles.message}>
              {current.message}
            </Text>
          ) : null}
          {current.actions.map((action) => (
            <Pressable
              key={action.label}
              role="button"
              aria-label={action.label}
              style={({ pressed }) => [styles.action, pressed && styles.pressed]}
              onPress={() => {
                finish();
                action.onPress();
              }}
            >
              {action.icon ? (
                <Ionicons
                  name={action.icon}
                  size={20}
                  color={action.destructive ? colors.danger : colors.textSecondary}
                />
              ) : null}
              <Text tone={action.destructive ? 'danger' : 'primary'}>{action.label}</Text>
            </Pressable>
          ))}
          <Button label="Cancel" variant="ghost" onPress={close} />
        </View>
      ) : current.kind === 'confirm' ? (
        <View style={styles.body}>
          {current.message ? (
            <Text variant="bodySmall" tone="secondary">
              {current.message}
            </Text>
          ) : null}
          <Button
            label={current.confirmLabel}
            variant={current.destructive ? 'danger' : 'primary'}
            onPress={() => {
              current.resolve(true);
              finish();
            }}
            testID="confirm-ok"
          />
          <Button label="Cancel" variant="ghost" onPress={close} testID="confirm-cancel" />
        </View>
      ) : current.kind === 'datetime' ? (
        <DateTimeBody key={current.title} request={current} />
      ) : (
        <PromptBody key={current.title} request={current} />
      )}
    </Sheet>
  );
}

function ToastHost() {
  const toasts = useToastStore((s) => s.toasts);
  const dismiss = useToastStore((s) => s.dismiss);
  const insets = useSafeAreaInsets();
  if (toasts.length === 0) return null;
  return (
    <View pointerEvents="box-none" style={[styles.toasts, { top: insets.top + spacing.sm }]}>
      {toasts.map((t) => (
        <Pressable
          key={t.id}
          role="alert"
          onPress={() => dismiss(t.id)}
          style={[
            styles.toast,
            t.tone === 'error' && styles.toastError,
            t.tone === 'success' && styles.toastSuccess,
          ]}
        >
          <Text variant="bodySmall" style={styles.toastText}>
            {t.message}
          </Text>
          {t.action ? (
            <Pressable
              role="button"
              hitSlop={8}
              onPress={() => {
                dismiss(t.id);
                t.action?.onPress();
              }}
            >
              <Text variant="label" tone="accent">
                {t.action.label}
              </Text>
            </Pressable>
          ) : null}
        </Pressable>
      ))}
    </View>
  );
}

/** Mount once near the root. */
export function OverlayHost() {
  return (
    <>
      <DialogHost />
      <ToastHost />
    </>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.md },
  timeRow: { flexDirection: 'row', gap: spacing.md },
  flex: { flex: 1 },
  message: { marginBottom: spacing.sm },
  action: {
    minHeight: touch.min + 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  pressed: { backgroundColor: colors.surface2 },
  toasts: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    gap: spacing.sm,
    zIndex: 1000,
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface2,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  toastError: { borderColor: colors.danger },
  toastSuccess: { borderColor: colors.accent },
  toastText: { flex: 1 },
});
