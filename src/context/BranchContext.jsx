import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { useAuth } from '../hooks/useAuth.js';
import { canAccessAllBranches } from '../utils/permissions.js';
import { MOCK_BRANCHES } from '../services/mockData.js';
import { BRANCH_ALL } from '../services/mockDashboardData.js';

export const BranchContext = createContext(null);

const STORAGE_KEY = 'waffer.selectedBranch';

/**
 * Which branch the UI is showing.
 * - Owner/Admin: can switch branches (or "all branches"); choice persists.
 * - Everyone else: locked to their own branch.
 */
export function BranchProvider({ children }) {
  const { user } = useAuth();
  const [selectedBranchId, setSelectedBranchId] = useState(() => {
    if (!user || !canAccessAllBranches(user.role)) return user?.branchId ?? null;
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === BRANCH_ALL || MOCK_BRANCHES.some((b) => b.id === saved)) return saved;
    } catch {
      /* ignore */
    }
    return BRANCH_ALL;
  });

  const selectBranch = useCallback(
    (branchId) => {
      if (!user || !canAccessAllBranches(user.role)) return;
      setSelectedBranchId(branchId);
      try {
        localStorage.setItem(STORAGE_KEY, branchId);
      } catch {
        /* ignore */
      }
    },
    [user],
  );

  // The branch the dashboards actually query: 'all' only for owner/admin.
  const activeBranchId = useMemo(() => {
    if (!user) return null;
    if (canAccessAllBranches(user.role)) return selectedBranchId ?? BRANCH_ALL;
    return user.branchId;
  }, [user, selectedBranchId]);

  const value = useMemo(
    () => ({
      activeBranchId,
      selectedBranchId,
      canSwitch: Boolean(user && canAccessAllBranches(user.role)),
      selectBranch,
      branchName:
        activeBranchId === BRANCH_ALL
          ? 'كل الفروع'
          : MOCK_BRANCHES.find((b) => b.id === activeBranchId)?.name ?? '',
    }),
    [activeBranchId, selectedBranchId, user, selectBranch],
  );

  return <BranchContext.Provider value={value}>{children}</BranchContext.Provider>;
}

export function useBranch() {
  const ctx = useContext(BranchContext);
  if (!ctx) throw new Error('useBranch must be used inside <BranchProvider>');
  return ctx;
}
