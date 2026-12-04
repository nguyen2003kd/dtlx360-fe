import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  emptyTrainingSnapshot,
  trainingRepository,
  type TrainingCommand,
} from './training-repository';
const key = ['training', 'snapshot', 'demo'] as const;
export function useTrainingQuery() {
  return useQuery({
    queryKey: key,
    queryFn: () => trainingRepository.getSnapshot(),
    staleTime: Infinity,
  });
}
export function useTrainingSnapshot() {
  return useTrainingQuery().data ?? emptyTrainingSnapshot;
}
export function useTrainingActions() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (command: TrainingCommand) => trainingRepository.execute(command),
    onSuccess: (snapshot) => client.setQueryData(key, snapshot),
  });
}
