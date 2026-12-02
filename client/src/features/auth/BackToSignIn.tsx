import { BackLink } from '@/components/ui/link';

export function BackToSignIn({ state }: { state?: object }) {
  return (
    <div className="text-center">
      <BackLink to="/login" state={state}>
        Back to sign in
      </BackLink>
    </div>
  );
}
