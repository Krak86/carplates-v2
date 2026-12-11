// Test avatars for the photo picker: drop .jpg / .jpeg / .png / .webp files into this folder, they are listed
// automatically (sorted by file name). An empty folder just hides the avatar row.
const files = import.meta.glob<string>('./*.{jpg,jpeg,png,webp}', { eager: true, query: '?url', import: 'default' })

export type Avatar = { id: string; src: string }

export const AVATARS: readonly Avatar[] = Object.entries(files)
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([path, src]) => ({ id: path.replace(/^\.\//, ''), src }))
