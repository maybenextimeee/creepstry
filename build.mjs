import {cp,readFile,writeFile} from 'node:fs/promises'
const local = process.argv.includes('--local')
const api = local ? '' : (process.env.API_ORIGIN || 'https://api.maybenextime.online')
if(!local && (!api||new URL(api).origin!==api||!api.startsWith('https://')))throw Error('Set API_ORIGIN to an HTTPS origin without a path')
await cp('public','dist',{recursive:true})
const html=await readFile('public/index.html','utf8')
await writeFile('dist/index.html',html.replace('name="api" content=""','name="api" content="'+api+'"'))
