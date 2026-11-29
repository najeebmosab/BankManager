import { Download, Plus } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Breadcrumbs } from '@/layouts/Breadcrumbs';
import { PageHeader } from '@/layouts/PageHeader';
import { Demo } from '../Demo';

/* These examples add further level-1 headings; a real page has exactly one. */
export default function PageHeaderSection() {
  return (
    <>
      <Demo title="List page">
        <PageHeader
          title="Example records"
          subtitle="One primary action; the others are secondary."
          actions={
            <>
              <Button>
                <Download aria-hidden="true" />
                Export
              </Button>
              <Button variant="primary">
                <Plus aria-hidden="true" />
                Add record
              </Button>
            </>
          }
        />
      </Demo>
      <Demo title="Detail page with a long title">
        <PageHeader
          back={{ to: '/showcase/page-header', label: 'Example records' }}
          title="A synthetic record with a deliberately long title that wraps and is never truncated"
          badges={<Badge tone="success">Active</Badge>}
          subtitle="Back link, status badge, and subtitle."
          actions={<Button>Edit</Button>}
        />
      </Demo>
      <Demo title="Form page">
        <PageHeader title="Example settings" subtitle="Title and subtitle only." />
      </Demo>
      <Demo title="Breadcrumbs (from 768px)">
        <Breadcrumbs
          items={[
            { label: 'Example records', to: '/showcase/page-header' },
            { label: 'Synthetic record', to: '/showcase/page-header' },
            { label: 'Subview' },
          ]}
        />
      </Demo>
    </>
  );
}
