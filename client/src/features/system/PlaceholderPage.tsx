import { Construction } from 'lucide-react';
import { EmptyState } from '@/components/feedback/EmptyState';
import { Card } from '@/components/ui/card';
import { PageHeader, type PageHeaderProps } from '@/layouts/PageHeader';

export interface PlaceholderPageProps {
  title: string;
  back?: PageHeaderProps['back'];
  description?: string;
}

/** Stands in for a page of a later stage. It shows no business content or data. */
export function PlaceholderPage({
  title,
  back,
  description = 'This page will be added in a later stage.',
}: PlaceholderPageProps) {
  return (
    <>
      <PageHeader title={title} {...(back ? { back } : {})} />
      <Card>
        <EmptyState icon={Construction} title="Not available yet" description={description} />
      </Card>
    </>
  );
}
