// The CMS has editors (admin users) and API tokens, no visitors with accounts. The users-permissions plugin ships with
// public registration on (`POST /api/auth/local/register`), so boot turns it off, and a click in the admin settings
// cannot turn it back on for longer than a restart.
export type SettingsStore = {
  get: () => Promise<Record<string, unknown> | null | undefined>
  set: (value: Record<string, unknown>) => Promise<void>
}

export const closeRegistration = async (store: SettingsStore): Promise<boolean> => {
  const current = await store.get()
  if (!current || current.allow_register === false) return false
  await store.set({ ...current, allow_register: false })
  return true
}
