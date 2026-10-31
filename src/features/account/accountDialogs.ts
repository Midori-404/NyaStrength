import { router } from 'expo-router';

import { dialogs, toast } from '@/ui';
import type { CloudController } from './cloudController';

const run = (task: () => Promise<unknown>, done?: string) => () => {
  task()
    .then(() => {
      if (done) toast.show(done);
    })
    .catch((error: unknown) => toast.error(error));
};

/** Signed in while this device holds another account's data: ask what to do. */
export function askConflict(account: CloudController) {
  dialogs.actions({
    title: 'This device has data from another account',
    message:
      'Choose what happens to the workouts on this device. Nothing is uploaded until you choose.',
    actions: [
      {
        label: 'Erase this device, then download this account',
        icon: 'trash-outline',
        destructive: true,
        onPress: run(() => account.resolveConflict('erase'), 'Downloading your account'),
      },
      {
        label: "Add this device's workouts to this account",
        icon: 'cloud-upload-outline',
        onPress: run(() => account.resolveConflict('merge'), 'Uploading this device’s workouts'),
      },
      {
        label: 'Sign out again',
        icon: 'log-out-outline',
        onPress: run(() => account.signOut(true), 'Signed out'),
      },
    ],
  });
}

export function askSignOut(account: CloudController) {
  dialogs.actions({
    title: 'Sign out',
    message:
      'Your workouts are backed up to your account. Keep a copy on this device to keep using it offline?',
    actions: [
      {
        label: 'Sign out, keep data on this device',
        icon: 'log-out-outline',
        onPress: run(() => account.signOut(true), 'Signed out'),
      },
      {
        label: 'Sign out and remove data from this device',
        icon: 'trash-outline',
        destructive: true,
        onPress: run(() => account.signOut(false), 'Signed out and removed data'),
      },
    ],
  });
}

export async function askDeleteAccount(account: CloudController) {
  const typed = await dialogs.prompt({
    title: 'Delete your account?',
    message:
      'This permanently deletes your account and every workout, routine and measurement stored in the cloud. It cannot be undone. Type DELETE to continue.',
    placeholder: 'DELETE',
    confirmLabel: 'Continue',
    validate: (v) => (v.trim() === 'DELETE' ? null : 'Type DELETE to continue'),
  });
  if (typed === null) return;
  dialogs.actions({
    title: 'What about this device?',
    actions: [
      {
        label: 'Delete account, keep workouts on this device',
        icon: 'phone-portrait-outline',
        destructive: true,
        onPress: run(async () => {
          await account.deleteAccount(false);
          router.replace('/profile');
        }, 'Account deleted'),
      },
      {
        label: 'Delete account and erase this device',
        icon: 'trash-outline',
        destructive: true,
        onPress: run(async () => {
          await account.deleteAccount(true);
          router.replace('/profile');
        }, 'Account and data deleted'),
      },
    ],
  });
}
