import { SPLIT_TYPES, SPLIT_TYPE_LABELS, type SplitType } from '@/core/domain/enums';
import type { Repositories } from '@/data/repositories';
import type { ProgramView } from '@/data/repositories/routineRepository';
import { dialogs, toast } from '@/ui';

const nameRule = (v: string) => (v.trim() ? null : 'Enter a name');

function chooseSplit(title: string): Promise<SplitType | null> {
  return new Promise((resolve) => {
    dialogs.actions({
      title,
      message: 'Which training split is this program?',
      actions: SPLIT_TYPES.map((t) => ({ label: SPLIT_TYPE_LABELS[t], onPress: () => resolve(t) })),
    });
  });
}

export async function createProgramFlow(repos: Repositories) {
  const name = await dialogs.prompt({
    title: 'New program',
    message: 'Group routines into a split, e.g. "PPL – 6 days".',
    placeholder: 'Program name',
    confirmLabel: 'Next',
    validate: nameRule,
  });
  if (name === null) return;
  const split = await chooseSplit(name.trim());
  if (!split) return;
  try {
    await repos.routines.createProgram({ name, splitType: split });
    toast.show('Program created', { tone: 'success' });
  } catch (error) {
    toast.error(error);
  }
}

export function programMenu(repos: Repositories, program: ProgramView) {
  dialogs.actions({
    title: program.name,
    actions: [
      {
        label: 'Rename',
        icon: 'create-outline',
        onPress: async () => {
          const name = await dialogs.prompt({
            title: 'Rename program',
            initialValue: program.name,
            validate: nameRule,
          });
          if (name !== null) {
            repos.routines
              .updateProgram(program.id, {
                name,
                splitType: program.splitType,
                notes: program.notes,
              })
              .catch(toast.error);
          }
        },
      },
      {
        label: 'Change split type',
        icon: 'git-branch-outline',
        onPress: async () => {
          const split = await chooseSplit(program.name);
          if (split) {
            repos.routines
              .updateProgram(program.id, {
                name: program.name,
                splitType: split,
                notes: program.notes,
              })
              .catch(toast.error);
          }
        },
      },
      {
        label: 'Delete program',
        icon: 'trash-outline',
        destructive: true,
        onPress: async () => {
          const ok = await dialogs.confirm({
            title: `Delete ${program.name}?`,
            message: 'Its routines are kept and moved to "Other routines".',
            confirmLabel: 'Delete program',
            destructive: true,
          });
          if (ok) repos.routines.deleteProgram(program.id).catch(toast.error);
        },
      },
    ],
  });
}
