import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { BranchProvider } from '../context/BranchContext.jsx';
import { Sidebar } from '../components/layout/Sidebar.jsx';
import { TopBar } from '../components/layout/TopBar.jsx';
import { BottomNav } from '../components/layout/BottomNav.jsx';
import { QuickActionsSheet } from '../components/layout/QuickActionsSheet.jsx';

/**
 * App shell (Phase 2): green sidebar on desktop, top bar with search /
 * branch selector / notifications / profile, bottom nav + quick-actions
 * sheet on mobile. Every page inside renders in <main>.
 */
export function AppLayout() {
  const [quickOpen, setQuickOpen] = useState(false);

  return (
    <BranchProvider>
      <div className="app-shell">
        <Sidebar />
        <div className="app-main">
          <TopBar />
          <main className="app-content">
            <Outlet />
          </main>
        </div>
        <BottomNav onQuickAction={() => setQuickOpen(true)} />
        <QuickActionsSheet open={quickOpen} onClose={() => setQuickOpen(false)} />
      </div>
    </BranchProvider>
  );
}
