/// <reference types="vite/client" />

declare const __APP_VERSION__: string;

interface ImportMetaEnv {
    readonly VITE_TURNSTILE_SITE_KEY: string;
    readonly VITE_GIPHY_API_KEY: string;
    // adicione outras se precisar...
}

interface ImportMeta {
    readonly env: ImportMetaEnv;
}
