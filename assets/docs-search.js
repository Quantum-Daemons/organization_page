// Quantum Daemons: the Search view. It ranks the paragraphs of the open testbed's documentation by the words they
// share with the question (Okapi BM25, k1 1.2, b 0.75, the same tokens and stop words the search was measured with)
// and shows the three closest, each as written and linked to where it is. Nothing is generated or summarised.
(() => {
  'use strict';
  const form = document.getElementById('docs-search-form');
  if (!form) return;
  const input = document.getElementById('docs-q');
  const out = document.getElementById('docs-results');
  const src = document.getElementById('docs-source');
  const STOP = new Set(`a about above after again against all am an and any are as at be because
been before being below between both but by can could did do does doing down during each few for
from further had has have having he her here hers herself him himself his how i if in into is it
its itself just me more most my myself no nor not of off on once only or other our ours ourselves
out over own same she should so some such than that the their theirs them themselves then there
these they this those through to too under until up very was we were what when where which while
who whom why will with would you your yours yourself yourselves`.split(/\s+/));
  // A weak match: the top paragraph holds less than this share of the question's word weight. 0.2474 was chosen on 40
  // earlier questions and checked on 80 new ones (2026-12-11), where it flagged 12 of 15 unanswerable questions and 12
  // of 65 answerable ones; the 0.5 used before flagged 15 and 41.
  const K1 = 1.2, B = 0.75, SHOWN = 3, ENOUGH = 0.2474;
  const tokens = (s) => (s.toLowerCase().match(/[a-z0-9]+/g) || []).filter((t) => !STOP.has(t));
  let index = null;

  function build(data) {
    const tf = data.paragraphs.map((p) => {
      const c = new Map();
      for (const w of tokens(p.x)) c.set(w, (c.get(w) || 0) + 1);
      return c;
    });
    const dl = tf.map((c) => { let n = 0; for (const v of c.values()) n += v; return n; });
    const avgdl = dl.reduce((a, b) => a + b, 0) / tf.length;
    const df = new Map();
    for (const c of tf) for (const w of c.keys()) df.set(w, (df.get(w) || 0) + 1);
    const N = tf.length;
    const idf = (t) => { const d = df.get(t) || 0; return Math.log(1 + (N - d + 0.5) / (d + 0.5)); };
    return { data, tf, norm: dl.map((d) => K1 * (1 - B + B * d / avgdl)), idf };
  }

  function rank(q) {
    const U = [...new Set(tokens(q))].sort();
    const w = U.map(index.idf);
    const scored = index.tf.map((c, i) => {
      let x = 0;
      for (let k = 0; k < U.length; k++) { const f = c.get(U[k]); if (f) x += w[k] * f * (K1 + 1) / (f + index.norm[i]); }
      return [x, i];
    });
    scored.sort((a, b) => (b[0] - a[0]) || (a[1] - b[1]));
    const total = w.reduce((a, b) => a + b, 0);
    const top = scored[0];
    const covered = U.reduce((a, t, k) => a + (index.tf[top[1]].get(t) ? w[k] : 0), 0);
    return { U, scored, strong: top[0] > 0 && total > 0 && covered / total >= ENOUGH };
  }

  // The paragraph's own words, with Markdown's link and emphasis marks and its line wrapping taken off so that they
  // read as text; code keeps its lines.
  function plain(p) {
    let t = p.t;
    if (p.k === 'table-row') t = t.split('|').map((c) => c.trim()).filter(Boolean).join(' · ');
    if (p.k !== 'code') t = t.replace(/\s*\n\s*/g, ' ');
    return t.replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\*\*|__/g, '')
      .replace(/`/g, '').replace(/^\s*(?:[-*+]|\d+[.)])\s+/, '').replace(/^>\s?/gm, '');
  }

  function el(tag, text, cls) { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; }

  function show(q) {
    out.replaceChildren();
    const r = rank(q);
    if (!r.U.length) { out.append(el('p', 'Type a few words that are not all common ones, such as "key rotation" or "CNSA 2.0".', 'docs-note')); return; }
    if (r.scored[0][0] <= 0) { out.append(el('p', 'No paragraph of these documents contains any of those words.', 'docs-note')); return; }
    if (!r.strong) out.append(el('p', 'The closest paragraph shares few of your words, so these may not answer the question.', 'docs-note'));
    const list = el('ol', '', 'docs-hits');
    for (const [score, i] of r.scored.slice(0, SHOWN)) {
      if (score <= 0) break;
      const p = index.data.paragraphs[i];
      const file = index.data.files[p.f];
      const li = el('li');
      const head = el('p', '', 'docs-where');
      const a = el('a', p.s || file);
      a.href = `${index.data.source}/blob/main/${file}${p.a ? '#' + p.a : ''}`;
      head.append(a, el('span', ` · ${file}`, 'docs-file'));
      const body = el(p.k === 'code' ? 'pre' : 'p', plain(p), 'docs-text');
      li.append(head, body);
      list.append(li);
    }
    out.append(list);
  }

  async function ready() {
    if (index) return index;
    out.replaceChildren(el('p', 'Loading the documents…', 'docs-note'));
    const res = await fetch('assets/docs-index.json?v=20261211a');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    index = build(await res.json());
    src.textContent = `Six documents of the testbed (README, FAQ, limitations, WebUI pages, threat model, and what breaking the lab found), ${index.data.paragraphs.length} paragraphs, as of ${index.data.date} (commit ${index.data.commit.slice(0, 7)}, Apache-2.0).`;
    return index;
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const q = input.value.trim();
    if (!q) return;
    try { await ready(); show(q); } catch (err) { out.replaceChildren(el('p', `The documents could not be loaded (${err.message}). The FAQ is also on GitHub.`, 'docs-note')); }
  });
})();
