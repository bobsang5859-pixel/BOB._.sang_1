import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { requestsApi } from '../api/endpoints/requests';

export function useWardRequests(filters?: Record<string, any>) {
  return useQuery({
    queryKey: ['ward-requests', filters],
    queryFn: () => requestsApi.getList(filters).then((r) => r.data),
  });
}

export function useWardRequest(id: string) {
  return useQuery({
    queryKey: ['ward-requests', id],
    queryFn: () => requestsApi.getById(id).then((r) => r.data),
    enabled: !!id,
  });
}

export function useCreateRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: any) => requestsApi.create(data).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['ward-requests'] }),
  });
}

export function useSubmitRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => requestsApi.submit(id).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['ward-requests'] }),
  });
}

export function usePendingApprovals(filters?: Record<string, any>) {
  return useQuery({
    queryKey: ['approvals', filters],
    queryFn: () => requestsApi.getPendingApprovals(filters).then((r) => r.data),
  });
}

export function useDecideApproval() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) =>
      requestsApi.decide(id, data).then((r) => r.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['approvals'] });
      qc.invalidateQueries({ queryKey: ['ward-requests'] });
    },
  });
}
