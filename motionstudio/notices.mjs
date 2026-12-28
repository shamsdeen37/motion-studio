import fs from 'node:fs';
const lock=JSON.parse(fs.readFileSync('package-lock.json'));
const out=['MotionStudio third-party notices. This list covers installed npm packages. Downloadable model and media licenses must be reviewed separately.'];
for(const [dir,p] of Object.entries(lock.packages)){
 if(!dir||!fs.existsSync(dir))continue;
 const name=dir.split('node_modules/').at(-1);
 out.push(name+' '+p.version+' '+(p.license||'See upstream license'));
 for(const file of fs.readdirSync(dir).filter(f=>/^(license|licence|copying|notice)(\.txt|\.md)?$/i.test(f))){
 const path=dir+'/'+file;
 if(fs.statSync(path).isFile())out.push(fs.readFileSync(path,'utf8'));
 }
}
fs.writeFileSync('public/notices.txt',out.join('\n\n'));
