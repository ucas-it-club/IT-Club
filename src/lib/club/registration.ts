import { useQuery, useQueryClient } from "@tanstack/react-query";
import { isOpen, loadRegistration, type Registration } from "./sheets";

const key = ["club-registration"];

export function useRegistration(enabled = true) {
  const client = useQueryClient();

  const query = useQuery<Registration>({
    queryKey: key,
    queryFn: loadRegistration,
    enabled,
    staleTime: 15 * 60 * 1000,
    gcTime: 60 * 60 * 1000,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: 1,
  });

  const r = query.data;

  return {
    loading: query.isLoading,
    open: r ? isOpen(r) : undefined,
    remaining: r?.remaining,
    failed: query.isError,
    markClosed: () =>
      client.setQueryData<Registration>(key, (prev) => prev && { ...prev, open: false }),
  };
}
