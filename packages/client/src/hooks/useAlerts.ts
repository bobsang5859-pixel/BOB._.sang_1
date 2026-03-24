import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { alertsApi } from '../api/endpoints/alerts';

export function useAlertDashboard() {
  return useQuery({
    queryKey: ['alert-dashboard'],
    queryFn: () => alertsApi.getDashboard().then((r) => r.data),
    refetchInterval: 5 * 60 * 1000,
  });
}

export function useDepletionAlerts(params?: Record<string, any>) {
  return useQuery({
    queryKey: ['depletion-alerts', params],
    queryFn: () => alertsApi.getDepletionAlerts(params).then((r) => r.data),
  });
}

export function useReorderRecommendations(params?: Record<string, any>) {
  return useQuery({
    queryKey: ['reorder-recommendations', params],
    queryFn: () => alertsApi.getReorderRecommendations(params).then((r) => r.data),
  });
}

export function useDecideReorder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'ACCEPTED' | 'REJECTED' }) =>
      alertsApi.decideReorder(id, { status }).then((r) => r.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['reorder-recommendations'] });
      qc.invalidateQueries({ queryKey: ['alert-dashboard'] });
    },
  });
}

export function useUsageAnomalies(params?: Record<string, any>) {
  return useQuery({
    queryKey: ['usage-anomalies', params],
    queryFn: () => alertsApi.getAnomalies(params).then((r) => r.data),
  });
}

export function useResolveAnomaly() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, note }: { id: string; note: string }) =>
      alertsApi.resolveAnomaly(id, { resolve_note: note }).then((r) => r.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['usage-anomalies'] });
      qc.invalidateQueries({ queryKey: ['alert-dashboard'] });
    },
  });
}
