// What the interface asks of the app around it. In a browser, for working on the interface, a sample cave stands in.
const T = window.__TAURI__, call = T?.core.invoke;
const app = T && {
  begin: () => call('begin'), // {project, scene}
  ink: () => call('ink'),
  open: () => call('open_file'), // {project, file} or {scene}, nothing when cancelled
  follow: (source) => call('follow', { source }),
  save: (text, name, file) => call('save', { text, name, file }),
  keep: (text) => call('keep', { text }),
  steps: () => call('steps'), then: (to) => call('then', { to }), // the history of the open sheets
  unsaved: (name) => call('unsaved', { name }),
  tell: (title, detail) => call('tell', { title, detail }),
  caves: () => call('server_caves'), signIn: () => call('sign_in'), signOut: () => call('sign_out'),
  // the shelf: folders chosen once, caves only ever read, and one file of sheets for each cave
  shelf: () => call('shelf'), shelfCave: (path) => call('shelf_cave', { path }), openCave: (path, name) => call('open_cave', { path, name }), chooseFolder: (which) => call('choose_folder', { which }),
  peekCave: (source) => call('peek_cave', { source }), // as it is now, without opening it
  readSheets: (file) => call('read_sheets', { file }), writeSheets: (file, name, text) => call('write_sheets', { file, name, text }), // null while there is no folder for them
  mend: (file, pick) => call('mend_sheets', { file, pick }), showFile: (file) => call('show_sheets', { file }),
  // exported files: asked for once, then page after page, piece after piece
  outBegin: (kind, gray, print, names) => call('out_begin', { kind, gray, print, names }), outFile: (at) => call('out_file', { at }), outPage: (page) => call('out_page', { page }), outPiece: (place, dots) => call('out_piece', new Uint8Array(dots.buffer, dots.byteOffset, dots.length), { headers: { place: JSON.stringify(place) } }),
  outShapes: (shapes) => call('out_shapes', { shapes }), outMarkup: (text) => call('out_markup', { text }), outClose: () => call('out_close'), outDrop: () => call('out_drop'), outShow: () => call('out_show'),
  on: (what, f) => T.event.listen(what, ({ payload }) => f(payload)),
  scan: (source, page) => call('scan_page', { source, page }), // a notebook page as it was scanned
  addPhoto: async (file) => call('add_photo', new Uint8Array(await file.arrayBuffer())), // the name it is kept by
  picture: async (p, small) => { const r = await fetch(`cavephoto://localhost/${small ? '' : 'large/'}${p.sha}`); if (!r.ok) throw Error('not here yet'); return r.blob(); },
};
export const host = app || (await import('../../docs/prototypes/interface/sample.js')).host;
