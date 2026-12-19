// The public API is read-only: the `public` role may only `find` / `findOne` published content of these types.
// Every other `api::*` grant on that role is removed on boot, so a click in the admin UI cannot widen it. The routes
// themselves only exist for find/findOne (src/api/*/routes), this is the second lock.
export const PUBLIC_TYPES = ['article', 'data-story', 'landing-block', 'faq'] as const;
export const PUBLIC_ACTIONS = ['find', 'findOne'] as const;

export type PublicType = (typeof PUBLIC_TYPES)[number];

export const publicActionsFor = (type: PublicType): string[] => PUBLIC_ACTIONS.map((action) => `api::${type}.${type}.${action}`);

export const WANTED_PUBLIC_ACTIONS: readonly string[] = PUBLIC_TYPES.flatMap(publicActionsFor);

export type PermissionStore = {
  list: () => Promise<{ id: number | string; action: string }[]>;
  add: (action: string) => Promise<void>;
  remove: (id: number | string) => Promise<void>;
};

export const syncPublicPermissions = async (store: PermissionStore): Promise<{ added: string[]; removed: string[] }> => {
  const current = await store.list();
  const have = new Set(current.map((p) => p.action));
  const added: string[] = [];
  const removed: string[] = [];
  for (const action of WANTED_PUBLIC_ACTIONS) {
    if (have.has(action)) continue;
    await store.add(action);
    added.push(action);
  }
  for (const permission of current) {
    if (!permission.action.startsWith('api::') || WANTED_PUBLIC_ACTIONS.includes(permission.action)) continue;
    await store.remove(permission.id);
    removed.push(permission.action);
  }
  return { added, removed };
};
