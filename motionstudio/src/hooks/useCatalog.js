import { useEffect, useState } from 'react';
import { CATALOG_REFRESH, fetchPage, getTemplateBody, loadMeta, peekTemplateBody } from '../templates/catalog';

function useCatalogRevision(){
    const [revision,set]=useState(0);
    useEffect(()=>{const change=()=>set(n=>n+1);window.addEventListener(CATALOG_REFRESH,change);return()=>window.removeEventListener(CATALOG_REFRESH,change)},[]);
    return revision;
}

export function useMeta() {
    const revision=useCatalogRevision();
    const [s, set] = useState({ meta: null, error: null });
    useEffect(() => { let on = true; loadMeta().then(meta => on && set({ meta, error: null }), error => on && set({ meta: null, error })); return () => { on = false; }; }, [revision]);
    return s;
}

/** One page of listing results for the given filters. `data` keeps the previous page while the next one loads. */
export function usePage(params) {
    const key = JSON.stringify(params), revision=useCatalogRevision();
    const [s, set] = useState({ data: null, loading: true, error: null, key });
    useEffect(() => {
        let on = true;
        set(p => ({ ...p, loading: true, error: null }));
        fetchPage(JSON.parse(key)).then(data => on && set({ data, loading: false, error: null, key }), error => on && set(p => ({ ...p, loading: false, error })));
        return () => { on = false; };
    }, [key, revision]);
    return s;
}

export function useTemplateBody(id) {
    const init = (i) => { const tpl = peekTemplateBody(i); return tpl ? { id: i, tpl, status: 'ready' } : { id: i, tpl: null, status: 'loading' }; };
    const [s, set] = useState(() => init(id));
    useEffect(() => {
        let on = true;
        set(init(id));
        if (!peekTemplateBody(id)) getTemplateBody(id).then(tpl => on && set({ id, tpl, status: 'ready' }), e => on && set({ id, tpl: null, status: e.status === 404 ? 'missing' : 'error' }));
        return () => { on = false; };
    }, [id]);
    return s.id === id ? s : init(id);
}
