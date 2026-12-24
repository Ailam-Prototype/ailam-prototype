(() => {
  'use strict';
  const params = new URLSearchParams(location.search);
  if (params.get('ratings') !== '1.4' || window.RatingOrdersReady) return;
  const name = 'ailam.assignments.14.ratings2' + (params.get('theme') === 'ali' ? '.ali' : '');
  const tasks = state.assignments;
  // A file URL points into this document. Keep file metadata only.
  const encode = (t) => JSON.stringify(t, (key, value) => (key === 'url' ? undefined : value));
  const seen = new Map(tasks.map((t) => [t.id, encode(t)])),
    revisions = new Map();
  let db,
    channel,
    busy = false,
    queued = false,
    readAgain = false;
  function notify(remote, conflict = false, failed = false) {
    window.dispatchEvent(new CustomEvent('ailam:orders-updated', { detail: { remote, conflict, failed } }));
  }
  function restore(record) {
    const t = JSON.parse(record.data);
    const index = tasks.findIndex((x) => x.id === record.id);
    const old = tasks[index];
    const conflict = old && encode(old) !== seen.get(t.id) && encode(old) !== record.data;
    function links(arr, source) {
      for (const f of arr || []) {
        const match = source?.find((x) => x.id === f.id && x.name === f.name && x.size === f.size);
        if (match?.url) f.url = match.url;
      }
    }
    links(t.files, old?.files);
    for (const x of t.executions || []) links(x.files, old?.executions?.find((r) => r.orgId === x.orgId)?.files);
    if (old) tasks[index] = t;
    else tasks.unshift(t);
    return conflict;
  }
  // Serialize the comparison and write in the same transaction. On a conflict
  // the first committed record wins; unrelated changes can still be saved.
  function sync(pull = false, initial = false) {
    if (!db) return;
    if (busy) {
      queued = true;
      readAgain ||= pull;
      return;
    }
    const edits = new Map();
    for (const t of tasks) {
      const data = encode(t);
      // The portal generates demo dates relative to today. Persist the initial
      // records once. A previously saved record wins in the transaction below.
      if (initial || seen.get(t.id) !== data)
        edits.set(t.id, { id: t.id, data, rev: (revisions.get(t.id) || 0) + 1 });
    }
    if (!pull && !edits.size) return;
    busy = true;
    return new Promise((resolve) => {
      const tx = db.transaction('orders', edits.size ? 'readwrite' : 'readonly');
      const store = tx.objectStore('orders'),
        get = store.getAll(),
        incoming = [];
      get.onsuccess = () => {
        for (const rec of get.result) {
          if (rec.rev <= (revisions.get(rec.id) || 0)) continue;
          incoming.push(rec);
          edits.delete(rec.id);
        }
        for (const rec of edits.values()) store.put(rec);
      };
      tx.oncomplete = () => {
        let conflict = false;
        for (const rec of incoming) if (restore(rec)) conflict = true;
        for (const rec of [...incoming, ...edits.values()]) {
          seen.set(rec.id, rec.data);
          revisions.set(rec.id, rec.rev);
        }
        if (edits.size) channel?.postMessage('changed');
        if (edits.size || (incoming.length && !initial) || conflict) notify(!!incoming.length, conflict);
        resolve(true);
      };
      tx.onabort = () => resolve(false);
    })
      .catch(() => false)
      .then((ok) => {
        busy = false;
        if (!ok) notify(false, false, true);
        if (queued) {
          const again = readAgain;
          queued = readAgain = false;
          sync(again);
        }
        return ok;
      });
  }
  window.RatingOrdersReady = new Promise((resolve, reject) => {
    const request = indexedDB.open(name, 1);
    request.onupgradeneeded = () => request.result.createObjectStore('orders', { keyPath: 'id' });
    request.onerror = reject;
    request.onsuccess = () => {
      db = request.result;
      db.onversionchange = () => {
        db.close();
        db = null;
        channel?.close();
      };
      if (typeof BroadcastChannel !== 'undefined') {
        channel = new BroadcastChannel(name);
        channel.onmessage = () => sync(true);
      }
      resolve(sync(true, true));
    };
  }).catch(() => {
    notify(false, false, true);
    return false;
  });
  // Portal handlers are synchronous document delegates. Observe them after
  // validation, including stage results, institution reviews and board moves.
  const save = () => sync();
  for (const type of ['submit', 'change', 'click', 'drop', 'pointerup', 'pagehide'])
    window.addEventListener(type, save);
  document.addEventListener('visibilitychange', () => sync(!document.hidden));
  window.addEventListener('pageshow', () => sync(true));
  setInterval(() => {
    if (!document.hidden) sync(!channel);
  }, 3000);
})();
