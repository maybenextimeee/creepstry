import { DurableObject } from 'cloudflare:workers'
import { createApi } from './api.mjs'

// The login callback and subsequent requests may arrive in different regions.
// One SQLite-backed object owns the sessions and the upstream request budget.
export class CreepstryApi extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env)
    const sql = ctx.storage.sql
    sql.exec('CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, payload TEXT NOT NULL, expires INTEGER NOT NULL)')
    sql.exec('CREATE INDEX IF NOT EXISTS session_expiry ON sessions(expires)')
    const sessions = {
      get(id) {
        const [row] = sql.exec('SELECT payload FROM sessions WHERE id = ?', id).toArray()
        return row && JSON.parse(row.payload)
      },
      set(id, session) {
        sql.exec('INSERT INTO sessions VALUES (?, ?, ?)', id, JSON.stringify(session), session.end)
        if (!this.nextCleanup || Date.now() >= this.nextCleanup) {
          sql.exec('DELETE FROM sessions WHERE expires <= ?', Date.now())
          this.nextCleanup = Date.now() + 60000
        }
      },
      delete(id) { sql.exec('DELETE FROM sessions WHERE id = ?', id) }
    }
    this.handle = createApi(env, sessions)
  }

  fetch(request) {
    return this.handle(request, request.headers.get('CF-Connecting-IP') || 'local')
  }
}

export default {
  fetch(request, env) {
    const url = new URL(request.url)
    if (!url.pathname.startsWith('/api/')) return new Response(null, {status:404})
    return env.API.getByName('creepstry-v1').fetch(request)
  }
}
