import { Routes, Route, Navigate } from 'react-router-dom';
import { Layout } from './components/Layout';
import { ConsoleLayout } from './components/ConsoleLayout';
import PartnersPage from './pages/partners/PartnersPage';
import JobsPage from './pages/jobs/JobsPage';
import JobDetailPage from './pages/job-detail/JobDetailPage';
import SubmitJobPage from './pages/submit-job/SubmitJobPage';
import ConsoleLandingPage from './pages/console/ConsoleLandingPage';
import ConsoleJobsPage from './pages/console/ConsoleJobsPage';
import ConsoleJobDetailPage from './pages/console/ConsoleJobDetailPage';

export default function App() {
  return (
    <Routes>
      {/* Admin dashboard */}
      <Route element={<Layout />}>
        <Route index element={<Navigate to="/partners" replace />} />
        <Route path="/partners" element={<PartnersPage />} />
        <Route path="/jobs" element={<JobsPage />} />
        <Route path="/jobs/:id" element={<JobDetailPage />} />
        <Route path="/submit-job" element={<SubmitJobPage />} />
      </Route>

      {/* Partner Developer Console */}
      <Route path="/console" element={<ConsoleLandingPage />} />
      <Route path="/console" element={<ConsoleLayout />}>
        <Route path="jobs" element={<ConsoleJobsPage />} />
        <Route path="jobs/:id" element={<ConsoleJobDetailPage />} />
      </Route>
    </Routes>
  );
}
