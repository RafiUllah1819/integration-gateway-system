import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { fetchPartners, createPartner, updatePartner } from '../api/partners';
import { CreatePartnerInput, UpdatePartnerInput } from '../types';

export function usePartners() {
  return useQuery({
    queryKey: ['partners'],
    queryFn: fetchPartners,
    staleTime: 30_000,
  });
}

export function useCreatePartner() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreatePartnerInput) => createPartner(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['partners'] });
    },
  });
}

export function useUpdatePartner() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...input }: { id: string } & UpdatePartnerInput) =>
      updatePartner(id, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['partners'] });
    },
  });
}
