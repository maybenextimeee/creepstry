import {cp,mkdir,readFile,writeFile} from 'node:fs/promises'
import {sections} from './public/routes.mjs'
const local = process.argv.includes('--local')
const api = local ? '' : (process.env.API_ORIGIN || 'https://api.maybenextime.online')
if(!local && (!api||new URL(api).origin!==api||!api.startsWith('https://')))throw Error('Set API_ORIGIN to an HTTPS origin without a path')
await cp('public','dist',{recursive:true})
const html=await readFile('public/index.html','utf8')
const entry=html.replace('name="api" content=""','name="api" content="'+api+'"')
await writeFile('dist/index.html',entry)
for(const section of sections){
  await mkdir('dist/'+section,{recursive:true})
  await writeFile('dist/'+section+'/index.html',entry)
}
// GitHub Pages serves this entry point for dynamic match and hero URLs.
await writeFile('dist/404.html',entry)
