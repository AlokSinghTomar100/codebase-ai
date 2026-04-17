import { Routes, Route, Link, useLocation } from 'react-router-dom';
import HomePage from './pages/HomePage';
import NewProjectPage from './pages/NewProjectPage';
import ProjectPage from './pages/ProjectPage';

export default function App() {
  const loc = useLocation();
  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-border bg-bg-elevated/80 backdrop-blur sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-6 h-14 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2 font-semibold">
            <span className="inline-block w-2 h-2 rounded-full bg-accent" />
            <span>Codebase Lens</span>
            <span className="text-text-dim text-xs font-normal">/ RAG over your code</span>
          </Link>
          {loc.pathname !== '/new' && (
            <Link
              to="/new"
              className="text-sm px-3 py-1.5 rounded-md bg-accent/15 border border-accent/30 text-accent hover:bg-accent/25 transition"
            >
              + New project
            </Link>
          )}
        </div>
      </header>
      <main className="flex-1">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/new" element={<NewProjectPage />} />
          <Route path="/p/:id" element={<ProjectPage />} />
        </Routes>
      </main>
    </div>
  );
}
