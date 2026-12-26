import { KINDS, SCENE_TRACKS } from './schema';

const toKeys = (o, tracks) => { for (const { k } of tracks) if (typeof o?.[k] === 'number') o[k] = [{ t: 0, v: o[k] }]; };

/** The timeline needs every animatable property to be a keyframe list; a plain number (opacity slider, older projects) crashed it. */
export function normalizeTracks(project) {
    for (const { list, tracks } of Object.values(KINDS)) for (const layer of project[list] ?? []) toKeys(layer, tracks);
    toKeys(project.scene, SCENE_TRACKS);
    return project;
}
