import { PERMISSIONS_FIXTURE, SESSION_FIXTURE } from './session-fixture';
import { ShellFrame } from './ShellFrame';

export function AppShell() {
  return <ShellFrame session={SESSION_FIXTURE} permissions={PERMISSIONS_FIXTURE} />;
}
