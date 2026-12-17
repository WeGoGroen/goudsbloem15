/* Goudsbloem 15 – small renderer for the page templates in index.html.
   Templates use {{ holes }}, <sc-if value>, <sc-for list as> and onClick/onSubmit holes. */
(function () {
  'use strict';
  var HOLE = /\{\{([^}]+)\}\}/g;
  var WHOLE = /^\s*\{\{([^}]+)\}\}\s*$/;

  function get(scope, path) {
    path = path.trim();
    if (path === 'true') return true;
    if (path === 'false') return false;
    if (/^-?\d+(\.\d+)?$/.test(path)) return +path;
    var v = scope, keys = path.split('.');
    for (var i = 0; i < keys.length; i++) { if (v == null) return undefined; v = v[keys[i]]; }
    return v;
  }
  function fill(text, scope) {
    return text.replace(HOLE, function (m, p) { var v = get(scope, p); return v == null ? '' : v; });
  }
  function each(nodes, fn) { for (var i = 0; i < nodes.length; i++) fn(nodes[i]); }

  function build(node, scope, out) {
    if (node.nodeType === 3) { out.appendChild(document.createTextNode(fill(node.nodeValue, scope))); return; }
    if (node.nodeType !== 1) return;
    var tag = node.localName, m;
    if (tag === 'sc-if') {
      m = WHOLE.exec(node.getAttribute('value') || '');
      if (m && get(scope, m[1])) each(node.childNodes, function (c) { build(c, scope, out); });
      return;
    }
    if (tag === 'sc-for') {
      m = WHOLE.exec(node.getAttribute('list') || '');
      var list = (m && get(scope, m[1])) || [], as = node.getAttribute('as') || 'item';
      list.forEach(function (item, i) {
        var sc = Object.create(scope); sc[as] = item; sc.$index = i;
        each(node.childNodes, function (c) { build(c, sc, out); });
      });
      return;
    }
    var el = node.cloneNode(false);
    el.__on = null;
    each(Array.prototype.slice.call(node.attributes), function (a) {
      var n = a.name, v = a.value, w = WHOLE.exec(v);
      if (/^on[a-z]+$/.test(n)) {
        el.removeAttribute(n);
        if (w) { (el.__on || (el.__on = {}))[n.slice(2)] = get(scope, w[1]); }
        return;
      }
      if (n.indexOf('hint-') === 0) { el.removeAttribute(n); return; }
      if (w) {
        var val = get(scope, w[1]);
        if (val === false || val == null) el.removeAttribute(n);
        else if (val === true) el.setAttribute(n, '');
        else el.setAttribute(n, val);
      } else if (v.indexOf('{{') >= 0) {
        el.setAttribute(n, fill(v, scope));
      }
    });
    out.appendChild(el);
    if (!el.hasAttribute('data-static')) each(node.childNodes, function (c) { build(c, scope, el); });
  }

  function morphChildren(a, b) {
    var ac = Array.prototype.slice.call(a.childNodes), bc = Array.prototype.slice.call(b.childNodes), i;
    for (i = 0; i < bc.length; i++) {
      var x = ac[i], y = bc[i];
      if (!x) a.appendChild(y);
      else if (x.nodeType === y.nodeType && x.nodeName === y.nodeName) morph(x, y);
      else a.replaceChild(y, x);
    }
    for (i = bc.length; i < ac.length; i++) a.removeChild(ac[i]);
  }
  function morph(a, b) {
    if (a.nodeType !== 1) { if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue; return; }
    a.__on = b.__on;
    if (a.hasAttribute('data-static')) return;
    each(Array.prototype.slice.call(a.attributes), function (at) { if (!b.hasAttribute(at.name)) a.removeAttribute(at.name); });
    each(Array.prototype.slice.call(b.attributes), function (at) { if (a.getAttribute(at.name) !== at.value) a.setAttribute(at.name, at.value); });
    morphChildren(a, b);
  }

  /* ---------- live map ---------- */
  var HOME = [52.3806996, 4.8857818];
  var PLACES = {
    'Noordermarkt': [52.3797, 4.8866], 'Lindengracht': [52.3803, 4.8826], 'Brouwersgracht': [52.3814, 4.8882],
    'Haarlemmerdijk': [52.3840, 4.8850], 'Westerpark · Westergas': [52.3864, 4.8735], 'Westerstraat': [52.3787, 4.8812],
    'Anne Frank Huis · Westerkerk': [52.3750, 4.8839], 'De 9 Straatjes': [52.3700, 4.8848], 'Dam · Koninklijk Paleis': [52.3731, 4.8915],
    'Centraal Station': [52.3791, 4.9003], 'Nieuwmarkt': [52.3725, 4.9003], 'Bloemenmarkt': [52.3667, 4.8911],
    'Rembrandtplein': [52.3660, 4.8963], 'Leidseplein': [52.3641, 4.8828], 'Rijksmuseum': [52.3600, 4.8852],
    'Van Gogh Museum': [52.3584, 4.8811], 'Vondelpark': [52.3596, 4.8740], 'Foodhallen': [52.3672, 4.8683],
    'A’DAM Toren · EYE': [52.3842, 4.9022], 'NEMO': [52.3741, 4.9123], 'Artis': [52.3660, 4.9165],
    'H’ART Museum': [52.3653, 4.9026], 'Waterlooplein': [52.3682, 4.9018]
  };
  var mapState = null;

  function syncMap(root, comp, vals) {
    var el = root.querySelector('[data-map]');
    if (!el || !window.L || !vals.spots) return;
    if (!mapState || mapState.el !== el) {
      var map = L.map(el, { scrollWheelZoom: false, zoomControl: true, attributionControl: true }).setView([52.3722, 4.8905], 14);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
      }).addTo(map);
      [400, 800, 1200].forEach(function (r) {
        L.circle(HOME, { radius: r, color: '#0a0a0a', weight: 1.2, dashArray: '2 6', fill: false, interactive: false }).addTo(map);
      });
      L.marker(HOME, { interactive: false, zIndexOffset: 1000, icon: L.divIcon({ className: '', iconSize: [30, 30], iconAnchor: [15, 15], html: '<div class="gb-home"></div>' }) })
        .bindTooltip('GOUDSBLOEM 15', { permanent: true, direction: 'top', offset: [0, -14], className: 'gb-tip' }).addTo(map);
      var markers = {};
      vals.spots.forEach(function (sp) {
        var ll = PLACES[sp.name]; if (!ll) return;
        var mk = L.marker(ll, { title: sp.name, icon: L.divIcon({ className: '', iconSize: [28, 28], iconAnchor: [14, 14], html: '<div class="gb-hs">' + sp.n + '</div>' }) }).addTo(map);
        mk.on('click', function () { comp.setState({ spot: comp.state.spot === sp.n ? 0 : sp.n }); });
        markers[sp.n] = mk;
      });
      mapState = { el: el, map: map, markers: markers, spot: 0 };
      setTimeout(function () { map.invalidateSize(); }, 200);
    }
    var spot = comp.state.spot || 0;
    if (spot !== mapState.spot) {
      Object.keys(mapState.markers).forEach(function (n) {
        var node = mapState.markers[n].getElement();
        if (node) node.firstChild.className = 'gb-hs' + (+n === spot ? ' on' : '');
        mapState.markers[n].setZIndexOffset(+n === spot ? 900 : 0);
      });
      if (spot && mapState.markers[spot]) mapState.map.flyTo(mapState.markers[spot].getLatLng(), 16, { duration: 0.8 });
      else mapState.map.flyTo([52.3722, 4.8905], 14, { duration: 0.8 });
      mapState.spot = spot;
    }
  }

  /* ---------- mounting ---------- */
  var root = document.getElementById('app');
  var mq = window.matchMedia('(max-width: 767px)');
  var current = null;

  function mount() {
    var kind = mq.matches ? 'm' : 'd';
    if (current === kind) return;
    current = kind; mapState = null;
    document.getElementById('css-d').media = kind === 'd' ? 'all' : 'not all';
    document.getElementById('css-m').media = kind === 'm' ? 'all' : 'not all';
    root.setAttribute('data-k', kind);
    root.textContent = '';
    var tpl = document.getElementById('tpl-' + kind).content;
    var comp = new GB.components[kind]({});
    function render() {
      var vals = comp.renderVals(), next = document.createElement('div');
      each(tpl.childNodes, function (c) { build(c, vals, next); });
      morphChildren(root, next);
      syncMap(root, comp, vals);
    }
    comp.__render = render;
    root.__comp = comp;
    render();
    if (typeof comp.componentDidMount === 'function') comp.componentDidMount();
  }

  function dispatch(type) {
    root.addEventListener(type, function (e) {
      var n = e.target;
      while (n && n !== root) {
        if (n.__on && typeof n.__on[type] === 'function') { n.__on[type](e); return; }
        n = n.parentNode;
      }
    });
  }
  dispatch('click'); dispatch('submit');
  if (mq.addEventListener) mq.addEventListener('change', mount); else mq.addListener(mount);
  mount();
})();
