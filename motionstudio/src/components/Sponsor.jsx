// Optional first-party text placement. No third-party scripts, pixels or cookies.
export function AdSlot({label}){
 if(!['Home gallery','Template gallery'].includes(label))return null;
 const title=import.meta.env.VITE_SPONSOR_NAME?.trim(), link=import.meta.env.VITE_SPONSOR_URL?.trim();
 if(!title||!link)return null;
 let url;
 try {url=new URL(link)} catch{return null}
 if(url.protocol!=='https:'||url.username||url.password)return null;
 return <aside className="em-sponsor" aria-label="Advertisement">
   <small>Advertisement</small><strong>{title.slice(0,90)}</strong>
   <a className="btn ghost sm" href={url.href} rel="sponsored noopener noreferrer" target="_blank">Visit sponsor ↗</a>
 </aside>
}
