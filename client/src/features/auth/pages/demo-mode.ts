/** True only in the hosted portfolio demo build (`VITE_DEMO_MODE=true`). */
export const isDemoBuild = () => import.meta.env.VITE_DEMO_MODE === 'true';
