import {useEffect,useState} from 'react';
import {call} from './adminApi';
export function Audience({range}){
 const [data,set]=useState(null);
 useEffect(()=>{
  let active=true;
  call('/admin/audience?days='+range).then(d=>{if(active)set(d)}).catch(()=>{if(active)set(false)});
  return ()=>{active=false};
 },[range]);
 return <section className="chart"><h3>Website · opted-in activity (UTC)</h3>
 {data===false?<p>Site counts unavailable. Check the backend deployment.</p>:!data?<p>Loading site counts…</p>:<>
 <div className="stats-row" style={{flexWrap:'wrap'}}>
 {Object.entries({browsers:'Unique browsers',loads:'Site loads',home:'Homepage loads',video:'Video exports',photo:'Photo exports'}).map(([key,label])=>
 <div key={key}><strong>{Number(data[key]).toLocaleString()}</strong>{label}</div>)}</div>
 <p>Referring sites · Google {data.google} · Instagram {data.instagram} · Other or unknown {data.loads-data.google-data.instagram}</p>
 <p className="adm-muted">Includes reloads. Internal navigation is excluded. Referrers may be missing. Exports count generated files. Counts begin after opt-in.</p></>}
 </section>
}
