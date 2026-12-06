/**
 * Progressive Auth adapter contract (reserved for Phase 4 Open-Core optional cloud).
 *
 * Guardrail: Authentication is strictly opt-in and never blocks launching or using
 * Frameiea Studio in local-first mode.
 */
export type AuthProvider = 'google' | 'github' | 'magic_link' | 'passkey'

export interface AuthSession {
  uid: string
  email?: string
  displayName?: string
  avatarUrl?: string
  provider: AuthProvider
}

export interface LocalMigrationSummary {
  migrated: number
  skipped: number
  failed: number
}

export interface AuthAdapter {
  getSession(): Promise<AuthSession | null>
  onSessionChange(listener: (session: AuthSession | null) => void): () => void
  signIn(provider: AuthProvider, options?: { email?: string }): Promise<AuthSession>
  signOut(): Promise<void>
  /** Non-destructively copy local IndexedDB projects into the signed-in cloud workspace (local copies remain intact). */
  migrateLocalProjects(projectIds: string[]): Promise<LocalMigrationSummary>
}
