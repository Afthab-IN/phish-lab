import { lazy, Suspense, type ReactNode } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Shell } from './components/Shell';
import { ProgramProvider } from './lib/ProgramContext';
import { useProgramStatus } from './lib/program-store';
import { Overview } from './pages/Overview';

const Campaigns = lazy(() => import('./pages/Campaigns'));
const CampaignNew = lazy(() => import('./pages/CampaignNew'));
const CampaignDetail = lazy(() => import('./pages/CampaignDetail'));
const Lures = lazy(() => import('./pages/Lures'));
const Analytics = lazy(() => import('./pages/Analytics'));
const Training = lazy(() => import('./pages/Training'));
const Lesson = lazy(() => import('./pages/Lesson'));
const CertificatePage = lazy(() => import('./pages/CertificatePage'));
const Verify = lazy(() => import('./pages/Verify'));
const TryIt = lazy(() => import('./pages/TryIt'));
const Ethics = lazy(() => import('./pages/Ethics'));
const Report = lazy(() => import('./pages/Report'));
const NotFound = lazy(() => import('./pages/NotFound'));

export function PageSkeleton() {
  return (
    <div className="skeleton" role="status" aria-live="polite">
      <span className="sr-only">Loading</span>
      <div className="skeleton__title" />
      <div className="skeleton__row">
        <div className="skeleton__block" />
        <div className="skeleton__block" />
        <div className="skeleton__block" />
      </div>
      <div className="skeleton__wide" />
    </div>
  );
}

/** Waits for IndexedDB to seed, and shows a real error if storage is unavailable. */
function Ready({ children }: { children: ReactNode }) {
  const status = useProgramStatus();
  if (status.kind === 'loading') return <PageSkeleton />;
  if (status.kind === 'error') {
    return (
      <div className="sheet sheet--pink error-state" role="alert">
        <h2>Browser storage is not available</h2>
        <p>
          Phish Lab keeps its demo data in this browser (IndexedDB). It could not be opened, which usually
          means private browsing or a storage setting is blocking it.
        </p>
        <p className="mono small">{status.message}</p>
      </div>
    );
  }
  return <Suspense fallback={<PageSkeleton />}>{children}</Suspense>;
}

function inShell(node: ReactNode) {
  return (
    <Shell>
      <Ready>{node}</Ready>
    </Shell>
  );
}

export function App() {
  return (
    <ProgramProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={inShell(<Overview />)} />
          <Route path="/campaigns" element={inShell(<Campaigns />)} />
          <Route path="/campaigns/new" element={inShell(<CampaignNew />)} />
          <Route path="/campaigns/:id" element={inShell(<CampaignDetail />)} />
          <Route path="/lures" element={inShell(<Lures />)} />
          <Route path="/lures/:id" element={inShell(<Lures />)} />
          <Route path="/analytics" element={inShell(<Analytics />)} />
          <Route path="/training" element={inShell(<Training />)} />
          <Route path="/training/lesson" element={inShell(<Lesson />)} />
          <Route path="/try" element={inShell(<TryIt />)} />
          <Route path="/ethics" element={inShell(<Ethics />)} />
          <Route path="/report" element={inShell(<Report />)} />
          <Route
            path="/certificate/:id"
            element={
              <Ready>
                <CertificatePage />
              </Ready>
            }
          />
          <Route
            path="/verify"
            element={
              <Ready>
                <Verify />
              </Ready>
            }
          />
          <Route
            path="/verify/:id"
            element={
              <Ready>
                <Verify />
              </Ready>
            }
          />
          <Route path="*" element={inShell(<NotFound />)} />
        </Routes>
      </BrowserRouter>
    </ProgramProvider>
  );
}
