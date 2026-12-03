import { Lock } from 'lucide-react';
import { Badge } from '@/components/ui/badge';

/** The protected role: icon plus text, never colour alone. */
export function ProtectedBadge() {
  return (
    <Badge tone="primary" icon={Lock}>
      Protected
    </Badge>
  );
}
