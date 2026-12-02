import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { useLandingPath } from '@/layouts/navigation';

/** The action of a system page: the first page the person may open, or `to`. */
export function HomeLink({ to }: { to?: string | undefined }) {
  const landing = useLandingPath();
  return (
    <Button asChild variant="primary">
      <Link to={to ?? landing}>Go to your home page</Link>
    </Button>
  );
}
