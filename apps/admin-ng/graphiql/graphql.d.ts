// esbuild `text` loader (build.mjs): the SDL arrives as a string.
declare module '*.graphql' {
  const sdl: string
  export default sdl
}

// Side-effect stylesheet imports (esbuild bundles them next to main.js).
declare module '*.css'
