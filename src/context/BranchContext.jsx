import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../hooks/useAuth.js';
import { canAccessAllBranches } from '../utils/permissions.js';
import { useBranches } from '../hooks/useBranches.js';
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
  // Real branches from the API (mock list when no backend is configured),
  // so a branch created or renamed in Admin shows up here without a deploy.
  const { branches } = useBranches();
  const [selectedBranchId, setSelectedBranchId] = useState(() => {
    if (!user || !canAccessAllBranches(user.role)) return user?.branchId ?? null;
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return saved; // validated against the loaded list below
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

  // A saved branch that no longer exists (deleted in Admin) falls back to all.
  useEffect(() => {
    if (!branches.length || !selectedBranchId || selectedBranchId === BRANCH_ALL) return;
    if (!branches.some((b) => b.id === selectedBranchId)) setSelectedBranchId(BRANCH_ALL);
  }, [branches, selectedBranchId]);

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
      branches,
      branchName:
        activeBranchId === BRANCH_ALL
          ? 'كل الفروع'
          : branches.find((b) => b.id === activeBranchId)?.name ??
            (user?.branchId === activeBranchId ? user.branchName ?? '' : ''),
    }),
    [activeBranchId, selectedBranchId, user, selectBranch, branches],
  );

  return <BranchContext.Provider value={value}>{children}</BranchContext.Provider>;
}

export function useBranch() {
  const ctx = useContext(BranchContext);
  if (!ctx) throw new Error('useBranch must be used inside <BranchProvider>');
  return ctx;
}
