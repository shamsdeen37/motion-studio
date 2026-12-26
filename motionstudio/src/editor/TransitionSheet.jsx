import { TRANSITIONS, transitionById } from './transitions';
import TransitionThumb from './TransitionThumb';

/** Phone sheet: pick how the selected photo changes into the next one. */
export default function TransitionSheet({ cut, hasCut, dur, setDur, all, setAll, onPick, onRemove, onDone, from, to }) {
    return (<div className="ed-tsheet" role="dialog" aria-label="Transition">
        <div className="ts-head"><div className="ts-tabs"><button className={'ts-chip' + (all ? ' on' : '')} onClick={() => { setAll(!all); if (!all && cut?.id) onPick(cut.id, true); }}>{all ? '✓ ' : ''}Transition on all cuts</button></div><button className="ts-done" onClick={onDone} aria-label="Done">✓</button></div>
        <div className="ts-body">
            {!hasCut && !all ? <p className="ts-h">There is no photo after this one. Select a photo that has another photo right after it.</p> : <>
                <p className="ts-h">{cut?.id ? `Current transition: ${transitionById(cut.id)?.name ?? cut.id}` : 'No transition yet. Pick one below.'}</p>
                <button className={'ts-chip' + (!cut?.id ? ' on' : '')} onClick={onRemove}>None</button>
                <div className="ed-fxgrid" style={{ marginTop: 8 }}>
                    {TRANSITIONS.map(t => <button key={t.id} className={'ed-fx' + (cut?.id === t.id ? ' on' : '')} title={t.desc} aria-pressed={cut?.id === t.id} onClick={() => onPick(t.id)}><TransitionThumb id={t.id} from={from} to={to}/><span>{t.name}</span></button>)}
                </div>
                <label className="ts-r"><span>Length<b>{dur}s</b></span><input type="range" min="0.2" max="1.5" step="0.1" value={dur} onChange={e => setDur(+e.target.value)}/></label>
            </>}
        </div>
    </div>);
}
