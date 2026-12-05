import { ChevronDown, MapPin } from 'lucide-react';
import { useBranch } from '../../context/BranchContext.jsx';
import { MOCK_BRANCHES } from '../../services/mockData.js';
import { BRANCH_ALL } from '../../services/mockDashboardData.js';

export function BranchSelector() {
  const { activeBranchId, canSwitch, selectBranch } = useBranch();

  if (!canSwitch) {
    return (
      <span className="branch-chip" title="فرعك الحالي">
        <MapPin size={16} aria-hidden />
        {MOCK_BRANCHES.find((b) => b.id === activeBranchId)?.name ?? ''}
      </span>
    );
  }

  return (
    <label className="branch-select">
      <MapPin size={16} aria-hidden />
      <span className="sr-only">اختر الفرع</span>
      <select value={activeBranchId ?? BRANCH_ALL} onChange={(e) => selectBranch(e.target.value)} aria-label="اختر الفرع">
        <option value={BRANCH_ALL}>كل الفروع</option>
        {MOCK_BRANCHES.map((b) => (
          <option key={b.id} value={b.id}>
            {b.name}
          </option>
        ))}
      </select>
      <ChevronDown size={16} aria-hidden />
    </label>
  );
}
