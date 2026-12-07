import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { canAccessPage, canWriteEntity, hasPermission } from '@/auth/permissions';
import { useDemoMode } from './use-demo-mode';
import { useAuthStore } from '@/stores/auth';
import {
  emptyTrainingSnapshot,
  trainingRepository,
  type TrainingCommand,
} from './training-repository';
import type { EntityKey } from './domain';

function canExecute(command: TrainingCommand, demoMode: boolean): boolean {
  if (demoMode) return true;
  const { session } = useAuthStore.getState();
  if (!session || session.mustChangePassword) return false;
  const user = session.user;
  switch (command.type) {
    case 'save':
    case 'saveBatch':
    case 'remove':
      return canWriteEntity(user, command.entity);
    case 'settings':
      return canAccessPage(user, 'settings') && hasPermission(user, 'setting:manage');
    case 'lockAllocation':
      return canAccessPage(user, 'allocation') && hasPermission(user, 'quota:lock');
    default:
      return false; // Sample/reset controls are demo-only.
  }
}

export function useCanWriteEntity(entity: EntityKey) {
  const demoMode = useDemoMode();
  return useAuthStore(
    (s) =>
      demoMode ||
      (!!s.session && !s.session.mustChangePassword && canWriteEntity(s.session.user, entity)),
  );
}

function snapshotKey(version: number) {
  return ['training', 'snapshot', 'demo', version] as const;
}

export function useTrainingQuery() {
  const version = useAuthStore((s) => s.sessionVersion);
  return useQuery({
    queryKey: snapshotKey(version),
    queryFn: () => trainingRepository.getSnapshot(),
    staleTime: Infinity,
  });
}

export function useTrainingSnapshot() {
  return useTrainingQuery().data ?? emptyTrainingSnapshot;
}

export function useTrainingActions() {
  const demoMode = useDemoMode();
  const client = useQueryClient();
  const version = useAuthStore((s) => s.sessionVersion);
  return useMutation({
    mutationFn: (command: TrainingCommand) => {
      if (useAuthStore.getState().sessionVersion !== version || !canExecute(command, demoMode)) {
        throw new Error('Bạn không có quyền thực hiện thao tác này.');
      }
      return trainingRepository.execute(command);
    },
    onSuccess: (snapshot) => {
      if (useAuthStore.getState().sessionVersion === version)
        client.setQueryData(snapshotKey(version), snapshot);
    },
  });
}