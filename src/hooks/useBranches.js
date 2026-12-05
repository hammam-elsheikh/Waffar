import { useCallback, useEffect, useState } from 'react';
import authService from '../services/authService.js';

export function useBranches() {
  const [branches, setBranches] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    setError(null);
    authService
      .getBranches()
      .then((data) => !cancelled && setBranches(data))
      .catch(() => !cancelled && setError('مقدرناش نحمّل الفروع. حاول تاني.'))
      .finally(() => !cancelled && setIsLoading(false));
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { branches, isLoading, error, retry };
}
