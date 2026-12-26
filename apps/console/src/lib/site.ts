/** The public site's admin page, linked from the console header. Not `API_URL`: on the VPS that is the internal Caddy listener. */
export const SITE_ADMIN_URL =
  process.env.NODE_ENV === 'development' ? 'http://localhost:5173/admin' : 'https://carsua.app/admin'
