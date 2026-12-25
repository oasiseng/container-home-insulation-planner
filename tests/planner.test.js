// Zero-dependency tests that run the page's own script. Run: node --test
// To run against another copy of the page: PLANNER_HTML=/path/to/index.html node --test
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadPage } = require('./page-stub.js');

const FILE = process.env.PLANNER_HTML || path.join(__dirname, '..', 'index.html');
const html = fs.readFileSync(FILE, 'utf8');

// o: state, zone, framing, floor/ceiling/cavity/continuous = [type, inches]
function run(o) {
  const p = loadPage(html);
  p.set('state', o.state);
  p.set('climateZone', o.zone);
  const f = o.framing === undefined ? 'wood' : o.framing;
  for (const k of ['floor', 'ceiling', 'wall']) p.set(k + '-framing', f, true);
  for (const k of ['floor', 'ceiling']) if (o[k]) { p.set(k + '-type', o[k][0]); p.set(k + '-thickness', o[k][1]); }
  if (o.continuous) p.radio('wall-config', 'cavityContinuous');
  if (o.cavity) { p.set('wall-cavity-type', o.cavity[0]); p.set('wall-cavity-thickness', o.cavity[1]); }
  if (o.continuous) { p.set('wall-continuous-type', o.continuous[0]); p.set('wall-continuous-thickness', o.continuous[1]); }
  return p;
}
const badge = (p, k) => p.text(k + '-badge');
const FOAM = r => ['sprayFoam', r / 6];

// ---------- Controls: pass on the original page too ----------
test('control: zones 1A, 4A, 5A, 6A ceiling and floor pass at the value and fail below it (wood)', () => {
  for (const [state, zone, c, f] of [['HI', '1A', 30, 13], ['DE', '4A', 60, 19], ['CT', '5A', 60, 30], ['VT', '6A', 60, 30]]) {
    let p = run({ state, zone, ceiling: FOAM(c), floor: FOAM(f + 0.2) });
    assert.equal(badge(p, 'ceiling'), 'Compliant', zone); assert.equal(badge(p, 'floor'), 'Compliant', zone);
    p = run({ state, zone, ceiling: FOAM(c - 1.2), floor: FOAM(f - 1) });
    assert.equal(badge(p, 'ceiling'), 'Not compliant', zone); assert.equal(badge(p, 'floor'), 'Not compliant', zone);
  }
});
test('control: Florida ceilings stay at R-30 (1A) and R-38 (2A)', () => {
  for (const [zone, r] of [['1A', '30'], ['2A', '38']]) {
    const p = run({ state: 'FL', zone, ceiling: FOAM(+r) });
    assert.equal(p.text('ceiling-required-inline'), r); assert.equal(badge(p, 'ceiling'), 'Compliant');
    assert.equal(p.text('floor-required-inline'), '13');
  }
});
test('control: wood-framed walls, cavity and cavity + continuous', () => {
  assert.equal(badge(run({ state: 'FL', zone: '1A', cavity: ['batt', 3.8] }), 'wall'), 'Compliant');
  assert.equal(badge(run({ state: 'FL', zone: '1A', cavity: ['batt', 3.5] }), 'wall'), 'Not compliant');
  assert.equal(badge(run({ state: 'GA', zone: '3A', cavity: ['batt', 3.8], continuous: ['polyiso', 0.9] }), 'wall'), 'Compliant');
  assert.equal(badge(run({ state: 'GA', zone: '3A', cavity: ['batt', 3.8], continuous: ['polyiso', 0.7] }), 'wall'), 'Not compliant');
});
test('control: nothing is reported as compliant before a zone is chosen, with or without a query string or hash', () => {
  for (const url of ['', '?state=FL&zone=2A&ceiling=6.4', '#FL-2A']) {
    const p = loadPage(html, url);
    for (const k of ['floor', 'ceiling', 'wall']) assert.notEqual(badge(p, k), 'Compliant');
    assert.equal(p.text('score-walls'), 'Pending');
  }
});

// ---------- 2021 IECC table and zone lists ----------
const W4 = '30 or 20+5 or 13+10 or 0+20';
const IECC = { '1A': ['30', '13 or 0+10', '13'], '2A': ['49', '13 or 0+10', '13'], '2B': ['49', '13 or 0+10', '13'],
  '3A': ['49', '20 or 13+5 or 0+15', '19'], '3B': ['49', '20 or 13+5 or 0+15', '19'], '3C': ['49', '20 or 13+5 or 0+15', '19'],
  '4A': ['60', W4, '19'], '4B': ['60', W4, '19'], '4C': ['60', W4, '30'], '5A': ['60', W4, '30'], '5B': ['60', W4, '30'], '5C': ['60', W4, '30'],
  '6A': ['60', W4, '30'], '6B': ['60', W4, '30'], '7': ['60', W4, '38'], '8': ['60', W4, '38'] };
// 2021 IECC zones by state (summary of PNNL county data, checked against a copy of the county table).
const ZONES = { AL: '2A 3A', AK: '5C 6A 7 8', AZ: '2B 3B 4B 5B', AR: '3A 4A', CA: '2B 3B 3C 4B 4C 5B 6B', CO: '4B 5B 6B 7', CT: '5A', DE: '4A', FL: '1A 2A',
  GA: '2A 3A', HI: '1A', ID: '5B 6B', IL: '4A 5A', IN: '4A 5A', IA: '5A 6A', KS: '4A 5A', KY: '4A', LA: '2A 3A', ME: '6A 7', MD: '4A 5A', MA: '5A', MI: '5A 6A 7',
  MN: '5A 6A 7', MS: '2A 3A', MO: '3A 4A 5A', MT: '6B', NE: '5A', NV: '3B 4B 5B', NH: '5A 6A', NJ: '4A 5A', NM: '3B 4B 5B', NY: '4A 5A 6A', NC: '3A 4A 5A',
  ND: '6A 7', OH: '4A 5A', OK: '3A 4A 4B', OR: '4C 5B', PA: '4A 5A', RI: '5A', SC: '2A 3A', SD: '5A 6A', TN: '3A 4A', TX: '1A 2A 2B 3A 3B 4B', UT: '3B 5B 6B',
  VT: '6A', VA: '3A 4A 5A', WA: '4C 5B 5C 6B', WV: '4A 5A', WI: '5A 6A', WY: '5B 6B 7' };

test('IECC: every 2021 IECC zone is selectable in its state', () => {
  const p = loadPage(html), missing = [];
  for (const [st, zs] of Object.entries(ZONES)) { p.set('state', st); const have = p.options('climateZone'); for (const z of zs.split(' ')) if (!have.includes(z)) missing.push(st + ' ' + z); }
  assert.deepEqual(missing, []);
});
test('IECC: every selectable zone outside Florida shows its 2021 IECC values', () => {
  const p = loadPage(html), bad = new Set();
  for (const st of p.options('state').filter(s => s && s !== 'FL')) {
    p.set('state', st);
    for (const z of p.options('climateZone').filter(Boolean)) {
      p.set('climateZone', z);
      const got = ['ceiling', 'wall', 'floor'].map(k => p.text(k + '-required-inline'));
      if (got.join('|') !== IECC[z].join('|')) bad.add(z + ': ' + got.join(' | '));
    }
  }
  assert.deepEqual([...bad], []);
});
test('IECC: four assemblies the old table passed by mistake are Not compliant', () => {
  assert.equal(badge(run({ state: 'TX', zone: '2A', ceiling: ['sprayFoam', 6.4] }), 'ceiling'), 'Not compliant');
  assert.equal(badge(run({ state: 'GA', zone: '3A', ceiling: ['sprayFoam', 6.4] }), 'ceiling'), 'Not compliant');
  assert.equal(badge(run({ state: 'OR', zone: '4C', floor: ['polyiso', 3.2] }), 'floor'), 'Not compliant');
  assert.equal(badge(run({ state: 'MN', zone: '7', floor: ['sprayFoam', 5] }), 'floor'), 'Not compliant');
});

// ---------- Florida ----------
test('Florida: requirements and note name the Florida code and edition; other states name the 2021 IECC', () => {
  let p = run({ state: 'FL', zone: '2A' });
  assert.match(p.text('summary-code'), /Florida Building Code, Energy Conservation, 8th Edition \(2023\)/);
  assert.match(p.note(), /FLORIDA BUILDING CODE, ENERGY CONSERVATION, 8TH EDITION \(2023\)/);
  assert.doesNotMatch(p.note(), /INTERNATIONAL ENERGY CONSERVATION CODE/);
  p = run({ state: 'TX', zone: '2A' });
  assert.match(p.note(), /2021 INTERNATIONAL ENERGY CONSERVATION CODE/); assert.match(p.text('code-tag'), /IECC 2021/);
});
test('Florida: the one-line basis switch works for all three values', () => {
  for (const [basis, ceiling, wall] of [['FBC8', '38', '13'], ['FBC9', '38', '13 or 0+10'], ['IECC2021', '49', '13 or 0+10']]) {
    const page = html.replace(/const floridaBasis = "\w+";/, `const floridaBasis = "${basis}";`);
    assert.ok(page.includes(`const floridaBasis = "${basis}";`));
    const p = loadPage(page); p.set('state', 'FL'); p.set('climateZone', '2A');
    assert.equal(p.text('ceiling-required-inline'), ceiling); assert.equal(p.text('wall-required-inline'), wall);
  }
});
test('Florida 8th Edition: a continuous-only wall is Verify, because the table lists no such option', () => {
  for (const framing of ['wood', 'steel']) {
    assert.equal(badge(run({ state: 'FL', zone: '2A', framing, continuous: ['polyiso', 2] }), 'wall'), 'Verify');
    assert.equal(badge(run({ state: 'FL', zone: '2A', framing, continuous: ['polyiso', 1.6] }), 'wall'), 'Not compliant');
  }
});

// ---------- Framing, continuous insulation, rounding ----------
test('framing and rounding: steel framing that meets only wood-frame values is Verify, never Compliant', () => {
  const p = run({ state: 'FL', zone: '1A', framing: 'steel', cavity: ['batt', 3.8], ceiling: FOAM(60), floor: FOAM(60) });
  for (const k of ['floor', 'ceiling', 'wall']) assert.equal(badge(p, k), 'Verify', k);
  assert.equal(p.text('score-walls'), 'Verify');
  assert.match(p.text('wall-status-note'), /steel-frame/i);
  assert.equal(badge(run({ state: 'GA', zone: '3A', framing: 'steel', cavity: ['batt', 3.8], continuous: ['polyiso', 0.9] }), 'wall'), 'Verify');
  assert.equal(badge(run({ state: 'GA', zone: '3A', framing: 'steel', ceiling: FOAM(38) }), 'ceiling'), 'Not compliant');
});
test('framing and rounding: framing must be chosen before anything reads Compliant', () => {
  const p = run({ state: 'GA', zone: '3A', framing: '', cavity: ['batt', 6], ceiling: FOAM(60), floor: FOAM(60) });
  for (const k of ['floor', 'ceiling', 'wall']) assert.equal(badge(p, k), 'Select framing', k);
});
test('framing and rounding: continuous-only wall options are accepted for wood and steel, and fail just below', () => {
  for (const [state, zone, r] of [['TX', '2A', 10], ['GA', '3A', 15], ['DE', '4A', 20]]) for (const framing of ['wood', 'steel']) {
    assert.equal(badge(run({ state, zone, framing, continuous: FOAM(r + 0.2) }), 'wall'), 'Compliant', zone + framing);
    assert.equal(badge(run({ state, zone, framing, continuous: FOAM(r - 0.3) }), 'wall'), 'Not compliant', zone + framing);
  }
});
test('framing and rounding: batt is not offered as continuous insulation', () => {
  const p = loadPage(html);
  assert.deepEqual(p.options('wall-continuous-type'), ['sprayFoam', 'polyiso']);
});
test('framing and rounding: provided R is rounded down, and exact values are not lost to floating point', () => {
  let p = run({ state: 'FL', zone: '2A', cavity: ['batt', 3.7] });
  assert.match(p.text('wall-provided'), /R-12\.9 /); assert.equal(badge(p, 'wall'), 'Not compliant');
  p = run({ state: 'FL', zone: '2A', cavity: ['batt', 3.8], ceiling: ['sprayFoam', 6.4] });
  assert.match(p.text('wall-provided'), /R-13\.3 /); assert.equal(p.text('ceiling-provided'), '38.4');
});

// ---------- Copied note ----------
test('note: no fixed window U-value', () => {
  assert.doesNotMatch(run({ state: 'TX', zone: '2A' }).note(), /U-VALUE|\.35/);
});
test('note: carries the status, framing and wall R-value', () => {
  const n = run({ state: 'GA', zone: '3A', framing: 'steel', cavity: ['batt', 6], ceiling: FOAM(49.2) }).note();
  assert.match(n, /SCREENING STATUS/); assert.match(n, /FLOOR: NOT COMPLIANT \(STEEL FRAMING\)/);
  assert.match(n, /CEILING: VERIFY \(STEEL FRAMING\)/); assert.match(n, /WALL: VERIFY \(STEEL FRAMING\)/); assert.match(n, /CAV R-21\.0/);
});
test('note: status follows a later change of framing', () => {
  const p = run({ state: 'GA', zone: '3A', framing: '', ceiling: FOAM(49.2) });
  assert.match(p.note(), /CEILING: SELECT FRAMING/);
  p.set('ceiling-framing', 'wood'); assert.match(p.note(), /CEILING: COMPLIANT \(WOOD FRAMING\)/);
});
test('page: says other states may have amended or older codes', () => {
  assert.match(html, /Other states may have amended the IECC or may enforce an older edition/);
});
