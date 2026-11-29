import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { useLandingPath } from '@/layouts/navigation';

/** The action of a system page: the first page the person may open. */
export function HomeLink() {
  const landing = useLandingPath();
  return (
    <Button asChild variant="primary">
      <Link to={landing}>Go to your home page</Link>
    </Button>
  );
}
