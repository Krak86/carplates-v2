import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'

import { clearCachedImages } from '@/lib/offline-storage'
import type { LocalDataSummary, StorageEstimate } from '@/lib/offline-storage'
import { localDataSummaryQuery, storageEstimateQuery } from '@/lib/queries'
import { SAVED_CHANGED_EVENT } from '@/lib/saved-events'

type UseOfflineDataActions = {
  estimate: StorageEstimate | null | undefined
  summary: LocalDataSummary | undefined
  isClearing: boolean
  clear: () => void
}

export function useOfflineDataActions(): UseOfflineDataActions {
  const queryClient = useQueryClient()
  const estimate = useQuery(storageEstimateQuery())
  const summary = useQuery(localDataSummaryQuery())

  // Local history / favorites / comparison writes: refresh the counts and sizes without a reload.
  useEffect(() => {
    const refresh = (): void => {
      void queryClient.invalidateQueries({ queryKey: localDataSummaryQuery().queryKey })
      void queryClient.invalidateQueries({ queryKey: storageEstimateQuery().queryKey })
    }
    window.addEventListener(SAVED_CHANGED_EVENT, refresh)
    return (): void => window.removeEventListener(SAVED_CHANGED_EVENT, refresh)
  }, [queryClient])

  const clear = useMutation({
    networkMode: 'always',
    mutationFn: clearCachedImages,
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: storageEstimateQuery().queryKey })
      void queryClient.invalidateQueries({ queryKey: localDataSummaryQuery().queryKey })
    }
  })

  return { estimate: estimate.data, summary: summary.data, isClearing: clear.isPending, clear: () => clear.mutate() }
}
