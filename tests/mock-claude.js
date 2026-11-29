/* A stand-in for claude.ai's runtime, for testing the CRM page outside claude.ai.
   Implements the parts of claude.use("db" | "user" | "downloads") the page uses, with the
   documented semantics: set replaces, update merges nested objects (arrays replace) and
   requires the document to exist, snapshots are delivered asynchronously. */
(function () {
  "use strict";
  var store = {};
  var listeners = [];
  var mock = window.__mock = {
    store: store,
    readonly: false,
    canEdit: true,
    downloads: [],
    writes: 0,
    seed: function (path, data) { store[path] = clone(data); },
    get: function (path) { return store[path] ? clone(store[path]) : undefined; }
  };
  function clone(o) { return o === undefined ? undefined : JSON.parse(JSON.stringify(o)); }
  function isObj(v) { return v && typeof v === "object" && !Array.isArray(v); }
  function merge(target, patch) {
    Object.keys(patch).forEach(function (k) {
      if (isObj(patch[k]) && isObj(target[k])) merge(target[k], patch[k]);
      else target[k] = clone(patch[k]);
    });
    return target;
  }
  function segs(p) { return p.split("/"); }
  function check(path, even) {
    var n = segs(path).length;
    if ((n % 2 === 0) !== even) throw new TypeError("bad path parity: " + path);
  }
  function snapDoc(path) {
    var e = store[path];
    return Object.freeze({ id: segs(path).pop(), exists: !!e, data: function () { return clone(e); }, metadata: { fromCache: false, hasPendingWrites: false } });
  }
  function collDocs(coll) {
    var depth = segs(coll).length + 1;
    return Object.keys(store).filter(function (p) { return p.indexOf(coll + "/") === 0 && segs(p).length === depth; }).sort();
  }
  var OPS = {
    "==": function (a, b) { return a === b; }, "!=": function (a, b) { return a !== b; },
    "<": function (a, b) { return a < b; }, "<=": function (a, b) { return a <= b; },
    ">": function (a, b) { return a > b; }, ">=": function (a, b) { return a >= b; },
    "in": function (a, b) { return b.indexOf(a) !== -1; }, "not-in": function (a, b) { return b.indexOf(a) === -1; },
    "array-contains": function (a, b) { return Array.isArray(a) && a.indexOf(b) !== -1; }
  };
  function runQuery(q) {
    var docs = collDocs(q.path).map(snapDoc).filter(function (d) {
      return q.filters.every(function (f) { var v = d.data()[f[0]]; return v !== undefined && OPS[f[1]](v, f[2]); });
    });
    if (q.order) {
      var f = q.order[0], dir = q.order[1] === "desc" ? -1 : 1;
      docs.sort(function (a, b) {
        var x = a.data()[f], y = b.data()[f];
        if (x === undefined) return 1; if (y === undefined) return -1;
        return x < y ? -dir : x > y ? dir : 0;
      });
    }
    if (q.lim) docs = docs.slice(0, q.lim);
    return { docs: docs, size: docs.length, empty: !docs.length, docChanges: function () { return []; }, metadata: { fromCache: false, hasPendingWrites: false } };
  }
  function notify() {
    setTimeout(function () {
      listeners.slice().forEach(function (l) { l.kind === "doc" ? l.next(snapDoc(l.path)) : l.next(runQuery(l.q)); });
    }, 0);
  }
  function deny() { return Promise.reject({ code: "invalid_argument", message: "write not allowed" }); }
  function docRef(path) {
    check(path, true);
    return {
      id: segs(path).pop(), path: path,
      get: function () { return Promise.resolve(snapDoc(path)); },
      set: function (d) {
        if (mock.readonly) return deny();
        if (!isObj(d)) return Promise.reject({ code: "invalid_argument", message: "body must be an object" });
        store[path] = clone(d); mock.writes++; notify(); return Promise.resolve();
      },
      update: function (d) {
        if (mock.readonly) return deny();
        if (!store[path]) return Promise.reject({ code: "invalid_argument", message: "update needs an existing document" });
        merge(store[path], d); mock.writes++; notify(); return Promise.resolve();
      },
      delete: function () {
        if (mock.readonly) return deny();
        delete store[path]; mock.writes++; notify(); return Promise.resolve();
      },
      onSnapshot: function (next) {
        var l = { kind: "doc", path: path, next: next };
        listeners.push(l);
        setTimeout(function () { next(snapDoc(path)); }, 0);
        return function () { var i = listeners.indexOf(l); if (i !== -1) listeners.splice(i, 1); };
      },
      collection: function (sub) { return collRef(path + "/" + sub); }
    };
  }
  function query(q) {
    return {
      where: function (f, op, v) { return query({ path: q.path, filters: q.filters.concat([[f, op, v]]), order: q.order, lim: q.lim }); },
      orderBy: function (f, dir) { return query({ path: q.path, filters: q.filters, order: [f, dir || "asc"], lim: q.lim }); },
      limit: function (n) { return query({ path: q.path, filters: q.filters, order: q.order, lim: n }); },
      get: function () { return Promise.resolve(runQuery(q)); },
      onSnapshot: function (next) {
        var l = { kind: "query", q: q, next: next };
        listeners.push(l);
        setTimeout(function () { next(runQuery(q)); }, 0);
        return function () { var i = listeners.indexOf(l); if (i !== -1) listeners.splice(i, 1); };
      }
    };
  }
  function collRef(path) {
    check(path, false);
    var c = query({ path: path, filters: [], order: null, lim: null });
    c.path = path;
    c.doc = function (id) { return docRef(path + "/" + (id || Math.random().toString(36).slice(2, 12))); };
    c.add = function (d) { var r = c.doc(); return r.set(d).then(function () { return r; }); };
    return c;
  }
  var db = Object.freeze({ doc: docRef, collection: collRef });
  var user = Object.freeze({
    isOwner: function () { return Promise.resolve(true); },
    canEdit: function () { return Promise.resolve(!!mock.canEdit && !mock.readonly); },
    can: function (name) { return Promise.resolve(name === "data.write" ? !mock.readonly : false); },
    id: function () { return Promise.resolve("u_test000000000000000000"); },
    me: function () { return Promise.resolve({ id: "u_test000000000000000000", name: "", email: null, isOwner: true, canEdit: true, avatarUrl: "", color: "#888" }); }
  });
  var downloads = Object.freeze({
    save: function (req) { mock.downloads.push({ filename: req.filename, data: String(req.data) }); return Promise.resolve({ status: "saved" }); }
  });
  var caps = { db: db, user: user, downloads: downloads };
  window.claude = { use: function (name) { return new Promise(function (res) { setTimeout(function () { res(caps[name] || null); }, 20); }); } };
})();
