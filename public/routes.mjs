export const sections = ['overview','matches','analytics','heroes','profile','settings']

export function routePath(pathname, hash = '') {
  const path = (hash && hash !== '#auth-error' ? '/' + hash.slice(1) : pathname)
    .replace(/\/index\.html$/, '/').replace(/\/$/, '').replace(/^\/match\//, '/matches/')
  if (!path) return '/'
  if (sections.includes(path.slice(1)) && path.startsWith('/')) return path
  if (/^\/(matches|heroes)\/\d{1,12}$/.test(path)) return path
  return null
}

export function currentPage(path) {
  const [,section,id] = path.split('/')
  return [section === 'matches' && id ? 'match' : section || 'overview', id]
}
