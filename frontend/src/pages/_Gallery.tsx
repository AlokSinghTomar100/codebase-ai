import { Search, Plus, Sparkles, Trash2, Check } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Input, Textarea } from '../components/ui/Input';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { IconButton } from '../components/ui/IconButton';
import { Tooltip } from '../components/ui/Tooltip';
import { Skeleton } from '../components/ui/Skeleton';
import { Kbd } from '../components/ui/Kbd';
import { SectionHeader } from '../components/ui/SectionHeader';
import { BrandMark } from '../components/ui/BrandMark';
import { toast } from '../components/ui/Toast';

function Row({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="py-8 border-b border-line">
      <h3 className="text-[12px] font-mono tracking-widest uppercase text-text-dim mb-4">{title}</h3>
      <div className="flex flex-wrap gap-3 items-center">{children}</div>
    </section>
  );
}

export default function Gallery() {
  return (
    <div className="max-w-5xl mx-auto px-6 py-12">
      <SectionHeader
        eyebrow="Dev only"
        title={<>Component <em className="font-serif italic">gallery</em></>}
        description="Visual regression surface for every ui/* primitive."
        action={<Button variant="primary" iconLeft={<Plus />}>New</Button>}
      />

      <Row title="Brand mark">
        <BrandMark className="w-6 h-6 text-brand" />
        <BrandMark className="w-10 h-10 text-text" />
      </Row>

      <Row title="Buttons">
        <Button variant="primary">Primary</Button>
        <Button variant="secondary">Secondary</Button>
        <Button variant="ghost">Ghost</Button>
        <Button variant="link">Link</Button>
        <Button variant="danger">Danger</Button>
        <Button size="sm">Small</Button>
        <Button size="lg">Large</Button>
        <Button loading>Loading</Button>
        <Button iconLeft={<Search />}>Search</Button>
        <Button iconRight={<Sparkles />}>Sparkle</Button>
      </Row>

      <Row title="Inputs">
        <Input placeholder="Plain input" />
        <Input placeholder="With icon" leadingIcon={<Search />} />
        <Input placeholder="Error" error />
        <Textarea placeholder="Textarea" rows={3} />
      </Row>

      <Row title="Cards">
        <Card elevation={0} className="p-4 w-48">Elevation 0</Card>
        <Card elevation={1} className="p-4 w-48">Elevation 1</Card>
        <Card elevation={2} className="p-4 w-48">Elevation 2</Card>
        <Card elevation={3} hover className="p-4 w-48">Hover</Card>
      </Row>

      <Row title="Badges">
        <Badge tone="brand">Brand</Badge>
        <Badge tone="emerald" dot>Ready</Badge>
        <Badge tone="amber" dot>Indexing</Badge>
        <Badge tone="sky">Info</Badge>
        <Badge tone="red" dot>Error</Badge>
        <Badge tone="neutral" icon={<Check />}>Done</Badge>
      </Row>

      <Row title="Icon buttons">
        <IconButton label="Search" size="sm"><Search /></IconButton>
        <IconButton label="Search" size="md"><Search /></IconButton>
        <IconButton label="Search" size="lg" tone="brand"><Sparkles /></IconButton>
        <IconButton label="Delete" tone="danger"><Trash2 /></IconButton>
      </Row>

      <Row title="Tooltip">
        <Tooltip content="Hello from a tooltip">
          <Button variant="secondary">Hover me</Button>
        </Tooltip>
      </Row>

      <Row title="Skeleton">
        <Skeleton className="w-32 h-4" />
        <Skeleton className="w-24 h-24" rounded="lg" />
        <Skeleton className="w-10 h-10" rounded="full" />
      </Row>

      <Row title="Kbd">
        <Kbd>⌘</Kbd><Kbd>K</Kbd><span className="text-text-muted text-[13px]">to search</span>
      </Row>

      <Row title="Toast">
        <Button variant="secondary" onClick={() => toast.success('Project created')}>Success</Button>
        <Button variant="secondary" onClick={() => toast.error('Something broke')}>Error</Button>
        <Button variant="secondary" onClick={() => toast('Default toast')}>Default</Button>
      </Row>
    </div>
  );
}
