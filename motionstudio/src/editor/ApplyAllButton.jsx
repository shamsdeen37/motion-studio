import { applyToAll, canApplyAll } from './applyAll';

/** One button for text, clips and music: copies this layer's style onto all the others (one undo step). */
export default function ApplyAllButton({ sel, project, commit, label = 'Apply to all' }) {
    if (!canApplyAll(project, sel)) return null;
    return <button className="ts-chip" title="Copy this style to every other one" onClick={() => commit(d => { applyToAll(d, sel); })}>{label}</button>;
}
