// Avatars for the photo picker and the random placeholder photo shown until the user uploads their own: drop 3:4
// .jpg / .jpeg / .png / .webp files into this folder, they are listed automatically (sorted by file name). An empty
// folder hides the avatar row and the placeholder. Keep to non-sexual, non-copyrighted, non-real-person pictures.
const files = import.meta.glob<string>('./*.{jpg,jpeg,png,webp}', { eager: true, query: '?url', import: 'default' })

export type Avatar = { id: string; src: string }

export const AVATARS: readonly Avatar[] = Object.entries(files)
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([path, src]) => ({ id: path.replace(/^\.\//, ''), src }))
