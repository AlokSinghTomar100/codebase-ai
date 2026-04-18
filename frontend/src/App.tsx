import { Routes, Route, Link, useLocation } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import LandingPage from './pages/LandingPage';
import HomePage from './pages/HomePage';
import NewProjectPage from './pages/NewProjectPage';
import ProjectPage from './pages/ProjectPage';
import NotFound from './pages/NotFound';
import Gallery from './pages/_Gallery';
import { ToastProvider } from './components/ui/Toast';
import { BrandMark } from './components/ui/BrandMark';
import { Button } from './components/ui/Button';
import { Kbd } from './components/ui/Kbd';
import { ErrorBoundary } from './components/ErrorBoundary';
import { CommandPalette } from './components/shell/CommandPalette';
import SplashScreen from './components/SplashScreen';
import { fadeUp } from './lib/motion';

function AppShell() {
  const loc = useLocation();
  const isLanding = loc.pathname === '/';
  const reduced = useReducedMotion();

  return (
    <div className="min-h-screen flex flex-col">
      {!isLanding && (
        <header className="sticky top-0 z-40 bg-bg-deep/80 backdrop-blur-xl border-b border-border-subtle">
          <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
            <Link to="/" className="flex items-center gap-2.5">
              <BrandMark className="w-5 h-5 text-brand" />
              <span className="font-semibold text-[17px] tracking-tight">Codebase Lens</span>
            </Link>
            <nav className="hidden md:flex items-center gap-9 text-[14px] text-text-muted">
              <Link to="/projects" className="hover:text-text transition">Projects</Link>
              <Link to="/new" className="hover:text-text transition">New</Link>
              <a href="/#platform" className="hover:text-text transition">Platform</a>
            </nav>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  window.dispatchEvent(
                    new KeyboardEvent('keydown', { key: 'k', metaKey: true })
                  );
                }}
                className="hidden md:inline-flex items-center gap-1.5 px-2.5 h-8 rounded-md border border-border-subtle bg-bg-elevated/60 text-text-muted hover:text-text hover:border-brand/40 text-[12px] transition-colors"
                title="Open command palette"
              >
                <span className="font-mono">Search</span>
                <span className="inline-flex gap-0.5">
                  <Kbd>⌘</Kbd>
                  <Kbd>K</Kbd>
                </span>
              </button>
              {loc.pathname !== '/new' && (
                <Link to="/new">
                  <Button variant="primary" size="sm">+ New project</Button>
                </Link>
              )}
            </div>
          </div>
        </header>
      )}
      <main className="flex-1">
        <AnimatePresence mode="wait">
          <motion.div
            key={loc.pathname}
            initial={reduced ? false : 'initial'}
            animate="animate"
            exit="exit"
            variants={reduced ? undefined : fadeUp}
          >
            <Routes location={loc}>
              <Route path="/" element={<LandingPage />} />
              <Route path="/projects" element={<HomePage />} />
              <Route path="/new" element={<NewProjectPage />} />
              <Route path="/p/:id" element={<ProjectPage />} />
              {import.meta.env.DEV && <Route path="/_gallery" element={<Gallery />} />}
              <Route path="*" element={<NotFound />} />
            </Routes>
          </motion.div>
        </AnimatePresence>
      </main>
      <CommandPalette />
      <ToastProvider />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <SplashScreen />
      <AppShell />
    </ErrorBoundary>
  );
}
