// Small DOM stand-in: just enough to run the script inside index.html under Node, with no packages.
const vm = require('node:vm');

class El {
  constructor(tag) { this.tagName = tag; this.children = []; this.style = {}; this.attrs = {}; this.listeners = {}; this.textContent = ''; this._value = ''; this.className = '';
    const cls = new Set(); this.classList = { add: c => cls.add(c), remove: c => cls.delete(c), contains: c => cls.has(c), toggle: (c, on) => { (on === undefined ? !cls.has(c) : on) ? cls.add(c) : cls.delete(c); } }; }
  setAttribute(k, v) { this.attrs[k] = v; if (k === 'id') this.id = v; }
  appendChild(c) { this.children.push(c); return c; }
  addEventListener(t, f) { (this.listeners[t] ||= []).push(f); }
  remove() {} focus() {} select() {}
  set innerHTML(h) { this.children = parseOptions(h); this._value = ''; }
  get value() { return this._value; }
  // Like a browser, a select only takes a value that is one of its options.
  set value(v) { v = String(v); this._value = this.tagName !== 'select' || this.children.some(o => o._value === v) ? v : ''; }
  get selectedOptions() { return this.children.filter(o => o._value === this._value).slice(0, 1); }
}
function parseOptions(h) {
  return [...h.matchAll(/<option value="([^"]*)">([^<]*)<\/option>/g)].map(m => { const o = new El('option'); o._value = m[1]; o.textContent = m[2]; return o; });
}

exports.loadPage = function (html, urlSuffix = '') {
  const markup = html.slice(0, html.lastIndexOf('<script>')), script = html.slice(html.lastIndexOf('<script>') + 8, html.lastIndexOf('</script>'));
  const byId = {}, radios = [], svgRoots = [];
  for (const m of markup.matchAll(/<(\w+)([^>]*?)\/?>([^<]*)/g)) {
    const at = Object.fromEntries([...m[2].matchAll(/([\w-]+)(?:="([^"]*)")?/g)].map(a => [a[1], a[2] ?? '']));
    if (at.type === 'radio') { radios.push({ name: at.name, value: at.value, checked: 'checked' in at, onclick: at.onclick }); continue; }
    if (!at.id) continue;
    const e = byId[at.id] = new El(m[1]); e.id = at.id; e.textContent = m[3]; e.onchangeAttr = at.onchange;
    if (m[1] === 'select') { e.children = parseOptions(markup.slice(m.index, markup.indexOf('</select>', m.index))); e._value = e.children[0]?._value ?? ''; }
    else e._value = at.value ?? '';
  }
  const find = (n, id) => { if (n.id === id) return n; for (const c of n.children) { const f = find(c, id); if (f) return f; } return null; };
  const document = {
    createElementNS: (ns, t) => new El(t), createElement: t => new El(t),
    getElementById: id => { if (byId[id]) return byId[id]; for (const r of Object.values(byId)) { const f = find(r, id); if (f) return f; } return null; },
    querySelector: q => { const name = /name="([^"]+)"/.exec(q)[1]; return radios.find(r => r.name === name && r.checked) || null; },
  };
  const url = new URL('https://example.com/index.html' + urlSuffix);
  const ctx = { document, navigator: {}, location: url, setTimeout: () => 0, console };
  ctx.window = ctx; vm.createContext(ctx); vm.runInContext(script, ctx);
  return {
    text: id => document.getElementById(id)?.textContent ?? '',
    note: () => byId['example-note-output'].value,
    options: id => byId[id].children.map(o => o._value),
    // optional: skip silently when the page has no such input (used for inputs the original page lacked)
    set(id, v, optional) {
      const e = byId[id];
      if (!e) { if (optional) return; throw new Error('no element ' + id); }
      e.value = v;
      if (e._value !== String(v)) throw new Error(`${id} does not offer ${v}`);
      if (e.onchangeAttr) vm.runInContext(e.onchangeAttr, ctx);
      for (const t of ['input', 'change']) for (const f of e.listeners[t] || []) f();
    },
    radio(name, value) { const r = radios.find(x => x.name === name && x.value === value); radios.forEach(x => { if (x.name === name) x.checked = x === r; }); vm.runInContext(r.onclick, ctx); },
  };
};
