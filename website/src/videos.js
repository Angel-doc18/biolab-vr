// The videos page (klass8.com/videos): the player, likes, downloads, the link,
// chapters and comments. The list and the counts come from the API (/v1/videos);
// the files are served from /media/videos/<slug>.mp4, .jpg and .vtt.
// A viewer is a random id kept in this browser, so a like can be taken back
// and a viewer can remove their own comment. No account and no tracking.
(function () {
  'use strict';
  var root = document.querySelector('[data-videos]');
  if (!root) return;
  var $ = function (sel) { return root.querySelector(sel); };

  function store(key, value) {
    try {
      if (value === undefined) return localStorage.getItem(key);
      localStorage.setItem(key, value);
    } catch (e) { /* private window: kept for this visit only */ }
    return null;
  }
  function randomId() {
    var a = new Uint8Array(18);
    crypto.getRandomValues(a);
    var s = '';
    for (var i = 0; i < a.length; i++) s += String.fromCharCode(a[i]);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  var viewer = store('k8-viewer');
  if (!viewer || !/^[A-Za-z0-9_-]{16,64}$/.test(viewer)) {
    viewer = randomId();
    store('k8-viewer', viewer);
  }

  var FOR = { student: 'For students', teacher: 'For teachers', parent: 'For parents', partner: 'For ambassadors and promoters', everyone: 'For everyone' };
  var videos = [];
  var liked = {};
  var current = null;
  var viewed = {};

  var esc = function (s) {
    return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  };
  var num = function (n) { return Number(n || 0).toLocaleString('en-GB'); };
  var plural = function (n, one, many) { return num(n) + ' ' + (Number(n) === 1 ? one : many); };
  var clock = function (s) {
    s = Math.max(0, Math.round(s));
    var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
    var mm = h ? String(m).padStart(2, '0') : String(m);
    return (h ? h + ':' : '') + mm + ':' + String(sec).padStart(2, '0');
  };
  var size = function (b) { return b >= 1e9 ? (b / 1e9).toFixed(1) + ' GB' : Math.max(1, Math.round(b / 1e6)) + ' MB'; };
  var ago = function (t) {
    var d = (Date.now() - t) / 1000;
    if (d < 60) return 'just now';
    if (d < 3600) return plural(Math.floor(d / 60), 'minute', 'minutes') + ' ago';
    if (d < 86400) return plural(Math.floor(d / 3600), 'hour', 'hours') + ' ago';
    if (d < 86400 * 30) return plural(Math.floor(d / 86400), 'day', 'days') + ' ago';
    return new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  };
  var file = function (v, ext) { return '/media/videos/' + v.slug + '.' + ext + '?v=' + v.version; };

  function api(path, body) {
    var opts = body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), keepalive: true } : {};
    return fetch('/v1/videos' + path, opts).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (data) {
        if (!r.ok) throw new Error(data.error || 'Something went wrong. Try again in a moment.');
        return data;
      });
    });
  }

  function note(text) {
    var n = $('[data-v-note]');
    n.textContent = text;
    n.hidden = !text;
  }

  // ---------- the list ----------
  function renderList() {
    $('[data-v-list]').innerHTML = videos.map(function (v) {
      var on = current && v.slug === current.slug;
      return '<li><a class="vrow' + (on ? ' is-on' : '') + '" href="#' + esc(v.slug) + '"' + (on ? ' aria-current="true"' : '') + '>' +
        '<span class="vrow__pic"><img src="' + file(v, 'jpg') + '" alt="" loading="lazy" width="160" height="90"><span class="vrow__len">' + clock(v.seconds) + '</span></span>' +
        '<span class="vrow__txt"><span class="vrow__t">' + esc(v.title) + '</span><span class="vrow__m">' + esc(FOR[v.audience] || FOR.everyone) + '</span>' +
        '<span class="vrow__m">' + plural(v.views, 'view', 'views') + '</span></span></a></li>';
    }).join('');
    $('[data-v-side]').hidden = videos.length < 2;
  }

  // ---------- the player and its details ----------
  function stats(v) {
    return plural(v.views, 'view', 'views') + '<span aria-hidden="true">,</span> ' + plural(v.downloads, 'download', 'downloads') + '<span class="vids__when">Added ' + esc(ago(v.publishedAt)) + '</span>';
  }

  function show(v, play) {
    current = v;
    note('');
    var frame = $('[data-v-frame]');
    frame.innerHTML = '<video controls playsinline preload="metadata" poster="' + file(v, 'jpg') + '">' +
      '<source src="' + file(v, 'mp4') + '" type="video/mp4">' +
      '<track kind="captions" src="' + file(v, 'vtt') + '" srclang="' + esc(v.lang) + '" label="' + (v.lang === 'fr' ? 'Français' : 'English') + '" default>' +
      '</video>';
    var video = frame.querySelector('video');
    video.addEventListener('timeupdate', function () {
      if (video.currentTime > 5 && !viewed[v.slug]) {
        viewed[v.slug] = true;
        api('/' + v.slug + '/view', { viewer: viewer }).then(function (r) { v.views = r.views; if (current === v) $('[data-v-stats]').innerHTML = stats(v); renderList(); }).catch(function () {});
      }
      markChapter(video.currentTime);
    });
    if (play) video.play().catch(function () {});

    $('[data-v-info]').hidden = false;
    openPanel(null);
    $('[data-v-for]').textContent = FOR[v.audience] || FOR.everyone;
    $('[data-v-title]').textContent = v.title;
    $('[data-v-stats]').innerHTML = stats(v);
    $('[data-v-sum]').textContent = v.summary || '';
    likeButton();
    var dl = $('[data-v-download]');
    dl.href = file(v, 'mp4');
    dl.setAttribute('download', 'Klass8 - ' + v.title.replace(/[\\/:*?"<>|]+/g, '') + '.mp4');
    dl.setAttribute('aria-label', 'Download (' + size(v.bytes) + ')');
    $('[data-v-share-text]').textContent = 'Share';

    var box = $('[data-v-chap-box]');
    box.hidden = !v.chapters.length;
    $('[data-v-open="about"]').hidden = !v.chapters.length && !v.summary;
    $('[data-v-chapters]').innerHTML = v.chapters.map(function (c, i) {
      return '<li><button type="button" data-t="' + c[0] + '" data-i="' + i + '"><span class="vch__t">' + clock(c[0]) + '</span><span>' + esc(c[1]) + '</span></button></li>';
    }).join('');

    document.title = v.title + ' | Klass8 videos';
    renderList();
    loadComments(v);
  }

  function openPanel(name) {
    root.querySelectorAll('[data-v-panel]').forEach(function (p) { p.hidden = p.getAttribute('data-v-panel') !== name; });
    root.querySelectorAll('[data-v-open]').forEach(function (b) { b.setAttribute('aria-expanded', b.getAttribute('data-v-open') === name ? 'true' : 'false'); });
  }

  $('[data-v-acts]').addEventListener('click', function (e) {
    var b = e.target.closest('[data-v-open]');
    if (!b) return;
    var name = b.getAttribute('data-v-open');
    var opening = b.getAttribute('aria-expanded') !== 'true';
    openPanel(opening ? name : null);
    if (opening) $('[data-v-panel="' + name + '"]').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });

  root.addEventListener('click', function (e) {
    var x = e.target.closest('[data-v-close]');
    if (!x) return;
    var name = x.closest('[data-v-panel]').getAttribute('data-v-panel');
    openPanel(null);
    $('[data-v-open="' + name + '"]').focus();
  });

  function badge(sel, n) {
    var el = $(sel);
    el.textContent = n > 999 ? '999+' : String(n);
    el.hidden = !n;
  }

  function markChapter(t) {
    if (!current || !current.chapters.length) return;
    var at = 0;
    current.chapters.forEach(function (c, i) { if (t >= c[0]) at = i; });
    root.querySelectorAll('[data-v-chapters] button').forEach(function (b) {
      if (Number(b.dataset.i) === at) b.setAttribute('aria-current', 'true');
      else b.removeAttribute('aria-current');
    });
  }

  $('[data-v-chapters]').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-t]');
    var video = $('[data-v-frame] video');
    if (!b || !video) return;
    video.currentTime = Number(b.dataset.t);
    video.play().catch(function () {});
    $('[data-v-stage]').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  // ---------- like, download, link ----------
  function likeButton() {
    var on = !!liked[current.slug];
    var b = $('[data-v-like]');
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    $('[data-v-like-text]').textContent = on ? 'Liked' : 'Like';
    badge('[data-v-like-n]', current.likes);
    b.setAttribute('aria-label', (on ? 'Liked' : 'Like') + (current.likes ? ', ' + plural(current.likes, 'like', 'likes') : ''));
  }

  $('[data-v-like]').addEventListener('click', function () {
    var v = current;
    if (!v) return;
    var on = !liked[v.slug];
    liked[v.slug] = on;
    v.likes = Math.max(0, v.likes + (on ? 1 : -1));
    likeButton();
    api('/' + v.slug + '/like', { viewer: viewer, on: on })
      .then(function (r) { v.likes = r.likes; if (current === v) { likeButton(); $('[data-v-stats]').innerHTML = stats(v); } })
      .catch(function (err) { liked[v.slug] = !on; v.likes = Math.max(0, v.likes + (on ? -1 : 1)); if (current === v) likeButton(); note(err.message); });
  });

  $('[data-v-download]').addEventListener('click', function () {
    var v = current;
    if (!v) return;
    note('The download has started. The video is ' + size(v.bytes) + ', so on mobile data it can take a while.');
    api('/' + v.slug + '/download', { viewer: viewer }).then(function (r) { v.downloads = r.downloads; if (current === v) $('[data-v-stats]').innerHTML = stats(v); }).catch(function () {});
  });

  $('[data-v-share]').addEventListener('click', function () {
    if (!current) return;
    var link = location.origin + '/videos#' + current.slug;
    if (navigator.share && window.matchMedia('(pointer: coarse)').matches) {
      navigator.share({ title: current.title + ' | Klass8', url: link }).catch(function () {});
      return;
    }
    var done = function () { $('[data-v-share-text]').textContent = 'Copied'; note('Link copied: ' + link); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(link).then(done, function () { note(link); });
    else note(link);
  });

  // ---------- comments ----------
  function renderComments(list) {
    $('[data-v-count]').textContent = list.length ? plural(list.length, 'comment', 'comments') : 'Comments';
    badge('[data-v-talk-n]', list.length);
    $('[data-v-open="talk"]').setAttribute('aria-label', list.length ? 'Comments, ' + plural(list.length, 'comment', 'comments') : 'Comments');
    $('[data-v-none]').hidden = list.length > 0;
    $('[data-v-comments]').innerHTML = list.map(function (c) {
      return '<li class="cmt"><div class="cmt__head"><span class="cmt__name">' + esc(c.name) + '</span><span class="cmt__when">' + esc(ago(c.at)) + '</span>' +
        (c.mine ? '<button class="cmt__del" type="button" data-del="' + esc(c.id) + '">Remove</button>' : '') + '</div><p class="cmt__body">' + esc(c.body) + '</p></li>';
    }).join('');
  }

  var comments = [];
  function loadComments(v) {
    comments = [];
    renderComments([]);
    fetch('/v1/videos/' + v.slug + '/comments?viewer=' + encodeURIComponent(viewer))
      .then(function (r) { return r.ok ? r.json() : { comments: [] }; })
      .then(function (d) { if (current === v) { comments = d.comments || []; renderComments(comments); } })
      .catch(function () {});
  }

  var form = $('[data-v-form]');
  form.elements.name.value = store('k8-comment-name') || '';
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var v = current;
    var err = $('[data-v-form-err]');
    var name = form.elements.name.value.trim();
    var body = form.elements.body.value.trim();
    err.hidden = true;
    if (name.length < 2) { err.textContent = 'Type your name (at least 2 letters).'; err.hidden = false; form.elements.name.focus(); return; }
    if (body.length < 2) { err.textContent = 'Type your comment first.'; err.hidden = false; form.elements.body.focus(); return; }
    var btn = form.querySelector('button[type="submit"]');
    btn.disabled = true;
    api('/' + v.slug + '/comments', { viewer: viewer, name: name, body: body })
      .then(function (r) {
        store('k8-comment-name', name);
        form.elements.body.value = '';
        comments.unshift(r.comment);
        renderComments(comments);
        v.comments = comments.length;
      })
      .catch(function (e2) { err.textContent = e2.message; err.hidden = false; })
      .then(function () { btn.disabled = false; });
  });

  $('[data-v-comments]').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-del]');
    if (!b || !current) return;
    if (b.dataset.sure !== '1') {
      b.dataset.sure = '1';
      b.textContent = 'Tap again to remove';
      return;
    }
    var id = b.dataset.del;
    api('/' + current.slug + '/comments/' + id + '/delete', { viewer: viewer })
      .then(function () { comments = comments.filter(function (c) { return c.id !== id; }); renderComments(comments); })
      .catch(function (err) { note(err.message); });
  });

  // ---------- start ----------
  function pick(play) {
    if (!videos.length) return;
    var slug = decodeURIComponent(location.hash.slice(1));
    var v = videos.filter(function (x) { return x.slug === slug; })[0] || videos[0];
    if (current && v.slug === current.slug) return;
    show(v, play);
  }
  window.addEventListener('hashchange', function () {
    pick(true);
    $('[data-v-stage]').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  fetch('/v1/videos?viewer=' + encodeURIComponent(viewer))
    .then(function (r) { if (!r.ok) throw new Error(); return r.json(); })
    .then(function (d) {
      videos = d.videos || [];
      (d.liked || []).forEach(function (s) { liked[s] = true; });
      if (!videos.length) {
        $('[data-v-wait]').textContent = 'The walkthroughs are being filmed on the real app. Each one appears here as soon as it is ready.';
        return;
      }
      pick(false);
    })
    .catch(function () {
      $('[data-v-wait]').textContent = 'The videos could not be loaded. Check your connection and reload the page.';
    });
})();
