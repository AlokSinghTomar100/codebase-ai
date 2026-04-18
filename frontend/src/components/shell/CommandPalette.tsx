import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import * as Dialog from '@radix-ui/react-dialog';
import { Command } from 'cmdk';
import {
  Search,
  Plus,
  FolderGit2,
  Home,
  Sparkles,
  CornerDownLeft,
} from 'lucide-react';
import { api, type Project } from '../../lib/api';
import { Kbd } from '../ui/Kbd';

export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [projects, setProjects] = useState<Project[]>([]);
  const nav = useNavigate();

  // ⌘K / Ctrl+K toggle
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((v) => !v);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Lazy-load projects the first time the palette opens
  useEffect(() => {
    if (!open || projects.length > 0) return;
    api
      .listProjects()
      .then((r) => setProjects(r.projects))
      .catch(() => undefined);
  }, [open]);

  function run(fn: () => void) {
    setOpen(false);
    setQuery('');
    setTimeout(fn, 0);
  }

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-bg-deep/70 backdrop-blur-sm data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:fade-in data-[state=closed]:fade-out" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed left-1/2 top-[18%] z-50 w-[92vw] max-w-[620px] -translate-x-1/2 rounded-xl border border-border bg-bg-elevated/95 backdrop-blur-xl shadow-hero overflow-hidden data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0 data-[state=open]:zoom-in-95 data-[state=closed]:zoom-out-95"
        >
          <Dialog.Title className="sr-only">Command palette</Dialog.Title>

          <Command shouldFilter label="Command Menu" className="w-full">
            <div className="flex items-center gap-2.5 px-4 border-b border-border-subtle">
              <Search className="w-4 h-4 text-text-dim shrink-0" />
              <Command.Input
                value={query}
                onValueChange={setQuery}
                placeholder="Search projects, jump to pages…"
                className="w-full bg-transparent py-3.5 text-[14px] outline-none placeholder:text-text-dim"
              />
              <Kbd>esc</Kbd>
            </div>

            <Command.List className="max-h-[420px] overflow-y-auto p-2">
              <Command.Empty className="px-3 py-8 text-center text-[13px] text-text-muted">
                No results for{' '}
                <span className="font-mono text-text">"{query}"</span>
              </Command.Empty>

              <Command.Group
                heading="Navigate"
                className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:pt-2 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:font-mono [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-widest [&_[cmdk-group-heading]]:text-text-dim"
              >
                <Item onSelect={() => run(() => nav('/'))} icon={<Home />}>
                  Landing page
                </Item>
                <Item
                  onSelect={() => run(() => nav('/projects'))}
                  icon={<FolderGit2 />}
                >
                  All projects
                </Item>
                <Item
                  onSelect={() => run(() => nav('/new'))}
                  icon={<Plus />}
                  shortcut="N"
                >
                  New project
                </Item>
              </Command.Group>

              {projects.length > 0 && (
                <Command.Group
                  heading="Recent projects"
                  className="mt-1 [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:pt-2 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:font-mono [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-widest [&_[cmdk-group-heading]]:text-text-dim"
                >
                  {projects.slice(0, 6).map((p) => (
                    <Item
                      key={p.id}
                      value={`project ${p.name} ${p.description ?? ''}`}
                      onSelect={() => run(() => nav(`/p/${p.id}`))}
                      icon={<Sparkles />}
                    >
                      <span className="truncate">{p.name}</span>
                      {p.description && (
                        <span className="text-text-dim text-[12px] truncate ml-auto pl-3 max-w-[40%]">
                          {p.description}
                        </span>
                      )}
                    </Item>
                  ))}
                </Command.Group>
              )}
            </Command.List>

            <div className="flex items-center justify-between gap-3 px-3 py-2 border-t border-border-subtle text-[11px] text-text-dim">
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1">
                  <Kbd>
                    <CornerDownLeft className="w-2.5 h-2.5" />
                  </Kbd>
                  open
                </span>
                <span className="inline-flex items-center gap-1">
                  <Kbd>↑</Kbd>
                  <Kbd>↓</Kbd>
                  navigate
                </span>
              </div>
              <span className="font-mono tracking-tight">codebase lens</span>
            </div>
          </Command>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Item({
  children,
  onSelect,
  icon,
  shortcut,
  value,
}: {
  children: React.ReactNode;
  onSelect: () => void;
  icon?: React.ReactNode;
  shortcut?: string;
  value?: string;
}) {
  return (
    <Command.Item
      value={value}
      onSelect={onSelect}
      className="flex items-center gap-2.5 px-2.5 py-2 rounded-md cursor-pointer text-[13.5px] text-text-muted data-[selected=true]:bg-brand/10 data-[selected=true]:text-text aria-selected:bg-brand/10 aria-selected:text-text transition-colors"
    >
      {icon && (
        <span className="inline-flex w-4 h-4 items-center justify-center text-text-dim [&_svg]:w-4 [&_svg]:h-4">
          {icon}
        </span>
      )}
      <span className="flex-1 flex items-center min-w-0">{children}</span>
      {shortcut && <Kbd>{shortcut}</Kbd>}
    </Command.Item>
  );
}
