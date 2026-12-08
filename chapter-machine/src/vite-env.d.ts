/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_CHAPTER_MACHINE_PREVIEW?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}