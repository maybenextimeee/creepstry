// Keep the preview independent of any production domain configuration.
const url = 'http://localhost:4173'
Object.assign(process.env, {
  PORT: '4173', HOST: '127.0.0.1', API_ORIGIN: url, SITE_URL: url + '/', LOCAL_PREVIEW: '1'
})
const { server } = await import('./server.mjs')
const ready = () => console.log('Creepstry ready ' + url)
server.once('listening', ready)
server.once('error', async error => {
  if (error.code !== 'EADDRINUSE') throw error
  // F5 can reuse a preview started from a terminal.
  const response = await fetch(url, {redirect:'error', signal:AbortSignal.timeout(3000)})
  if (!response.ok || !(await response.text()).includes('<title>Creepstry ·')) throw error
  ready()
})
