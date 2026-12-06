interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string;
  /** "true" only in the hosted portfolio demo build. */
  readonly VITE_DEMO_MODE?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
