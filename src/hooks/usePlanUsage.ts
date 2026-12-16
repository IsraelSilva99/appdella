import { useCallback, useEffect, useState } from 'react';
import axios from 'axios';

export interface PlanUsageState {
  isPro: boolean;
  usage: { recipes: number; production: number; ingredients: number };
  limits: { recipes: number; production: number; ingredients: number };
  loaded: boolean;
}

const DEFAULT_STATE: PlanUsageState = {
  isPro: true,
  usage: { recipes: 0, production: 0, ingredients: 0 },
  limits: { recipes: 999999, production: 999999, ingredients: 999999 },
  loaded: false,
};

export function usePlanUsage() {
  const [state, setState] = useState<PlanUsageState>(DEFAULT_STATE);

  const refreshUsage = useCallback(async () => {
    try {
      const { data } = await axios.get('/api/users/status');
      setState({
        isPro: !!data?.is_pro,
        usage: {
          recipes: Number(data?.usage?.recipes ?? 0),
          production: Number(data?.usage?.production ?? 0),
          ingredients: Number(data?.usage?.ingredients ?? 0),
        },
        limits: {
          recipes: Number(data?.limits?.recipes ?? 2),
          production: Number(data?.limits?.production ?? 2),
          ingredients: Number(data?.limits?.ingredients ?? 5),
        },
        loaded: true,
      });
    } catch {
      // Keep non-blocking default on transient network errors
    }
  }, []);

  useEffect(() => {
    refreshUsage();
  }, [refreshUsage]);

  return { ...state, refreshUsage };
}
