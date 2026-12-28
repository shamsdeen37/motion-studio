import {statSync,readdirSync,existsSync} from 'node:fs';
import {loadEnv} from 'vite';
const env={...loadEnv('production',process.cwd()),...process.env};
if(!env.VITE_TEMPLATE_API)throw Error('Set VITE_TEMPLATE_API to the HTTPS backend /api URL before deploying.');
const u=new URL(env.VITE_TEMPLATE_API);
if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash||!u.pathname.replace(/\/$/,'').endsWith('/api'))throw Error('Set an HTTPS API URL ending in /api');
if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(env.VITE_PRIVACY_EMAIL||''))throw Error('Set VITE_PRIVACY_EMAIL before deploying.');
if(!existsSync('dist/index.html')||!existsSync('dist/favicon.svg')||!existsSync('dist/_headers'))throw Error('Incomplete production build');
for(const item of readdirSync('dist',{recursive:true})){const f=statSync('dist/'+item);if(f.isFile()&&f.size>25*1024*1024)throw Error('Oversized Pages asset '+item);if(f.isFile()&&(/\.map$/i.test(item)||/(^|[\\/])templates([\\/]|$)/i.test(item)))throw Error('Private asset in public release '+item);}
console.log('Cloudflare release checks passed. Publish only dist/.');
