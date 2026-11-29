import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Demo } from '../Demo';

const VARIANTS = ['primary', 'secondary', 'ghost', 'destructive'] as const;

export default function ButtonsSection() {
  return (
    <>
      <Demo title="Variants">
        {(['md', 'sm'] as const).map((size) => (
          <div key={size} className="flex flex-wrap items-center gap-2">
            {VARIANTS.map((variant) => (
              <Button key={variant} variant={variant} size={size}>
                {variant === 'destructive' ? <Trash2 aria-hidden="true" /> : null}
                {variant.charAt(0).toUpperCase() + variant.slice(1)}
              </Button>
            ))}
          </div>
        ))}
      </Demo>
      <Demo title="States">
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary">
            <Plus aria-hidden="true" />
            Open account
          </Button>
          <Button variant="primary" disabled>
            Disabled
          </Button>
          <Button variant="primary" loading loadingText="Saving…">
            Save
          </Button>
        </div>
        <Button variant="primary" block>
          Full width
        </Button>
      </Demo>
    </>
  );
}
