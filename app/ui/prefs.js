// What this computer remembers for the person, whatever cave is open.
const KEY = 'cavestudio-shelf';
export const PEN = ['Pan', 'Zoom', 'Brush size', 'Pick color', 'Undo', 'Redo', 'Last tool', 'Eraser'], RUBBER = ['Soft eraser', 'Whole things'], FEELS = ['Soft', 'Normal', 'Firm'];
export const COLORS = ['#3b82f6', '#e5484d', '#2fb86a', '#f0a020', '#8e6cef', '#14b8c4', '#e0559a', '#7c8a3a'], SORTS = ['Last opened', 'Name', 'Length'], FIRST = ['The shelf', 'The last sheet'];
const NEW = () => ({ me: null, first: FIRST[0], last: null, stars: [], groups: {}, sort: SORTS[0], view: 'pictures', opened: {}, pen: { lower: 'Pan', upper: 'Zoom', eraser: RUBBER[0], feel: 'Normal' }, later: false, member: false, heard: 0, snap: { on: true, not: [], near: 7 } });
export const CATCHES = ['Guides', 'Sheet edges and middle', 'Margins and columns', 'Other items', 'Same sizes'];
/** who the person is, what opens first, favorite caves, groups with nothing in them yet; `member`: signed in to CaveCAD, and not signed out by hand since; `heard`: when CaveCAD last answered */
export const prefs = { ...NEW(), ...JSON.parse(localStorage.getItem(KEY) || '{}') }; prefs.pen = { ...NEW().pen, ...prefs.pen }; prefs.snap = { ...NEW().snap, ...prefs.snap };
let trial = false; export const keep = () => { if (!trial) localStorage.setItem(KEY, JSON.stringify(prefs)); };
/** for a check or a sample: nothing the person set counts, and nothing is remembered */
export const onTrial = () => { trial = true; Object.assign(prefs, NEW()); };
export const opensLast = () => prefs.first === FIRST[1] && prefs.last;
