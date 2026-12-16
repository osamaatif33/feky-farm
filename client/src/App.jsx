import React from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './auth.jsx';
import { Layout } from './components/Layout.jsx';
import { Spinner } from './components/ui.jsx';
import Login from './pages/Login.jsx';
import Home from './pages/Home.jsx';
import Farms from './pages/Farms.jsx';
import FarmDetail from './pages/FarmDetail.jsx';
import Reports from './pages/Reports.jsx';
import ReportView from './pages/ReportView.jsx';
import Engineer from './pages/Engineer.jsx';
import Team from './pages/Team.jsx';
import Profile from './pages/Profile.jsx';
import Chat from './pages/Chat.jsx';

function Protected({ children }) {
  const { user, loading } = useAuth();
  const loc = useLocation();
  if (loading) return <Spinner />;
  if (!user) return <Navigate to="/login" state={{ from: loc.pathname }} replace />;
  return children;
}

export default function App() {
  const { user, loading } = useAuth();
  return (
    <Routes>
      <Route path="/login" element={loading ? <Spinner /> : user ? <Navigate to="/" replace /> : <Login />} />
      <Route element={<Protected><Layout /></Protected>}>
        <Route path="/" element={<Home />} />
        <Route path="/farms" element={<Farms />} />
        <Route path="/farms/:id" element={<FarmDetail />} />
        <Route path="/reports" element={<Reports />} />
        <Route path="/reports/owner" element={<ReportView kind="owner" />} />
        <Route path="/reports/farm/:id" element={<ReportView kind="farm" />} />
        <Route path="/reports/farm/:id/:section" element={<ReportView kind="section" />} />
        <Route path="/reports/engineer/:id" element={<ReportView kind="engineer" />} />
        <Route path="/chat" element={<Chat />} />
        <Route path="/chat/:peerId" element={<Chat />} />
        <Route path="/engineer" element={<Engineer />} />
        <Route path="/team" element={<Team />} />
        <Route path="/profile" element={<Profile />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
