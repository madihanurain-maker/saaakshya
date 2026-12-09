/*
 * Saakshyaa — app.js
 * Application state, navigation and all interactions.
 *
 * Privacy rules followed in this file:
 *  - Evidence files are only read locally (via hash.js) and are never sent anywhere.
 *  - All user-provided text is inserted with textContent / safe DOM creation (no innerHTML).
 *  - Evidence files and their fingerprints are saved in this browser's IndexedDB (store.js), on this
 *    device only, until the user removes them. Incident details, the draft and checklist stay in memory.
 *    The language choice is kept in localStorage.
 */
(function () {
  'use strict';

  var T = window.SaakshyaaText;
  var H = window.SaakshyaaHash;
  var S = window.SaakshyaaStore;

  var LARGE_FILE_BYTES = 200 * 1024 * 1024; // ask before fingerprinting files above this
  var VIEWS = ['overview', 'vault', 'incident', 'report', 'draft', 'checklist'];
  var CHECK_ITEMS = 6;
  var LANG_KEY = 'saakshyaa.lang';

  var EXT_OK = [
    // images
    'png', 'jpg', 'jpeg', 'gif', 'webp', 'heic', 'heif', 'bmp', 'tif', 'tiff', 'svg', 'avif',
    // video
    'mp4', 'mov', 'm4v', 'avi', 'mkv', 'webm', '3gp', 'wmv',
    // audio
    'mp3', 'm4a', 'aac', 'wav', 'ogg', 'opus', 'amr', 'flac',
    // documents & exports
    'pdf', 'txt', 'csv', 'json', 'html', 'htm', 'eml', 'msg', 'doc', 'docx', 'odt', 'rtf',
    'xls', 'xlsx', 'ods', 'ppt', 'pptx', 'zip'
  ];

  /* ------------------------------------------------------------------ */
  /* State                                                              */
  /* ------------------------------------------------------------------ */
  var state = {
    lang: 'en',
    view: 'overview',
    files: [],            // evidence items
    incident: null,       // saved incident details
    incidentDirty: false,
    savedAt: null,
    reportViewed: false,
    draft: { text: '', edited: false, generated: false },
    checklist: new Array(CHECK_ITEMS).fill(false),
    storeAvailable: !!(S && S.supported()), // can evidence be saved on this device?
    loading: false                          // restoring saved evidence at start-up
  };
  var nextId = 1;
  var hashing = false;
  var restorePromise = Promise.resolve();

  /* ------------------------------------------------------------------ */
  /* Helpers                                                            */
  /* ------------------------------------------------------------------ */
  function t(key, vars) { return T.t(state.lang, key, vars); }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  /** Safe element builder: text is always set with textContent. */
  function el(tag, opts, children) {
    var node = document.createElement(tag);
    opts = opts || {};
    if (opts.cls) node.className = opts.cls;
    if (opts.text !== undefined && opts.text !== null) node.textContent = String(opts.text);
    if (opts.attrs) Object.keys(opts.attrs).forEach(function (k) { node.setAttribute(k, opts.attrs[k]); });
    if (opts.on) Object.keys(opts.on).forEach(function (k) { node.addEventListener(k, opts.on[k]); });
    (children || []).forEach(function (c) { if (c) node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return node;
  }
  function icon(name, cls) {
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    if (cls) svg.setAttribute('class', cls);
    svg.setAttribute('aria-hidden', 'true');
    var use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', '#i-' + name);
    svg.appendChild(use);
    return svg;
  }

  function locale() { return state.lang === 'hi' ? 'hi-IN' : 'en-IN'; }
  function extOf(name) { var m = /\.([^.\/\\]+)$/.exec(name || ''); return m ? m[1].toLowerCase() : ''; }

  function humanSize(bytes) {
    if (!isFinite(bytes)) return '—';
    if (bytes < 1024) return bytes + ' B';
    var units = ['KB', 'MB', 'GB', 'TB'], v = bytes / 1024, i = 0;
    while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
    return (v >= 100 ? v.toFixed(0) : v.toFixed(1)) + ' ' + units[i];
  }
  function exactBytes(bytes) { return bytes.toLocaleString(locale()) + ' bytes'; }

  function tzOffset(d) {
    var off = -d.getTimezoneOffset(), sign = off >= 0 ? '+' : '-';
    off = Math.abs(off);
    return 'UTC' + sign + String(Math.floor(off / 60)).padStart(2, '0') + ':' + String(off % 60).padStart(2, '0');
  }
  function fmtDateTime(ms) {
    if (!ms) return null;
    var d = new Date(ms);
    if (isNaN(d)) return null;
    return d.toLocaleString(locale(), { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit' }) + ' (' + tzOffset(d) + ')';
  }
  function fmtIsoDate(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
    if (!m) return iso;
    var d = new Date(+m[1], +m[2] - 1, +m[3]);
    return d.toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' });
  }
  function fmtTime(hhmm) {
    var m = /^(\d{2}):(\d{2})/.exec(hhmm || '');
    if (!m) return hhmm;
    var d = new Date(2000, 0, 1, +m[1], +m[2]);
    return d.toLocaleTimeString(locale(), { hour: 'numeric', minute: '2-digit' });
  }
  var fmt = {
    size: function (b) { return humanSize(b) + ' / ' + exactBytes(b); },
    date: fmtIsoDate,
    time: fmtTime
  };

  function todayIso() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function fileKind(item) {
    var mt = item.type || '', ext = extOf(item.name);
    if (mt.indexOf('image/') === 0 || /^(png|jpe?g|gif|webp|heic|heif|bmp|tiff?|svg|avif)$/.test(ext)) return 'image';
    if (mt.indexOf('video/') === 0 || /^(mp4|mov|m4v|avi|mkv|webm|3gp|wmv)$/.test(ext)) return 'video';
    if (mt.indexOf('audio/') === 0 || /^(mp3|m4a|aac|wav|ogg|opus|amr|flac)$/.test(ext)) return 'audio';
    return 'file';
  }
  function isSupported(file) {
    if (/^(image|video|audio)\//.test(file.type || '')) return true;
    return EXT_OK.indexOf(extOf(file.name)) !== -1;
  }
  function typeLabel(item) {
    if (item.type) return item.type;
    var ext = extOf(item.name);
    return t('vault.unknownType') + (ext ? ' (.' + ext + ')' : '');
  }
  function fileKey(f) { return f.name + '|' + f.size + '|' + f.lastModified; }

  /* ------------------------------------------------------------------ */
  /* Toasts & dialogs                                                   */
  /* ------------------------------------------------------------------ */
  function toast(message, kind) {
    var box = $('#toasts');
    var node = el('div', { cls: 'toast ' + (kind || '') }, [
      icon(kind === 'err' || kind === 'warn' ? 'alert' : 'check'),
      el('span', { text: message })
    ]);
    box.appendChild(node);
    while (box.children.length > 4) box.removeChild(box.firstChild);
    setTimeout(function () {
      node.classList.add('is-leaving');
      setTimeout(function () { node.remove(); }, 260);
    }, kind === 'err' || kind === 'warn' ? 6500 : 4000);
  }

  /** Promise-based confirmation dialog. Resolves true on confirm. */
  function confirmDialog(opts) {
    var dlg = $('#dialog');
    $('#dialog-title').textContent = opts.title;
    $('#dialog-text').textContent = opts.text;
    $('#dialog-confirm').textContent = opts.confirm;
    $('#dialog-cancel').textContent = opts.cancel || t('dlg.cancel');
    if (typeof dlg.showModal !== 'function') {
      return Promise.resolve(window.confirm(opts.title + '\n\n' + opts.text));
    }
    return new Promise(function (resolve) {
      dlg.returnValue = '';
      dlg.addEventListener('close', function onClose() {
        dlg.removeEventListener('close', onClose);
        resolve(dlg.returnValue === 'confirm');
      });
      dlg.showModal();
      $('#dialog-cancel').focus();
    });
  }

  function copyText(text) {
    function fallback() {
      var ta = el('textarea', { attrs: { readonly: '', 'aria-hidden': 'true' } });
      ta.value = text;
      ta.style.position = 'fixed'; ta.style.opacity = '0'; ta.style.top = '0';
      document.body.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      ta.remove();
      return ok ? Promise.resolve() : Promise.reject(new Error('copy failed'));
    }
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).catch(fallback);
    }
    return fallback();
  }

  /* ------------------------------------------------------------------ */
  /* Language                                                           */
  /* ------------------------------------------------------------------ */
  function applyLanguage() {
    document.documentElement.lang = state.lang;
    document.title = t('meta.title');
    $all('[data-i18n]').forEach(function (node) {
      var vars = null;
      if (node.dataset.i18nVars) { try { vars = JSON.parse(node.dataset.i18nVars); } catch (e) { vars = null; } }
      node.textContent = t(node.dataset.i18n, vars);
    });
    $all('[data-i18n-aria]').forEach(function (node) { node.setAttribute('aria-label', t(node.dataset.i18nAria)); });
    renderChecklist();
    renderFiles();
    updateIncidentStatus();
    updateCounters();
    $('#crumb-current').textContent = t('nav.' + state.view);
    $('#engine-val').textContent = H.hasWebCrypto() ? t('ov.p.engineWeb') : t('ov.p.engineFallback');
    $('#engine-dot').classList.toggle('is-warn', !H.hasWebCrypto());
    // Regenerate the draft in the new language only if the user has not edited it.
    if (state.draft.generated && !state.draft.edited) generateDraft();
    else updateDraftMeta();
    if (state.view === 'report') renderReport();
    updateStats();
  }

  function setLanguage(lang) {
    state.lang = lang === 'hi' ? 'hi' : 'en';
    try { localStorage.setItem(LANG_KEY, state.lang); } catch (e) { /* storage may be blocked */ }
    applyLanguage();
  }

  /* ------------------------------------------------------------------ */
  /* Navigation                                                         */
  /* ------------------------------------------------------------------ */
  var mobileMQ = window.matchMedia('(max-width: 1024px)');

  function setSidebar(open) {
    var sb = $('#sidebar');
    sb.classList.toggle('is-open', open);
    $('#scrim').hidden = !open;
    $('#menu-btn').setAttribute('aria-expanded', String(open));
    sb.inert = mobileMQ.matches && !open;
    if (open) $('.nav-link[aria-current="page"]', sb) && $('.nav-link[aria-current="page"]', sb).focus();
  }

  function showView(name, opts) {
    if (VIEWS.indexOf(name) === -1) name = 'overview';
    var changed = state.view !== name;
    state.view = name;
    VIEWS.forEach(function (v) { $('#view-' + v).hidden = v !== name; });
    $all('.nav-link').forEach(function (a) {
      if (a.dataset.nav === name) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    $('#crumb-current').textContent = t('nav.' + name);
    if (mobileMQ.matches) setSidebar(false);

    if (name === 'report') {
      renderReport();
      if (state.files.length || state.incident) { state.reportViewed = true; }
    }
    if (name === 'draft') {
      if (!state.draft.generated) generateDraft();
      $('#dr-noinc').hidden = !!state.incident;
    }
    updateStats();
    if (changed && !(opts && opts.initial)) {
      window.scrollTo(0, 0);
      $('#main').focus({ preventScroll: true });
    }
  }

  function routeFromHash(initial) {
    var name = (location.hash || '#overview').slice(1);
    showView(name, { initial: initial });
  }

  /* ------------------------------------------------------------------ */
  /* Evidence vault                                                     */
  /* ------------------------------------------------------------------ */
  async function addFiles(list) {
    var incoming = Array.prototype.slice.call(list || []);
    if (!incoming.length) return;
    await restorePromise; // compare against saved evidence too
    var existing = {};
    state.files.forEach(function (f) { existing[f.key] = true; });

    var accepted = [], dup = [], unsupported = [], empty = [];
    incoming.forEach(function (f) {
      var key = fileKey(f);
      if (!isSupported(f)) { unsupported.push(f.name || '?'); return; }
      if (existing[key]) { dup.push(f.name); return; }
      existing[key] = true;
      if (f.size === 0) empty.push(f.name);
      accepted.push(f);
    });

    if (unsupported.length) toast(t('toast.unsupported', { names: unsupported.join(', ') }), 'warn');
    if (dup.length) toast(t('toast.duplicate', { names: dup.join(', ') }), 'warn');

    var large = accepted.filter(function (f) { return f.size > LARGE_FILE_BYTES; });
    if (large.length) {
      var total = large.reduce(function (s, f) { return s + f.size; }, 0);
      var ok = await confirmDialog({
        title: t('dlg.largeTitle'),
        text: t('dlg.largeText', { n: large.length, size: humanSize(total) }),
        confirm: t('dlg.largeContinue'),
        cancel: t('dlg.largeSkip')
      });
      if (!ok) {
        accepted = accepted.filter(function (f) { return f.size <= LARGE_FILE_BYTES; });
        toast(t('toast.largeSkipped', { names: large.map(function (f) { return f.name; }).join(', ') }), 'warn');
      }
    }
    if (!accepted.length) return;
    if (empty.length) toast(t('toast.empty', { names: empty.join(', ') }), 'warn');

    accepted.forEach(function (f) {
      state.files.push({
        id: nextId++, file: f, key: fileKey(f), name: f.name, type: f.type || '', size: f.size,
        lastModified: f.lastModified || 0, addedAt: Date.now(), status: 'queued', hash: null, error: null,
        progress: 0, engine: null, signal: { cancelled: false }, saved: 'pending', check: null
      });
    });
    toast(t('toast.added', { n: accepted.length }));
    afterFilesChanged();
    processQueue();
  }

  async function processQueue() {
    if (hashing) return;
    hashing = true;
    try {
      var item;
      while ((item = state.files.find(function (f) { return f.status === 'queued'; }))) {
        item.status = 'hashing';
        item.progress = 0;
        updateFileNode(item);
        var lastPaint = 0;
        var toSave = false;
        try {
          var res = await H.sha256File(item.file, {
            signal: item.signal,
            onProgress: function (p) {
              item.progress = p;
              var now = Date.now();
              if (now - lastPaint > 120 || p === 1) { lastPaint = now; paintProgress(item); }
            }
          });
          if (item.signal.cancelled) continue;
          item.hash = res.hex;
          item.engine = res.engine;
          item.status = 'done';
          // Same name and identical fingerprint as a file already in the vault: the same file again.
          // (Identical content under a different name is kept and flagged as identical.)
          var twin = state.files.find(function (f) {
            return f !== item && f.status === 'done' && f.hash === item.hash && f.name === item.name;
          });
          if (twin) {
            state.files = state.files.filter(function (f) { return f !== item; });
            toast(t('toast.duplicate', { names: item.name }), 'warn');
            afterFilesChanged();
            continue;
          }
          toSave = true;
        } catch (err) {
          if (item.signal.cancelled) continue;
          item.status = 'error';
          item.error = (err && err.name) ? err.name : 'Error';
          toast(t('toast.readError', { name: item.name }), 'err');
        }
        afterFilesChanged();
        if (toSave) await persistItem(item);
      }
    } finally {
      hashing = false;
    }
  }

  function afterFilesChanged() {
    renderFiles();
    if (!state.draft.edited) state.draft.generated = false;
    if (state.view === 'draft' && !state.draft.edited) generateDraft();
    if (state.view === 'report') renderReport();
    updateStats();
  }

  /* ---------- Saving on this device (IndexedDB via store.js) ---------- */
  async function persistItem(item) {
    if (!state.storeAvailable) { item.saved = 'off'; updateFileNode(item); return; }
    item.saved = 'saving';
    updateFileNode(item);
    try {
      await S.put({
        id: item.id, name: item.name, type: item.type, size: item.size, lastModified: item.lastModified,
        addedAt: item.addedAt, hash: item.hash, engine: item.engine, blob: item.file
      });
      if (item.signal.cancelled) { S.remove(item.id).catch(function () {}); return; } // removed while saving
      item.saved = 'saved';
      S.requestPersistence();
    } catch (err) {
      item.saved = 'failed';
      toast(t(S.isQuotaError(err) ? 'store.quota' : 'store.saveFailed', { name: item.name }), 'err');
    }
    updateFileNode(item);
    updateStorageInfo();
  }

  async function restoreSaved() {
    if (!state.storeAvailable) { showStoreMsg('store.unavailable'); return; }
    state.loading = true;
    renderFiles();
    var restored = 0;
    try {
      var recs = await S.getAll();
      recs.sort(function (a, b) { return (a.addedAt || 0) - (b.addedAt || 0) || a.id - b.id; });
      recs.forEach(function (rec) {
        if (!rec || typeof rec.id !== 'number' || !rec.blob) return;
        state.files.push({
          id: rec.id, file: rec.blob, key: rec.name + '|' + rec.size + '|' + rec.lastModified,
          name: rec.name, type: rec.type || '', size: rec.size, lastModified: rec.lastModified || 0,
          addedAt: rec.addedAt || 0, status: rec.hash ? 'done' : 'queued', hash: rec.hash || null, error: null,
          progress: rec.hash ? 1 : 0, engine: rec.engine || null, signal: { cancelled: false },
          saved: 'saved', check: rec.hash ? 'pending' : null
        });
        nextId = Math.max(nextId, rec.id + 1);
        restored++;
      });
    } catch (err) {
      state.storeAvailable = false;
      showStoreMsg('store.loadFailed');
    }
    state.loading = false;
    afterFilesChanged();
    if (restored) toast(t('store.restored', { n: restored }));
    processQueue();
    verifyRestored();
  }

  /** Re-fingerprint restored copies in the background to confirm they still match the saved fingerprint. */
  async function verifyRestored() {
    var list = state.files.filter(function (f) { return f.check === 'pending'; });
    for (var i = 0; i < list.length; i++) {
      var item = list[i];
      if (item.signal.cancelled) continue;
      try {
        var res = await H.sha256File(item.file, { signal: item.signal });
        if (item.signal.cancelled) continue;
        item.check = res.hex === item.hash ? 'ok' : 'mismatch';
      } catch (err) {
        if (item.signal.cancelled) continue;
        item.check = 'unreadable';
      }
      if (item.check !== 'ok') toast(t('store.' + item.check, { name: item.name }), 'err');
      updateFileNode(item);
    }
  }

  function showStoreMsg(key) {
    var box = $('#vault-store-msg');
    if (!box) return;
    $('[data-store-msg]', box).dataset.i18n = key;
    $('[data-store-msg]', box).textContent = t(key);
    box.hidden = false;
  }

  function updateStorageInfo() {
    var out = $('#vault-storage');
    if (!out) return;
    if (!state.storeAvailable) { out.textContent = t('store.tabOnlyAll'); return; }
    var saved = state.files.filter(function (f) { return f.saved === 'saved'; });
    var total = saved.reduce(function (s, f) { return s + f.size; }, 0);
    var text = t('store.summary', { n: saved.length, size: humanSize(total) });
    out.textContent = text;
    S.estimate().then(function (est) {
      if (est && est.quota) out.textContent = text + ' ' + t('store.free', { size: humanSize(Math.max(0, est.quota - (est.usage || 0))) });
    });
  }

  function storageNote(item) {
    var map = null;
    if (item.check === 'mismatch') map = ['bad', 'alert', 'store.mismatch'];
    else if (item.check === 'unreadable') map = ['bad', 'alert', 'store.unreadable'];
    else if (item.saved === 'saving') map = ['', 'info', 'store.saving'];
    else if (item.saved === 'saved') map = ['saved', 'check', item.check === 'ok' ? 'store.savedChecked' : 'store.saved'];
    else if (item.saved === 'failed') map = ['bad', 'alert', 'store.notSaved'];
    else if (item.saved === 'off') map = ['', 'info', 'store.tabOnly'];
    if (!map) return null;
    return el('p', { cls: 'file-note store-note' + (map[0] ? ' ' + map[0] : '') }, [icon(map[1]), el('span', { text: t(map[2], { name: item.name }) })]);
  }

  async function clearSaved() {
    if (!state.storeAvailable) return true;
    try { await S.clear(); return true; }
    catch (err) { toast(t('store.clearFailed'), 'err'); return false; }
  }

  function duplicatesOf(item) {
    if (item.status !== 'done') return [];
    return state.files.filter(function (f) { return f !== item && f.status === 'done' && f.hash === item.hash; })
      .map(function (f) { return f.name; });
  }

  function statusChip(item) {
    var map = {
      queued: ['chip', 'vault.status.queued'],
      hashing: ['chip chip-teal', 'vault.status.hashing'],
      done: ['chip chip-ok', 'vault.status.done'],
      error: ['chip chip-err', 'vault.status.error']
    }[item.status];
    var chip = el('span', { cls: map[0] + ' status' });
    if (item.status === 'hashing') chip.appendChild(el('span', { cls: 'spinner', attrs: { 'aria-hidden': 'true' } }));
    if (item.status === 'done') chip.appendChild(icon('check'));
    if (item.status === 'error') chip.appendChild(icon('alert'));
    var label = t(map[1]);
    if (item.status === 'hashing' && item.progress > 0 && item.progress < 1) label += ' ' + Math.round(item.progress * 100) + '%';
    chip.appendChild(el('span', { cls: 'status-text', text: label }));
    return chip;
  }

  function buildFileNode(item) {
    var li = el('li', { cls: 'file', attrs: { 'data-id': String(item.id) } });
    var modified = fmtDateTime(item.lastModified) || t('rep.notProvided');

    var removeBtn = el('button', {
      cls: 'icon-btn file-remove', attrs: { type: 'button', 'aria-label': t('vault.removeLabel', { name: item.name }), title: t('vault.remove') },
      on: { click: function () { removeFile(item.id); } }
    }, [icon('trash')]);

    li.appendChild(el('div', { cls: 'file-top' }, [
      el('span', { cls: 'file-icon' }, [icon(fileKind(item))]),
      el('div', { cls: 'file-main' }, [
        el('div', { cls: 'file-name', text: item.name, attrs: { title: item.name } }),
        el('div', { cls: 'file-meta' }, [
          el('span', {}, [t('vault.meta.type') + ': ', el('b', { text: typeLabel(item) })]),
          el('span', {}, [t('vault.meta.size') + ': ', el('b', { text: humanSize(item.size) })]),
          el('span', {}, [t('vault.meta.modified') + ': ', el('b', { text: modified })])
        ])
      ]),
      el('div', { cls: 'file-side' }, [statusChip(item), removeBtn])
    ]));

    if (item.status === 'hashing' || item.status === 'queued') {
      var bar = el('div', { cls: 'bar progress-line', attrs: { 'aria-hidden': 'true' } }, [el('span')]);
      bar.firstChild.style.width = Math.round((item.progress || 0) * 100) + '%';
      li.appendChild(bar);
    }

    if (item.status === 'done') {
      var copyBtn = el('button', {
        cls: 'btn btn-sm hash-copy', attrs: { type: 'button', 'aria-label': t('vault.copy') + ' — ' + item.name }
      }, [icon('copy'), el('span', { text: t('vault.copy') })]);
      copyBtn.addEventListener('click', function () {
        copyText(item.hash).then(function () {
          copyBtn.classList.add('is-done');
          copyBtn.lastChild.textContent = t('vault.copied');
          copyBtn.replaceChild(icon('check'), copyBtn.firstChild);
          setTimeout(function () {
            copyBtn.classList.remove('is-done');
            copyBtn.lastChild.textContent = t('vault.copy');
            copyBtn.replaceChild(icon('copy'), copyBtn.firstChild);
          }, 1800);
        }, function () { toast(t('toast.copyFailed'), 'err'); });
      });
      li.appendChild(el('div', { cls: 'hash-box' }, [
        el('span', { cls: 'hash-label', text: 'SHA-256' }),
        el('code', { cls: 'hash-value', text: item.hash, attrs: { 'aria-label': t('vault.hashLabel') } }),
        copyBtn
      ]));
      var same = duplicatesOf(item);
      if (same.length) {
        li.appendChild(el('p', { cls: 'file-note dup' }, [icon('info'), el('span', { text: t('vault.sameAs', { names: same.join(', ') }) })]));
      }
      if (item.engine === 'incremental' && item.size > H.WEBCRYPTO_MAX_BYTES) {
        li.appendChild(el('p', { cls: 'file-note' }, [icon('info'), el('span', { text: t('vault.engineFallback') })]));
      }
    }

    var note = storageNote(item);
    if (note) li.appendChild(note);

    if (item.status === 'error') {
      li.appendChild(el('div', { cls: 'file-error' }, [
        el('span', { text: t('toast.readError', { name: item.name }) }),
        el('button', {
          cls: 'btn btn-ghost btn-sm', text: t('vault.retry'), attrs: { type: 'button' },
          on: { click: function () { item.status = 'queued'; item.error = null; updateFileNode(item); processQueue(); } }
        })
      ]));
    }
    return li;
  }

  function updateFileNode(item) {
    var old = $('#file-list li[data-id="' + item.id + '"]');
    if (!old) return;
    var fresh = buildFileNode(item);
    fresh.classList.add('no-anim');
    old.replaceWith(fresh);
  }

  function paintProgress(item) {
    var li = $('#file-list li[data-id="' + item.id + '"]');
    if (!li) return;
    var bar = $('.progress-line > span', li);
    if (bar) bar.style.width = Math.round(item.progress * 100) + '%';
    var label = $('.status-text', li);
    if (label && item.progress > 0 && item.progress < 1) label.textContent = t('vault.status.hashing') + ' ' + Math.round(item.progress * 100) + '%';
  }

  function renderFiles() {
    var list = $('#file-list');
    var existingIds = {};
    $all('li[data-id]', list).forEach(function (li) { existingIds[li.dataset.id] = li; });
    var frag = document.createDocumentFragment();
    state.files.forEach(function (item) {
      var node = buildFileNode(item);
      if (existingIds[item.id]) node.classList.add('no-anim');
      frag.appendChild(node);
    });
    list.replaceChildren(frag);

    var n = state.files.length;
    $('#vault-loading').hidden = !state.loading;
    $('#vault-empty').hidden = n > 0 || state.loading;
    $('#vault-count').textContent = t('vault.count', { n: n });
    $('#copy-all').disabled = !state.files.some(function (f) { return f.status === 'done'; });
    $('#clear-all').disabled = n === 0 || state.loading;
    updateStorageInfo();
    var badge = $('#nav-badge-vault');
    badge.hidden = n === 0;
    badge.textContent = String(n);
  }

  function removeFile(id) {
    var item = state.files.find(function (f) { return f.id === id; });
    if (!item) return;
    item.signal.cancelled = true;
    var li = $('#file-list li[data-id="' + id + '"]');
    if (state.storeAvailable) {
      S.remove(id).catch(function () { toast(t('store.removeFailed', { name: item.name }), 'err'); });
    }
    var finish = function () {
      state.files = state.files.filter(function (f) { return f.id !== id; });
      afterFilesChanged();
      toast(t('toast.removed', { name: item.name }));
      var next = $('#file-list .file-remove') || $('#choose-btn');
      if (next) next.focus();
    };
    if (li && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      li.classList.add('is-leaving');
      setTimeout(finish, 200);
    } else finish();
  }

  async function clearAllFiles() {
    if (!state.files.length) return;
    var ok = await confirmDialog({ title: t('dlg.clearTitle'), text: t('dlg.clearText'), confirm: t('dlg.clearConfirm') });
    if (!ok) return;
    state.files.forEach(function (f) { f.signal.cancelled = true; });
    state.files = [];
    afterFilesChanged();
    if (await clearSaved()) toast(t('toast.cleared'));
  }

  function copyAllHashes() {
    var done = state.files.filter(function (f) { return f.status === 'done'; });
    if (!done.length) { toast(t('toast.noHashes'), 'warn'); return; }
    var text = done.map(function (f) { return f.name + '\nSHA-256: ' + f.hash; }).join('\n\n');
    copyText(text).then(function () { toast(t('toast.copied')); }, function () { toast(t('toast.copyFailed'), 'err'); });
  }

  /* ------------------------------------------------------------------ */
  /* Incident form                                                      */
  /* ------------------------------------------------------------------ */
  var FIELDS = ['what', 'platform', 'date', 'time', 'urls', 'account', 'notes'];
  function field(name) { return $('#f-' + name); }

  function readForm() {
    return {
      what: field('what').value.trim(),
      platform: field('platform').value.trim(),
      date: field('date').value,
      time: field('time').value,
      urlsRaw: field('urls').value,
      account: field('account').value.trim(),
      notes: field('notes').value.trim()
    };
  }

  function validate(v) {
    var errors = {};
    if (!v.what) errors.what = t('err.whatRequired');
    else if (v.what.length < 20) errors.what = t('err.whatShort');
    else if (v.what.length > 4000) errors.what = t('err.tooLong', { max: 4000 });

    if (!v.platform) errors.platform = t('err.platformRequired');
    else if (v.platform.length > 100) errors.platform = t('err.tooLong', { max: 100 });

    if (field('date').validity && field('date').validity.badInput) errors.date = t('err.dateInvalid');
    else if (v.date) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(v.date)) errors.date = t('err.dateInvalid');
      else if (v.date > todayIso()) errors.date = t('err.dateFuture');
    }

    var urls = v.urlsRaw.split(/\r?\n/).map(function (s) { return s.trim(); }).filter(Boolean);
    if (urls.length > 10) errors.urls = t('err.urlTooMany');
    else {
      for (var i = 0; i < urls.length; i++) {
        var u = null;
        try { u = new URL(urls[i]); } catch (e) { u = null; }
        if (!u || (u.protocol !== 'http:' && u.protocol !== 'https:') || !u.hostname || (u.hostname.indexOf('.') === -1 && u.hostname !== 'localhost')) {
          var shown = urls[i].length > 60 ? urls[i].slice(0, 57) + '…' : urls[i];
          errors.urls = t('err.urlInvalid', { line: shown });
          break;
        }
      }
    }
    if (v.account.length > 300) errors.account = t('err.tooLong', { max: 300 });
    if (v.notes.length > 2000) errors.notes = t('err.tooLong', { max: 2000 });
    return { errors: errors, urls: urls };
  }

  function showErrors(errors) {
    FIELDS.forEach(function (name) {
      var input = field(name);
      var errEl = $('#f-' + name + '-err');
      var msg = errors[name] || '';
      if (errEl) errEl.textContent = msg;
      input.closest('.field').classList.toggle('has-error', !!msg);
      if (msg) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
    });
  }

  function onSubmitIncident(e) {
    e.preventDefault();
    var v = readForm();
    var res = validate(v);
    showErrors(res.errors);
    var firstBad = FIELDS.find(function (n) { return res.errors[n]; });
    if (firstBad) {
      field(firstBad).focus();
      toast(t('toast.fixErrors'), 'err');
      return;
    }
    state.incident = {
      what: v.what, platform: v.platform, date: v.date, time: v.time,
      urls: res.urls, account: v.account, notes: v.notes
    };
    field('urls').value = res.urls.join('\n');
    state.savedAt = new Date();
    state.incidentDirty = false;
    if (!state.draft.edited) state.draft.generated = false;
    updateIncidentStatus();
    updateStats();
    toast(t('toast.saved'));
  }

  async function clearIncident() {
    var hasData = state.incident || FIELDS.some(function (n) { return field(n).value; });
    if (!hasData) return;
    var ok = await confirmDialog({ title: t('dlg.formTitle'), text: t('dlg.formText'), confirm: t('dlg.formConfirm') });
    if (!ok) return;
    resetIncident();
    toast(t('toast.formCleared'));
  }

  function resetIncident() {
    $('#incident-form').reset();
    showErrors({});
    state.incident = null;
    state.savedAt = null;
    state.incidentDirty = false;
    if (!state.draft.edited) state.draft.generated = false;
    updateCounters();
    updateIncidentStatus();
    updateStats();
  }

  function updateIncidentStatus() {
    var chip = $('#inc-status');
    var dot = $('#nav-dot-incident');
    if (state.incidentDirty) {
      chip.className = 'chip chip-warn';
      chip.textContent = t('inc.unsaved');
    } else if (state.savedAt) {
      chip.className = 'chip chip-ok';
      chip.textContent = t('inc.savedAt', { time: state.savedAt.toLocaleTimeString(locale(), { hour: 'numeric', minute: '2-digit' }) });
    } else {
      chip.className = 'chip';
      chip.textContent = t('inc.notSaved');
    }
    dot.hidden = !state.incidentDirty;
  }

  function updateCounters() {
    $all('[data-counter-for]').forEach(function (c) {
      var input = $('#' + c.dataset.counterFor);
      c.textContent = t('inc.chars', { n: input.value.length, max: input.dataset.max });
    });
  }

  /* ------------------------------------------------------------------ */
  /* Report                                                             */
  /* ------------------------------------------------------------------ */
  function valueOrMissing(text, cls) {
    if (text && String(text).trim()) return el('div', { cls: cls || 'rp-text', text: text });
    return el('div', { cls: 'rp-missing', text: t('rep.notProvided') });
  }

  function renderReport() {
    var inc = state.incident || {};
    var paper = $('#report-paper');
    var now = new Date();
    var generated = fmtDateTime(now.getTime());

    // Notes shown on screen only (not printed)
    var notes = $('#report-notes');
    notes.replaceChildren();
    function note(key) {
      notes.appendChild(el('div', { cls: 'callout callout-info' }, [icon('info', 'callout-icon'), el('p', { text: t(key) })]));
    }
    if (!state.files.length) note('rep.warnNoEvidence');
    if (!state.incident) note('rep.warnNoIncident');
    if (state.files.some(function (f) { return f.status === 'queued' || f.status === 'hashing'; })) note('rep.warnPending');

    var mark = el('span', { cls: 'brand-mark' }, [icon('logo')]);
    var head = el('header', { cls: 'rp-head' }, [
      el('div', { cls: 'rp-brand' }, [mark, el('div', {}, [
        el('div', { cls: 'rp-title', text: 'Saakshyaa — ' + t('rep.docTitle') }),
        el('div', { cls: 'rp-sub', text: t('rep.docSub') })
      ])]),
      el('div', { cls: 'rp-gen' }, [el('strong', { text: t('rep.generatedAt') }), el('span', { text: generated })])
    ]);

    var s1 = el('section', { cls: 'rp-section' }, [el('h2', { text: t('rep.s1') }), valueOrMissing(inc.what)]);

    var urlsNode;
    if (inc.urls && inc.urls.length) {
      urlsNode = el('ul', {}, inc.urls.map(function (u) { return el('li', { text: u }); }));
    } else {
      urlsNode = el('span', { cls: 'rp-missing', text: t('rep.notProvided') });
    }
    function kvRow(label, valueNode) { return [el('dt', { text: label }), el('dd', {}, [valueNode])]; }
    function plain(v) { return v ? el('span', { text: v }) : el('span', { cls: 'rp-missing', text: t('rep.notProvided') }); }
    var dl = el('dl', { cls: 'rp-kv' });
    [].concat(
      kvRow(t('rep.platform'), plain(inc.platform)),
      kvRow(t('rep.dateNoticed'), plain(inc.date ? fmtIsoDate(inc.date) + ' (' + inc.date + ')' : '')),
      kvRow(t('rep.timeNoticed'), plain(inc.time ? fmtTime(inc.time) : '')),
      kvRow(t('rep.urls'), urlsNode),
      kvRow(t('rep.account'), plain(inc.account))
    ).forEach(function (n) { dl.appendChild(n); });
    var s2 = el('section', { cls: 'rp-section' }, [el('h2', { text: t('rep.s2') }), dl]);

    var s3 = el('section', { cls: 'rp-section' }, [el('h2', { text: t('rep.s3') }), valueOrMissing(inc.notes)]);

    var s4 = el('section', { cls: 'rp-section' }, [el('h2', { text: t('rep.s4') })]);
    if (!state.files.length) {
      s4.appendChild(el('p', { cls: 'rp-missing', text: t('rep.noFiles') }));
    } else {
      var table = el('table', { cls: 'rp-files' });
      table.appendChild(el('colgroup', {}, [
        el('col', { cls: 'c-no' }), el('col', { cls: 'c-file' }), el('col', { cls: 'c-type' }),
        el('col', { cls: 'c-size' }), el('col', { cls: 'c-mod' })
      ]));
      table.appendChild(el('thead', {}, [el('tr', {}, [
        el('th', { text: t('rep.col.no'), attrs: { scope: 'col' } }),
        el('th', { text: t('rep.col.file'), attrs: { scope: 'col' } }),
        el('th', { text: t('rep.col.type'), attrs: { scope: 'col' } }),
        el('th', { text: t('rep.col.size'), attrs: { scope: 'col' } }),
        el('th', { text: t('rep.col.modified'), attrs: { scope: 'col' } })
      ])]));
      state.files.forEach(function (f, i) {
        var hashCell;
        if (f.status === 'done') hashCell = el('span', { cls: 'rp-hash', text: f.hash });
        else if (f.status === 'error') hashCell = el('span', { cls: 'rp-missing', text: t('rep.hashFailed') });
        else hashCell = el('span', { cls: 'rp-missing', text: t('rep.hashPending') });
        table.appendChild(el('tbody', {}, [
          el('tr', {}, [
            el('td', { text: String(i + 1), attrs: { rowspan: '2' } }),
            el('td', { text: f.name }),
            el('td', { text: typeLabel(f) }),
            el('td', {}, [el('span', { text: humanSize(f.size) }), el('br'), el('small', { text: exactBytes(f.size) })]),
            el('td', { text: fmtDateTime(f.lastModified) || t('rep.notProvided') })
          ]),
          el('tr', { cls: 'rp-hash-row' }, [
            el('td', { attrs: { colspan: '4' } }, [el('span', { cls: 'rp-hash-label', text: t('rep.col.hash') }), hashCell])
          ])
        ]));
      });
      s4.appendChild(table);
      var doneCount = state.files.filter(function (f) { return f.status === 'done'; }).length;
      s4.appendChild(el('p', { cls: 'rp-count', text: t('rep.filesCount', { n: state.files.length, h: doneCount }) }));
    }

    var s5 = el('section', { cls: 'rp-section' }, [el('h2', { text: t('rep.s5') }), el('ul', { cls: 'rp-list' }, [
      el('li', { text: t('rep.about1') }), el('li', { text: t('rep.about2') }),
      el('li', { text: t('rep.about3') }), el('li', { text: t('rep.about4') })
    ])]);
    var s6 = el('section', { cls: 'rp-section' }, [el('h2', { text: t('rep.s6') }), el('ul', { cls: 'rp-list' }, [
      el('li', { text: t('disclaimer') }), el('li', { text: t('rep.disc2') }), el('li', { text: t('rep.disc3') })
    ]), el('footer', { cls: 'rp-foot' }, [
      el('span', { text: t('rep.page') }),
      el('span', { text: t('rep.generatedAt') + ': ' + generated })
    ])]);
    s6.classList.add('rp-last');

    paper.replaceChildren(head, el('p', { cls: 'rp-disclaimer-top', text: t('disclaimer') }), s1, s2, s3, s4, s5, s6);
  }

  function printReport() {
    renderReport();
    if (state.files.length || state.incident) state.reportViewed = true;
    updateStats();
    window.print();
  }

  /* ------------------------------------------------------------------ */
  /* Complaint draft                                                    */
  /* ------------------------------------------------------------------ */
  function generateDraft() {
    var text = T.buildComplaintDraft(state.incident, state.files, state.lang, fmt);
    $('#draft-text').value = text;
    state.draft = { text: text, edited: false, generated: true };
    updateDraftMeta();
    updateStats();
  }

  function updateDraftMeta() {
    var text = $('#draft-text').value;
    var placeholders = (text.match(/\[[^\]\n]{2,}\]/g) || []).length;
    var stateChip = $('#dr-state');
    if (state.draft.edited) { stateChip.className = 'chip chip-warn'; stateChip.textContent = t('dr.edited'); }
    else { stateChip.className = 'chip chip-teal'; stateChip.textContent = t('dr.generated'); }
    $('#dr-meta').textContent = t('dr.chars', { n: text.length.toLocaleString(locale()) }) + ' · ' + t('dr.placeholders', { n: placeholders });
    $('#dr-noinc').hidden = !!state.incident;
  }

  async function regenerateDraft() {
    if (state.draft.edited) {
      var ok = await confirmDialog({ title: t('dlg.regenTitle'), text: t('dlg.regenText'), confirm: t('dlg.regenConfirm') });
      if (!ok) return;
    }
    generateDraft();
    toast(t('toast.draftReset'));
  }

  /* ------------------------------------------------------------------ */
  /* Checklist                                                          */
  /* ------------------------------------------------------------------ */
  function renderChecklist() {
    var list = $('#checklist');
    var frag = document.createDocumentFragment();
    for (var i = 0; i < CHECK_ITEMS; i++) {
      (function (i) {
        var input = el('input', { attrs: { type: 'checkbox', id: 'ck-' + i } });
        input.checked = state.checklist[i];
        input.addEventListener('change', function () {
          state.checklist[i] = input.checked;
          label.classList.toggle('is-done', input.checked);
          updateChecklistProgress();
          updateStats();
        });
        var label = el('label', { cls: 'ck-item' + (state.checklist[i] ? ' is-done' : ''), attrs: { for: 'ck-' + i } }, [
          input,
          el('span', { cls: 'ck-box', attrs: { 'aria-hidden': 'true' } }, [icon('check')]),
          el('span', {}, [
            el('span', { cls: 'ck-num', text: String(i + 1).padStart(2, '0') }),
            el('span', { cls: 'ck-t', text: t('ck.' + (i + 1) + 't') }),
            el('span', { cls: 'ck-d', text: t('ck.' + (i + 1) + 'd') })
          ])
        ]);
        frag.appendChild(el('li', {}, [label]));
      })(i);
    }
    list.replaceChildren(frag);
    updateChecklistProgress();
  }

  function updateChecklistProgress() {
    var n = state.checklist.filter(Boolean).length;
    $('#ck-progress').textContent = t('ck.progress', { n: n, total: CHECK_ITEMS });
    $('#ck-bar').style.width = Math.round(n / CHECK_ITEMS * 100) + '%';
  }

  /* ------------------------------------------------------------------ */
  /* Dashboard                                                          */
  /* ------------------------------------------------------------------ */
  function updateStats() {
    var files = state.files;
    var done = files.filter(function (f) { return f.status === 'done'; }).length;
    var steps = {
      evidence: files.length > 0,
      hashes: files.length > 0 && done === files.length,
      incident: !!state.incident,
      report: state.reportViewed,
      draft: state.draft.generated && !!state.incident
    };
    var keys = Object.keys(steps);
    var count = keys.filter(function (k) { return steps[k]; }).length;
    var pct = Math.round(count / keys.length * 100);

    $('#stat-files').textContent = String(files.length);
    $('#stat-hashes').textContent = String(done);
    $('#stat-progress').textContent = pct + '%';
    $('#stat-ring').style.setProperty('--p', String(pct));
    $('#progress-bar').style.width = pct + '%';
    $('#stat-checklist').textContent = state.checklist.filter(Boolean).length + '/' + CHECK_ITEMS;
    keys.forEach(function (k) { $('#progress-steps li[data-step="' + k + '"]').classList.toggle('done', steps[k]); });
  }

  async function clearEverything() {
    var ok = await confirmDialog({ title: t('dlg.everythingTitle'), text: t('dlg.everythingText'), confirm: t('dlg.everythingConfirm') });
    if (!ok) return;
    state.files.forEach(function (f) { f.signal.cancelled = true; });
    state.files = [];
    var storeCleared = await clearSaved();
    resetIncident();
    state.reportViewed = false;
    state.draft = { text: '', edited: false, generated: false };
    $('#draft-text').value = '';
    state.checklist = new Array(CHECK_ITEMS).fill(false);
    renderChecklist();
    afterFilesChanged();
    if (storeCleared) toast(t('toast.everythingCleared'));
  }

  /* ------------------------------------------------------------------ */
  /* Wiring                                                             */
  /* ------------------------------------------------------------------ */
  function hasFiles(e) {
    var types = e.dataTransfer && e.dataTransfer.types;
    return !!types && Array.prototype.indexOf.call(types, 'Files') !== -1;
  }

  function wire() {
    // Navigation
    window.addEventListener('hashchange', function () { routeFromHash(false); });
    $('#menu-btn').addEventListener('click', function () { setSidebar(true); });
    $('#sidebar-close').addEventListener('click', function () { setSidebar(false); $('#menu-btn').focus(); });
    $('#scrim').addEventListener('click', function () { setSidebar(false); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && $('#sidebar').classList.contains('is-open')) { setSidebar(false); $('#menu-btn').focus(); }
    });
    var onMQ = function () { setSidebar(false); };
    if (mobileMQ.addEventListener) mobileMQ.addEventListener('change', onMQ); else mobileMQ.addListener(onMQ);

    $('#lang-btn').addEventListener('click', function () { setLanguage(state.lang === 'en' ? 'hi' : 'en'); });

    // Vault
    var input = $('#file-input');
    var dz = $('#dropzone');
    $('#choose-btn').addEventListener('click', function () { input.click(); });
    dz.addEventListener('click', function (e) { if (e.target === dz || e.target.closest('.drop-icon, .drop-title, .drop-hint, .drop-or')) input.click(); });
    input.addEventListener('change', function () { addFiles(input.files); input.value = ''; });

    var depth = 0;
    dz.addEventListener('dragenter', function (e) { if (!hasFiles(e)) return; e.preventDefault(); depth++; dz.classList.add('is-over'); });
    dz.addEventListener('dragover', function (e) { if (!hasFiles(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; });
    dz.addEventListener('dragleave', function () { depth = Math.max(0, depth - 1); if (!depth) dz.classList.remove('is-over'); });
    dz.addEventListener('drop', function (e) {
      e.preventDefault(); e.stopPropagation();
      depth = 0; dz.classList.remove('is-over');
      addFiles(e.dataTransfer.files);
    });
    // Stop the browser from opening a file dropped elsewhere; treat it as evidence instead.
    window.addEventListener('dragover', function (e) { if (hasFiles(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } });
    window.addEventListener('drop', function (e) {
      if (!hasFiles(e)) return;
      e.preventDefault();
      if (state.view !== 'vault') location.hash = '#vault';
      addFiles(e.dataTransfer.files);
    });

    $('#copy-all').addEventListener('click', copyAllHashes);
    $('#clear-all').addEventListener('click', clearAllFiles);
    $('#clear-everything').addEventListener('click', clearEverything);

    // Incident
    var form = $('#incident-form');
    form.addEventListener('submit', onSubmitIncident);
    form.addEventListener('input', function (e) {
      state.incidentDirty = true;
      updateIncidentStatus();
      updateCounters();
      var name = e.target.name;
      if (name) {
        var errEl = $('#f-' + name + '-err');
        if (errEl && errEl.textContent) { errEl.textContent = ''; e.target.closest('.field').classList.remove('has-error'); e.target.removeAttribute('aria-invalid'); }
      }
    });
    $('#inc-clear').addEventListener('click', clearIncident);
    field('date').max = todayIso();

    // Report
    $('#rep-refresh').addEventListener('click', function () { renderReport(); state.reportViewed = !!(state.files.length || state.incident); updateStats(); });
    $('#rep-print').addEventListener('click', printReport);
    window.addEventListener('beforeprint', renderReport);

    // Draft
    var draft = $('#draft-text');
    draft.addEventListener('input', function () {
      state.draft.text = draft.value;
      state.draft.edited = true;
      state.draft.generated = true;
      updateDraftMeta();
    });
    $('#dr-regen').addEventListener('click', regenerateDraft);
    $('#dr-copy').addEventListener('click', function () {
      copyText(draft.value).then(function () { toast(t('toast.copied')); }, function () { toast(t('toast.copyFailed'), 'err'); });
    });

    // Warn before leaving with work that is not saved on the device (incident, draft, unsaved files).
    window.addEventListener('beforeunload', function (e) {
      var unsavedFiles = state.files.some(function (f) { return f.saved !== 'saved'; });
      if (unsavedFiles || state.incident || state.incidentDirty || state.draft.edited) {
        e.preventDefault();
        e.returnValue = t('gen.leaveWarning');
        return e.returnValue;
      }
    });
  }

  function selfTest() {
    // Known SHA-256 test vectors (FIPS 180-4 examples) for the built-in engine.
    var ok = H.sha256String('abc') === 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad' &&
             H.sha256String('') === 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';
    if (!ok) console.error('Saakshyaa: SHA-256 self-test failed.');
    return ok;
  }

  function init() {
    var saved = null;
    try { saved = localStorage.getItem(LANG_KEY); } catch (e) { saved = null; }
    state.lang = saved === 'hi' ? 'hi' : 'en';
    selfTest();
    state.loading = state.storeAvailable; // avoid flashing the empty state before saved files load
    wire();
    applyLanguage();
    routeFromHash(true);
    setSidebar(false);
    restorePromise = restoreSaved();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
