/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_LABS_ORIGIN?: string;
  readonly VITE_CHAPTERS_PREVIEW?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}