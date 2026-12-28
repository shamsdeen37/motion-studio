import {Link} from 'react-router-dom';
import {CloudOff,RefreshCw,LayoutTemplate} from 'lucide-react';
import {catalogErrorText,retryCatalog} from '../templates/catalog';
export default function CatalogState({error,empty=false,stale=false}){
  if(!error&&!empty&&!stale)return null;
  const title=error?'Templates temporarily unavailable':stale?'Showing saved catalog details':'No published templates yet';
  const text=error?catalogErrorText(error):stale?'The service could not be reached. Refresh before opening a template.':'When templates are published in your connected database, they will appear here.';
  const Icon=empty?LayoutTemplate:CloudOff;
  return <section className={'ms3-catalog-state'+(stale?' compact':'')} role="status">
    <span className="ms3-state-icon"><Icon size={23}/></span>
    <div><h3>{title}</h3><p>{text}</p></div>
    <button type="button" className="btn ghost" onClick={retryCatalog}><RefreshCw size={15}/> Refresh</button>
    {!stale&&<Link className="btn" to="/studio">Create video</Link>}
  </section>;
}
