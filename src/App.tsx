/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AdminDashboard } from './pages/AdminDashboard';
import { CustomerOrderPage } from './pages/CustomerOrderPage';

function isAdminRoute(): boolean {
  const path = window.location.pathname.toLowerCase();
  const hash = window.location.hash.toLowerCase();
  const params = new URLSearchParams(window.location.search);

  return (
    path === '/admin' ||
    path.startsWith('/admin/') ||
    hash === '#/admin' ||
    hash.startsWith('#/admin/') ||
    params.get('portal') === 'admin'
  );
}

export default function App() {
  const [adminMode, setAdminMode] = useState<boolean>(() => isAdminRoute());

  useEffect(() => {
    const syncRoute = () => setAdminMode(isAdminRoute());
    window.addEventListener('popstate', syncRoute);
    window.addEventListener('hashchange', syncRoute);
    return () => {
      window.removeEventListener('popstate', syncRoute);
      window.removeEventListener('hashchange', syncRoute);
    };
  }, []);

  return (
    <ErrorBoundary>
      {adminMode ? <AdminDashboard /> : <CustomerOrderPage />}
    </ErrorBoundary>
  );
}
