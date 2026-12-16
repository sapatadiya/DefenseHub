/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SERVERS?: string;
  readonly VITE_ALLOWED_ROLES?: string;
  readonly VITE_REQUEST_TIMEOUT_MS?: string;
  readonly VITE_USE_PROXY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
