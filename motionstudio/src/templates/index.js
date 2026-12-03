// Eager bundle of every template. NOT imported by the app (that would ship all templates in the main JS);
// pages use ./catalog (manifest + lazy bodies). Kept for unit tests and tooling.
const mods = import.meta.glob('../../public/templates/data/*.json', { eager: true, import: 'default' });
export const templates = Object.values(mods);
export const getTemplate = (id) => templates.find(t => t.id === id);
export { ratioOf } from './meta';
