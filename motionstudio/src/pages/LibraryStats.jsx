import {reelOf} from '../editor/EntryGate';

export function trendingIds(items, tax={}) {
    const live=items.filter(t=>t.status==='approved').sort((a,b)=>Number(!!b.featured)-Number(!!a.featured)||String(b.added).localeCompare(String(a.added))||a.id.localeCompare(b.id));
    const byId=new Map(live.map(t=>[t.id,t]));
    const rows=Array.isArray(tax.homeRows)&&tax.homeRows.length?tax.homeRows:[{source:'trending',ids:tax.trending}];
    const ids=new Set();
    for(const row of rows){
        if(!row || String(row.source||'trending').split(':')[0]!=='trending')continue;
        const ordered=[...live];
        if(row.order==='new')ordered.sort((a,b)=>String(b.added).localeCompare(String(a.added)));
        if(row.order==='az')ordered.sort((a,b)=>a.name.localeCompare(b.name));
        const manual=Array.isArray(row.ids)?row.ids.filter(id=>byId.has(id)):[];
        const all=new Set([...manual,...(row.order==='manual'?[]:ordered.map(t=>t.id))]);
        for(const id of [...all].slice(0,Math.max(1,Math.min(30,Number(row.count)||12))))ids.add(id);
    }
    return ids;
}
export function signals(t,ids){
    return {reel:!!reelOf(t.reel),sound:t.hasSound,trend:ids.has(t.id),rising:t.week>t.prior,
        tagged:(t.tags??[]).some(s=>String(s).trim().toLowerCase()==='trending')};
}
const mb=b=>(b/1e6).toLocaleString(undefined,{maximumFractionDigits:2})+' MB';
export function Storage({usage}){
    return <section className="ms-db" aria-label="Neon database">
      <strong>Neon storage</strong>
      {usage?<><span>Database <b>{mb(usage.bytes)}</b></span><span>Templates incl. indexes <b>{mb(usage.templateBytes)}</b></span>
      {usage.budget>0&&<><progress aria-label="Database budget used" value={Math.min(usage.bytes,usage.budget)} max={usage.budget}/>
        <span>{mb(Math.abs(usage.budget-usage.bytes))} {usage.bytes>usage.budget?'over':'left in'} your {mb(usage.budget)} database budget</span></>}
      <small>Current database only. Check project storage across branches in the <a href="https://console.neon.tech/" target="_blank" rel="noopener noreferrer">Neon console</a>.</small></>:<span>Storage unavailable. Check the API or try Refresh.</span>}
    </section>;
}
