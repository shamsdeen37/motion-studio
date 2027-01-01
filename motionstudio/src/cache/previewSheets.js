// Independent of projects and recovery data. Only public, versioned catalog URLs qualify.
const WEEK=7*86400000, LIMIT=24;
let opening, validUntil=0;
let allowed=new Set();
function open(){
 return opening??=new Promise((resolve,reject)=>{
  const req=indexedDB.open('editminute-previews',1);
  req.onupgradeneeded=()=>req.result.createObjectStore('sheets').createIndex('saved','saved');
  req.onerror=req.onblocked=()=>reject(Error('Preview storage unavailable'));
  req.onsuccess=()=>{
   const db=req.result;
   db.onversionchange=()=>{db.close();opening=null};
   resolve(db);
  };
 });
}
async function run(mode,action){
 try{
  const db=await open();
  return await new Promise(resolve=>{
   const tx=db.transaction('sheets',mode);
   tx.onerror=tx.onabort=()=>resolve();
   const req=action(tx.objectStore('sheets'));
   tx.oncomplete=()=>resolve(req?.result);
  });
 }catch{return undefined}
}
export function previewURL(api,t,compact){
 return api+'/templates/'+encodeURIComponent(t.id)+'/preview.jpg?rev=2&v='+encodeURIComponent(t.v??0)+(compact?'&size=compact':'');
}
export function canReuse(url){
 return Date.now()<validUntil&&allowed.has(url);
}
export function syncSheets(api,manifest,ttl){
 allowed=new Set();
 validUntil=0;
 if(!manifest||manifest.stale||!api)return;
 validUntil=Number(manifest.checkedAt)+ttl;
 for(const t of manifest.items){
  if(!Number.isSafeInteger(t.v)||t.v<=0||t.status!=='approved')continue;
  allowed.add(previewURL(api,t,false));
  allowed.add(previewURL(api,t,true));
 }
 const snapshot=allowed;
 void run('readwrite',store=>trim(store,snapshot));
}
// Oldest first. Key-only cursors never materialize the JPEGs during cleanup.
function trim(store,prune=null){
 const req=store.index('saved').openKeyCursor(null,'prev');
 let count=0;
 req.onsuccess=()=>{
  const cursor=req.result;
  if(!cursor)return;
  if((prune&&!prune.has(cursor.primaryKey))||(cursor.key!==0&&(Date.now()-cursor.key>=WEEK||++count>LIMIT)))
   store.delete(cursor.primaryKey);
  cursor.continue();
 };
}
export const forgetSheet=url=>run('readwrite',s=>s.delete(url));
export async function readSheet(url){
 let timer;
 const row=await Promise.race([run('readonly',s=>s.get(url)),new Promise(r=>{timer=setTimeout(r,80)})]);
 clearTimeout(timer);
 if(!row||!canReuse(url))return;
 if((row.saved===0||Date.now()-row.saved<WEEK)&&row.jpeg?.type==='image/jpeg'&&row.jpeg.size>0&&row.jpeg.size<=900000)return row.jpeg;
 void forgetSheet(url);
}
export function saveSheet(url,jpeg){
 if(!canReuse(url)||jpeg.type!=='image/jpeg'||!jpeg.size||jpeg.size>900000)return;
 return run('readwrite',s=>{
  if(!canReuse(url))return;
  const old=s.index('saved').getAllKeys(0);
  old.onsuccess=()=>{if(canReuse(url)&&!old.result.includes(url)){s.put({saved:Date.now(),jpeg},url);trim(s)}};
 });
}

// saved=0 marks a device pin. Publication and revision checks still apply.
export async function pinned(url){
 return (await run('readonly',s=>s.index('saved').getAllKeys(0)))?.includes(url)??false;
}
export async function pinSheet(url){
 if(!canReuse(url))throw Error('Refresh Published to check the latest version.');
 let jpeg=await readSheet(url);
 if(!jpeg){
  const r=await fetch(url,{credentials:'omit',redirect:'error',signal:AbortSignal.timeout(45000)});
  if(r.status!==200||r.headers.get('X-Preview-Revision')!==new URL(url).searchParams.get('v')||
   /no-store/i.test(r.headers.get('Cache-Control')||''))throw Error('Preview unavailable or updated. Refresh and retry.');
  jpeg=await r.blob();
 }
 if(jpeg.type!=='image/jpeg'||!jpeg.size||jpeg.size>900000||!canReuse(url))throw Error('Preview cannot be stored.');
 const key=await run('readwrite',s=>canReuse(url)?s.put({saved:0,jpeg},url):null);
 if(key!==url)throw Error('Check storage space or refresh Published.');
}
