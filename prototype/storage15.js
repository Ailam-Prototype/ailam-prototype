// The legacy portal reads demo records through window.localStorage during startup.
// Scope those records before its scripts run so edits in this edition stay independent.
(function scopeRelease15Storage() {
 'use strict';
 const prefix = 'ailam.1.5/';
 let storage;
 try { storage = window.localStorage; } catch { return; }

 function keys() {
  const result = [];
  for (let i = 0; i < storage.length; i++) {
   const key = storage.key(i);
   if (key?.startsWith(prefix)) result.push(key.slice(prefix.length));
  }
  return result;
 }

 Object.defineProperty(window, 'localStorage', {
  configurable: true,
  value: {
   get length() { return keys().length; },
   key(index) { return keys()[index] ?? null; },
   getItem(key) { return storage.getItem(prefix + key); },
   setItem(key, value) { storage.setItem(prefix + key, value); },
   removeItem(key) { storage.removeItem(prefix + key); },
   clear() { for (const key of keys()) storage.removeItem(prefix + key); }
  }
 });
})();
