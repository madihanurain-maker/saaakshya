/*
 * Saakshyaa — store.js
 * Saves evidence files and their details in this browser's IndexedDB, on this device only.
 * Nothing here talks to a network. IndexedDB is the browser's built-in local database;
 * the data stays in this browser profile until it is removed (by Saakshyaa or by clearing site data).
 *
 * Record shape (one per evidence file):
 *   { id, name, type, size, lastModified, addedAt, hash, blob }
 *   blob is the original File, stored byte-for-byte.
 */
(function (global) {
  'use strict';

  var DB_NAME = 'saakshyaa';
  var DB_VERSION = 1;
  var STORE = 'evidence';
  var dbPromise = null;

  function supported() {
    try { return !!global.indexedDB; } catch (e) { return false; }
  }

  function open() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve, reject) {
      if (!supported()) { reject(new Error('IndexedDB unavailable')); return; }
      var req;
      try { req = global.indexedDB.open(DB_NAME, DB_VERSION); } catch (e) { reject(e); return; }
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
      };
      req.onsuccess = function () {
        var db = req.result;
        db.onversionchange = function () { db.close(); dbPromise = null; };
        resolve(db);
      };
      req.onerror = function () { reject(req.error || new Error('IndexedDB open failed')); };
      req.onblocked = function () { reject(new Error('IndexedDB blocked by another tab')); };
    });
    dbPromise.catch(function () { dbPromise = null; });
    return dbPromise;
  }

  /** Run one request in a transaction; resolves with the request result once the transaction commits. */
  function run(mode, makeRequest) {
    return open().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx, req;
        try {
          tx = db.transaction(STORE, mode);
          req = makeRequest(tx.objectStore(STORE));
        } catch (e) { reject(e); return; }
        tx.oncomplete = function () { resolve(req ? req.result : undefined); };
        tx.onabort = function () { reject(tx.error || (req && req.error) || new Error('Transaction aborted')); };
        tx.onerror = function () { /* onabort follows and reports the error */ };
      });
    });
  }

  function isQuotaError(err) {
    if (!err) return false;
    return err.name === 'QuotaExceededError' || err.code === 22 ||
           (err.inner && err.inner.name === 'QuotaExceededError') ||
           /quota/i.test(String(err.message || ''));
  }

  /** Approximate storage use for this site. Resolves null if the browser cannot say. */
  function estimate() {
    try {
      if (global.navigator && navigator.storage && navigator.storage.estimate) {
        return navigator.storage.estimate().catch(function () { return null; });
      }
    } catch (e) { /* ignore */ }
    return Promise.resolve(null);
  }

  /** Ask the browser not to evict saved evidence under storage pressure (best effort, may be declined). */
  var persistAsked = false;
  function requestPersistence() {
    if (persistAsked) return;
    persistAsked = true;
    try {
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {});
    } catch (e) { /* ignore */ }
  }

  global.SaakshyaaStore = {
    supported: supported,
    open: open,
    getAll: function () { return run('readonly', function (s) { return s.getAll(); }).then(function (r) { return r || []; }); },
    put: function (record) { return run('readwrite', function (s) { return s.put(record); }); },
    remove: function (id) { return run('readwrite', function (s) { return s.delete(id); }); },
    clear: function () { return run('readwrite', function (s) { return s.clear(); }); },
    count: function () { return run('readonly', function (s) { return s.count(); }); },
    estimate: estimate,
    requestPersistence: requestPersistence,
    isQuotaError: isQuotaError
  };
})(window);
