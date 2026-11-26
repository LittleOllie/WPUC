import { Route, Routes } from 'react-router-dom';
import { CollectionsPage } from './pages/admin/CollectionsPage.tsx';
import { FounderAdminPage } from './pages/admin/FounderAdminPage.tsx';

export function App() {
  return (
    <Routes>
      <Route path="/" element={<FounderAdminPage />} />
      <Route path="/collections" element={<CollectionsPage />} />
      <Route path="/chapter/:chapter" element={<FounderAdminPage />} />
    </Routes>
  );
}