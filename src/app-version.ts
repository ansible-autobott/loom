// The version the About screen shows, fixed at build time by vite.config.ts. `make package` sets LOOM_VERSION to the
// release tag without its leading v; any other build shows the package.json version.
export function appVersion(env: Record<string, string | undefined>, fallback: string): string {
    return env.LOOM_VERSION || fallback
}
