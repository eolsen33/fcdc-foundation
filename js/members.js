/* FCDC HOPE Foundation — members and volunteer sign-up (members.html, volunteer.html).

   Talks to the Foundation's member database (API below). The one rule that shapes
   this file: only admins are ever sent anyone's name. Everyone else gets counts,
   so there is nothing here to hide — the server simply does not send it. */
(function () {
  'use strict';

  var LOCAL = /^(127\.0\.0\.1|localhost)$/.test(location.hostname);
  var API = LOCAL ? 'http://127.0.0.1:8793' : 'https://fcdcdb.ericolsen.studio';
  var KEY = 'fcdc_member';

  /* ------------------------------------------------------------ helpers */
  function token() { try { return localStorage.getItem(KEY) || ''; } catch (e) { return ''; } }
  function setToken(t) { try { t ? localStorage.setItem(KEY, t) : localStorage.removeItem(KEY); } catch (e) {} }

  function api(method, path, body) {
    var opt = { method: method, headers: {} };
    if (token()) opt.headers.Authorization = token();
    if (body !== undefined) { opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); }
    return fetch(API + path, opt).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (out) {
        if (res.ok) return out;
        if (res.status === 401 && token()) setToken('');
        var err = new Error(out.message || 'Something went wrong. Please try again.');
        err.status = res.status; err.data = out;
        throw err;
      });
    }, function () {
      throw new Error('We could not reach the member system. Check your connection and try again.');
    });
  }

  // el('p', {class:'x', text:'hi'}, [children]) — text always goes in as text, never as HTML.
  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (v === false || v === null || v === undefined) return;
      if (k === 'text') n.textContent = v;
      else if (k === 'on') Object.keys(v).forEach(function (ev) { n.addEventListener(ev, v[ev]); });
      else if (v === true) n.setAttribute(k, '');
      else n.setAttribute(k, v);
    });
    (kids || []).forEach(function (c) { if (c) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return n;
  }
  function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); return n; }
  function $(sel, root) { return (root || document).querySelector(sel); }

  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  function localDate(iso) { var p = iso.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }   // never new Date('2026-10-24'): that is UTC
  function niceDate(iso) { if (!iso) return ''; var d = localDate(iso); return DAYS[d.getDay()] + ', ' + MONTHS[d.getMonth()] + ' ' + d.getDate() + ', ' + d.getFullYear(); }
  function todayISO() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function mins(t) { return parseInt(t.slice(0, 2), 10) * 60 + parseInt(t.slice(3, 5), 10); }
  function clock(t) { var h = parseInt(t.slice(0, 2), 10), m = t.slice(3, 5); return (h % 12 || 12) + (m === '00' ? '' : ':' + m) + (h >= 12 ? ' pm' : ' am'); }
  function span(a, b) { return clock(a) + ' to ' + clock(b); }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }
  function tierName(t) { return t === 'free' || !t ? 'Free member' : '$' + t + ' a month member'; }

  function status(node, msg, bad) {
    node.textContent = msg || '';
    node.classList.toggle('is-bad', !!bad);
    node.hidden = !msg;
  }
  // Runs a form's work with its button disabled, and shows what went wrong in its status line.
  function busy(form, work) {
    var btn = $('button[type=submit]', form), st = $('.form__status', form);
    if (st) status(st, '');
    if (btn) btn.disabled = true;
    return work().catch(function (err) { if (st) status(st, err.message, true); throw err; })
      .finally(function () { if (btn) btn.disabled = false; }).catch(function () {});
  }
  function signIn(email, password) {
    return api('POST', '/api/collections/users/auth-with-password', { identity: email, password: password })
      .then(function (out) { setToken(out.token); }, function (err) {
        if (err.status === 400) throw new Error('That email and password do not match. Try again, or use Forgot my password.');
        if (err.status === 429) throw new Error('Too many tries. Wait a minute and try again.');
        throw err;
      });
  }

  /* ====================================================================
     members.html
     ==================================================================== */
  var mRoot = $('[data-members]');
  if (mRoot) membersPage();

  function membersPage() {
    var vOut = $('#m-out'), vIn = $('#m-in'), vReset = $('#m-reset'), vAdmin = $('#m-admin');
    var next = /[?&]next=([^&#]+)/.exec(location.search);
    next = next ? decodeURIComponent(next[1]) : '';
    if (!/^volunteer\.html(\?e=event-[a-z0-9-]+)?$/.test(next)) next = '';

    // The forms are switched off in the HTML until this script is listening, so a
    // fast click can never send a password the old-fashioned way (into the address bar).
    [].forEach.call(mRoot.querySelectorAll('form button[type=submit][disabled]'), function (b) { b.disabled = false; });

    function show(view) {
      [vOut, vIn, vReset, vAdmin].forEach(function (v) { v.hidden = true; });
      view.hidden = false;
      if (view === vIn) vAdmin.hidden = !vAdmin.dataset.on;
    }

    /* ---- choose a password (the link in the email lands here) ---- */
    var reset = /^#reset=([A-Za-z0-9._-]+)$/.exec(location.hash);
    if (reset) {
      show(vReset);
      $('#reset-form').addEventListener('submit', function (e) {
        e.preventDefault();
        var f = e.target, pw = f.password.value;
        if (pw.length < 10) return status($('.form__status', f), 'Use at least 10 characters.', true);
        if (pw !== f.password2.value) return status($('.form__status', f), 'The two passwords are not the same.', true);
        busy(f, function () {
          return api('POST', '/api/collections/users/confirm-password-reset', { token: reset[1], password: pw, passwordConfirm: pw })
            .then(function () {
              history.replaceState(null, '', location.pathname);
              clear(vReset).appendChild(el('div', { class: 'callout' }, [
                el('h2', { text: 'Your password is set.' }),
                el('p', { text: 'Sign in with your email and the password you just chose.' }),
                el('a', { class: 'btn btn--primary', href: 'members.html', text: 'Sign in' })
              ]));
            }, function (err) {
              if (err.status === 400) throw new Error('This link has already been used or has run out. Ask for a new one with Forgot my password.');
              throw err;
            });
        });
      });
      return;
    }

    /* ---- join ---- */
    $('#join-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var f = e.target;
      if (f.password.value.length < 10) return status($('.form__status', f), 'Use at least 10 characters for your password.', true);
      busy(f, function () {
        return api('POST', '/api/fcdc/join', { name: f.name.value, email: f.email.value, phone: f.phone.value, password: f.password.value, website: f.website.value })
          .then(function () { return signIn(f.email.value, f.password.value); })
          .then(function () { if (next) location.href = next; else load(true); });
      });
    });

    /* ---- sign in ---- */
    $('#signin-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var f = e.target;
      busy(f, function () {
        return signIn(f.email.value, f.password.value).then(function () { if (next) location.href = next; else load(); });
      });
    });

    /* ---- forgot my password ---- */
    $('#forgot-toggle').addEventListener('click', function () {
      var f = $('#forgot-form'); f.hidden = !f.hidden;
      if (!f.hidden) { f.email.value = $('#signin-form').email.value; f.email.focus(); }
    });
    $('#forgot-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var f = e.target;
      busy(f, function () {
        return api('POST', '/api/collections/users/request-password-reset', { email: f.email.value }).then(function () {
          status($('.form__status', f), 'If that email has an account, a link to choose a new password is on its way. Check your junk folder too.');
        }, function (err) {
          if (err.status === 429) throw new Error('You have asked a few times already. Check your email, or try again in ten minutes.');
          throw err;
        });
      });
    });

    /* ---- signed in ---- */
    function load(fresh) {
      if (!token()) { show(vOut); return; }
      api('GET', '/api/fcdc/me').then(function (out) { renderMe(out, fresh); }, function () { show(vOut); });
    }

    function renderMe(out, fresh) {
      var me = out.me;
      clear(vIn);
      vIn.appendChild(el('h2', { text: (fresh ? 'Welcome, ' : 'Hello, ') + me.name.split(' ')[0] + '.' }));
      vIn.appendChild(el('p', { class: 'lede', text: fresh
        ? 'You are a member. Pick an event below and tell us you can help.'
        : 'This is your member page: what you have signed up for, and your details.' }));

      var grid = el('div', { class: 'grid grid--2 m-cards' });
      vIn.appendChild(grid);

      /* my time slots + RSVPs */
      var mine = el('div', { class: 'card' }, [el('h3', { text: 'What you signed up for' })]);
      if (!out.signups.length && !out.rsvps.length) {
        mine.appendChild(el('p', { text: 'Nothing yet. Have a look at what is coming up.' }));
      }
      if (out.signups.length) {
        var ul = el('ul', { class: 'm-list' });
        out.signups.forEach(function (s) {
          ul.appendChild(el('li', {}, [
            el('a', { href: 'volunteer.html?e=' + encodeURIComponent(s.event_id), text: s.title }),
            el('span', { text: niceDate(s.date) + ' · ' + span(s.start, s.end) + (s.label ? ' · ' + s.label : '') })
          ]));
        });
        mine.appendChild(ul);
      }
      if (out.rsvps.length) {
        mine.appendChild(el('p', { class: 'm-sub', text: 'You said you can help at:' }));
        var ul2 = el('ul', { class: 'm-list' });
        out.rsvps.forEach(function (r) {
          ul2.appendChild(el('li', {}, [
            el('a', { href: 'volunteer.html?e=' + encodeURIComponent(r.event_id), text: r.title || 'An event' }),
            el('span', { text: r.date ? niceDate(r.date) : 'Date to be announced' })
          ]));
        });
        mine.appendChild(ul2);
      }
      mine.appendChild(el('a', { class: 'btn btn--primary', href: 'volunteer.html', text: 'See where help is needed' }));
      grid.appendChild(mine);

      /* my details */
      var form = el('form', { class: 'form', novalidate: true }, [
        el('div', { class: 'field' }, [el('label', { for: 'me-name', text: 'Your name' }), el('input', { id: 'me-name', name: 'name', type: 'text', value: me.name, required: true, autocomplete: 'name' })]),
        el('div', { class: 'field' }, [el('label', { for: 'me-phone', text: 'Phone (optional)' }), el('input', { id: 'me-phone', name: 'phone', type: 'tel', value: me.phone, autocomplete: 'tel' })]),
        el('button', { class: 'btn btn--outline', type: 'submit', text: 'Save my details' }),
        el('p', { class: 'form__status', role: 'status', hidden: true })
      ]);
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        busy(form, function () {
          return api('POST', '/api/fcdc/me', { name: form.name.value, phone: form.phone.value })
            .then(function () { status($('.form__status', form), 'Saved.'); });
        });
      });
      var out_btn = el('button', { class: 'btn-link', type: 'button', text: 'Sign out' });
      out_btn.addEventListener('click', function () { setToken(''); location.href = 'members.html'; });
      grid.appendChild(el('div', { class: 'card' }, [
        el('h3', { text: 'Your details' }),
        el('p', { class: 'm-tier' }, [el('strong', { text: tierName(me.tier) }), ' · ' + me.email]),
        el('p', { class: 'field__help', text: me.tier === 'free' && !out.paid_open
          ? 'The $5, $10 and $20 a month memberships open soon. Every membership does the same things, so you are not missing anything.'
          : 'Only the Foundation’s two administrators can see your name, email and phone. Other members and visitors never do.' }),
        form,
        el('p', { class: 'mb-0' }, [out_btn])
      ]));

      if (me.role === 'admin') { vAdmin.dataset.on = '1'; loadAdmin(me); } else { delete vAdmin.dataset.on; }
      show(vIn);
    }

    /* ---- admin: members, sheets, RSVPs ---- */
    function loadAdmin(me) {
      api('GET', '/api/fcdc/admin/overview').then(function (o) {
        clear(vAdmin);
        vAdmin.appendChild(el('h2', { text: 'Admin' }));
        vAdmin.appendChild(el('p', { class: 'lede', text: 'Only you and the other admins see this part of the page.' }));

        /* sheets */
        vAdmin.appendChild(el('h3', { text: 'Sign-up sheets' }));
        var live = o.sheets.filter(function (s) { return !s.past; }).reverse();
        if (!live.length) vAdmin.appendChild(el('p', { text: 'No sign-up sheets yet. Open an event on the volunteer page and choose "Make a sign-up sheet".' }));
        else {
          var t = el('table', { class: 'm-table' }, [el('thead', {}, [el('tr', {}, [
            el('th', { text: 'Event' }), el('th', { text: 'Date' }), el('th', { text: 'Filled' }), el('th', { text: 'Sign-ups' })])])]);
          var tb = el('tbody'); t.appendChild(tb);
          live.forEach(function (s) {
            tb.appendChild(el('tr', {}, [
              el('td', { 'data-label': 'Event' }, [el('a', { href: 'volunteer.html?e=' + encodeURIComponent(s.event_id), text: s.title })]),
              el('td', { 'data-label': 'Date', text: niceDate(s.date) }),
              el('td', { 'data-label': 'Filled', text: s.filled + ' of ' + s.needed }),
              el('td', { 'data-label': 'Sign-ups', text: s.open ? 'Open' : 'Not open yet' })
            ]));
          });
          vAdmin.appendChild(el('div', { class: 'm-scroll' }, [t]));
        }
        vAdmin.appendChild(el('p', {}, [el('a', { class: 'btn btn--outline', href: 'volunteer.html', text: 'Go to the events to make or change a sheet' })]));

        /* RSVPs */
        if (o.rsvps.length) {
          vAdmin.appendChild(el('h3', { text: 'People who said they can help' }));
          o.rsvps.forEach(function (r) {
            vAdmin.appendChild(el('p', { class: 'm-sub' }, [
              el('a', { href: 'volunteer.html?e=' + encodeURIComponent(r.event_id), text: r.title || r.event_id }),
              ' · ' + (r.date ? niceDate(r.date) : 'date to be announced') + ' · ' + plural(r.people.length, 'person', 'people')]));
            vAdmin.appendChild(peopleList(r.people));
          });
        }

        /* members */
        vAdmin.appendChild(el('h3', { text: 'Members (' + o.members.length + ')' }));
        var mt = el('table', { class: 'm-table' }, [el('thead', {}, [el('tr', {}, [
          el('th', { text: 'Name' }), el('th', { text: 'Email' }), el('th', { text: 'Phone' }), el('th', { text: 'Membership' }),
          el('th', { text: 'Admin' }), el('th', { text: 'Joined' }), el('th', {}, [el('span', { class: 'visually-hidden', text: 'Remove' })])])])]);
        var mb = el('tbody'); mt.appendChild(mb);
        o.members.forEach(function (m) {
          var sel = el('select', { 'aria-label': 'Membership for ' + m.name });
          ['free', '5', '10', '20'].forEach(function (tv) { sel.appendChild(el('option', { value: tv, text: tv === 'free' ? 'Free' : '$' + tv + ' a month', selected: m.tier === tv })); });
          sel.addEventListener('change', function () {
            api('POST', '/api/fcdc/admin/members/' + m.id, { tier: sel.value }).catch(function (err) { window.alert(err.message); sel.value = m.tier; });
          });
          var adm = el('input', { type: 'checkbox', 'aria-label': m.name + ' is an admin', checked: m.role === 'admin', disabled: m.id === me.id });
          adm.addEventListener('change', function () {
            var make = adm.checked;
            if (make && !window.confirm('Make ' + m.name + ' an admin? Admins can see every volunteer’s name, email and phone.')) { adm.checked = false; return; }
            api('POST', '/api/fcdc/admin/members/' + m.id, { role: make ? 'admin' : 'member' }).catch(function (err) { window.alert(err.message); adm.checked = !make; });
          });
          var rm = el('button', { class: 'btn-link btn-link--danger', type: 'button', text: 'Remove', hidden: m.id === me.id });
          rm.addEventListener('click', function () {
            if (!window.confirm('Remove ' + m.name + '? Their account and everything they signed up for will be deleted. This cannot be undone.')) return;
            api('DELETE', '/api/fcdc/admin/members/' + m.id).then(function () { loadAdmin(me); }, function (err) { window.alert(err.message); });
          });
          mb.appendChild(el('tr', {}, [
            el('td', { 'data-label': 'Name', text: m.name }),
            el('td', { 'data-label': 'Email' }, [el('a', { href: 'mailto:' + m.email, text: m.email })]),
            el('td', { 'data-label': 'Phone' }, [m.phone ? el('a', { href: 'tel:' + m.phone.replace(/[^0-9+]/g, ''), text: m.phone }) : '']),
            el('td', { 'data-label': 'Membership' }, [sel]),
            el('td', { 'data-label': 'Admin' }, [adm]),
            el('td', { 'data-label': 'Joined', text: m.joined }),
            el('td', {}, [rm])
          ]));
        });
        vAdmin.appendChild(el('div', { class: 'm-scroll' }, [mt]));
        vAdmin.hidden = false;
      }, function () {});
    }

    load();
  }

  // A plain list of people (admins only ever receive one).
  function peopleList(people, onRemove) {
    var ul = el('ul', { class: 'm-people' });
    people.forEach(function (p) {
      var li = el('li', {}, [
        el('strong', { text: p.name }),
        p.email ? el('a', { href: 'mailto:' + p.email, text: p.email }) : null,
        p.phone ? el('a', { href: 'tel:' + p.phone.replace(/[^0-9+]/g, ''), text: p.phone }) : null,
        p.note ? el('em', { text: '“' + p.note + '”' }) : null
      ]);
      if (onRemove) {
        var b = el('button', { class: 'btn-link btn-link--danger', type: 'button', text: 'Take off' });
        b.addEventListener('click', function () { onRemove(p); });
        li.appendChild(b);
      }
      ul.appendChild(li);
    });
    return ul;
  }

  /* ====================================================================
     volunteer.html
     ==================================================================== */
  var vRoot = $('[data-volunteer]');
  if (vRoot) volunteerPage();

  function volunteerPage() {
    var EVENTS = [];
    try { EVENTS = JSON.parse($('#fcdc-events-data').textContent); } catch (e) {}
    var today = todayISO();
    EVENTS = EVENTS.filter(function (ev) { return !ev.end || ev.end >= today; });
    var pick = /[?&]e=(event-[a-z0-9-]+)/.exec(location.search);
    var ev = pick && EVENTS.filter(function (x) { return x.id === pick[1]; })[0];
    if (pick && !ev) {
      clear(vRoot).appendChild(el('div', { class: 'callout' }, [
        el('h2', { text: 'That event is over, or the link is out of date.' }),
        el('a', { class: 'btn btn--primary', href: 'volunteer.html', text: 'See what is coming up' })]));
      return;
    }
    if (ev) eventView(ev); else listView();

    function whenLine(e) { return e.when + (e.time ? ' · ' + e.time : ''); }
    function joinLink(e) { return 'members.html?next=' + encodeURIComponent('volunteer.html' + (e ? '?e=' + e.id : '')); }

    /* ---------------------------------------------------- every event */
    function listView() {
      // Dated events for the next four months, then the ones without a date yet.
      var limit = new Date(); limit.setMonth(limit.getMonth() + 4);
      var lim = limit.getFullYear() + '-' + ('0' + (limit.getMonth() + 1)).slice(-2) + '-' + ('0' + limit.getDate()).slice(-2);
      api('GET', '/api/fcdc/events').then(function (out) { draw(out.events || {}); }, function () { draw({}); });

      function draw(info) {
        var shown = EVENTS.filter(function (e) { return !e.start || e.start <= lim || info[e.id]; });
        clear(vRoot);
        if (!shown.length) { vRoot.appendChild(el('p', { class: 'lede', text: 'Nothing is on the calendar just now. Check back soon.' })); return; }
        var grid = el('div', { class: 'grid grid--2' });
        shown.forEach(function (e) {
          var i = info[e.id] || {};
          var chip;
          if (i.mine || i.rsvp_mine) chip = el('p', { class: 'v-chip v-chip--mine', text: i.mine ? 'You are signed up' : 'You said you can help' });
          else if (i.sheet && i.open && i.filled >= i.needed && i.needed > 0) chip = el('p', { class: 'v-chip', text: 'Every time slot is filled' });
          else if (i.sheet && i.open) chip = el('p', { class: 'v-chip v-chip--need', text: plural(i.needed - i.filled, 'volunteer spot', 'volunteer spots') + ' still open' });
          else if (i.sheet) chip = el('p', { class: 'v-chip', text: 'Sign-up sheet not open yet (admins only)' });
          grid.appendChild(el('div', { class: 'card v-card' }, [
            el('h3', { text: e.title }),
            el('p', { class: 'evt__when', text: whenLine(e) }),
            e.location ? el('p', { class: 'evt__where', text: e.location }) : null,
            chip,
            el('a', { class: 'btn ' + (i.sheet && i.open && !i.mine ? 'btn--primary' : 'btn--outline'), href: 'volunteer.html?e=' + encodeURIComponent(e.id),
              text: i.mine || i.rsvp_mine ? 'See my sign-up' : (i.sheet && i.open ? 'Pick a time slot' : 'I can help at this one') })
          ]));
        });
        vRoot.appendChild(grid);
      }
    }

    /* ------------------------------------------------------ one event */
    function eventView(e) {
      var data = null;
      document.title = 'Volunteer: ' + e.title + ' | Flagler County Drug Court Foundation';

      function load() {
        return api('GET', '/api/fcdc/event?e=' + encodeURIComponent(e.id)).then(function (out) { data = out; draw(); }, function (err) {
          clear(vRoot).appendChild(el('div', { class: 'callout callout--gold' }, [el('p', { class: 'mb-0', text: err.message })]));
        });
      }
      function act(promise) { return promise.then(load, function (err) { window.alert(err.message); return load(); }); }

      function draw() {
        clear(vRoot);
        vRoot.appendChild(el('p', {}, [el('a', { href: 'volunteer.html', text: '← Every event' })]));
        vRoot.appendChild(el('h2', { text: e.title }));
        vRoot.appendChild(el('p', { class: 'evt__when', text: whenLine(e) }));
        if (e.location) vRoot.appendChild(el('p', { class: 'evt__where', text: e.location }));

        if (!data.signed_in) {
          vRoot.appendChild(el('div', { class: 'callout v-gate' }, [
            el('p', {}, [el('strong', { text: 'Volunteering is for members, and membership is free.' }),
              ' It takes a minute to join, and it lets us know who to expect and how to reach you if plans change.']),
            el('p', { class: 'btn-row mb-0' }, [
              el('a', { class: 'btn btn--primary', href: joinLink(e), text: 'Join free or sign in' })])
          ]));
        }

        var sheet = data.sheet;
        if (sheet && sheet.slots.length) vRoot.appendChild(sheetBlock(sheet));
        vRoot.appendChild(rsvpBlock(sheet));
        if (data.admin) vRoot.appendChild(editorBlock(sheet));
      }

      /* ---- "I can help" ---- */
      function rsvpBlock(sheet) {
        var r = data.rsvp, box = el('section', { class: 'v-block' });
        box.appendChild(el('h3', { text: sheet && sheet.slots.length ? 'Not sure of your time yet?' : 'Can you help at this one?' }));
        var others = r.count - (r.mine ? 1 : 0);
        if (r.mine) {
          box.appendChild(el('p', {}, [el('strong', { text: 'You said you can help. Thank you.' }),
            others > 0 ? ' So ' + (others === 1 ? 'has 1 other person.' : 'have ' + others + ' other people.') : '']));
          var undo = el('button', { class: 'btn btn--outline', type: 'button', text: 'I can no longer make it' });
          undo.addEventListener('click', function () { undo.disabled = true; act(api('DELETE', '/api/fcdc/rsvps/' + r.mine)); });
          box.appendChild(undo);
        } else {
          box.appendChild(el('p', { text: (sheet && sheet.slots.length
            ? 'Tell us you can help and we will fit you in where we need hands.'
            : 'Tell us you can help. We will be in touch as the plans for the day come together.')
            + (r.count ? ' ' + (r.count === 1 ? '1 person has' : r.count + ' people have') + ' said yes so far.' : '') }));
          if (data.signed_in) {
            var note = el('input', { type: 'text', id: 'rsvp-note', maxlength: '200', placeholder: 'For example: I can bring a folding table' });
            var yes = el('button', { class: 'btn btn--primary', type: 'button', text: 'I can help' });
            yes.addEventListener('click', function () {
              yes.disabled = true;
              act(api('POST', '/api/fcdc/rsvps', { event_id: e.id, title: e.title, date: e.start || '', note: note.value }));
            });
            box.appendChild(el('div', { class: 'field v-note' }, [el('label', { for: 'rsvp-note', text: 'Anything we should know? (optional)' }), note]));
            box.appendChild(yes);
          } else {
            box.appendChild(el('a', { class: 'btn btn--outline', href: joinLink(e), text: 'Join free or sign in to say yes' }));
          }
        }
        if (data.admin && r.people && r.people.length) {
          box.appendChild(el('p', { class: 'm-sub v-adminonly', text: 'Who said yes (admins only):' }));
          box.appendChild(peopleList(r.people, function (p) {
            if (window.confirm('Take ' + p.name + ' off the list for this event?')) act(api('DELETE', '/api/fcdc/rsvps/' + p.rsvp));
          }));
        }
        return box;
      }

      /* ---- the sign-up sheet: time map + slots ---- */
      function sheetBlock(sheet) {
        var box = el('section', { class: 'v-block' });
        box.appendChild(el('h3', { text: 'Volunteer time slots' }));
        if (!sheet.open) box.appendChild(el('p', { class: 'evt-confirm', text: 'This sheet is not open yet. Only admins can see it. Tick "Open for sign-ups" below when it is ready.' }));
        box.appendChild(el('p', { text: sheet.filled + ' of ' + sheet.needed + ' spots filled.' + (data.admin ? '' : ' Names are private: only the Foundation’s administrators see who signed up.') }));
        if (sheet.note) box.appendChild(el('p', { class: 'v-sheetnote', text: sheet.note }));
        box.appendChild(timeMap(sheet));

        var list = el('div', { class: 'v-slots' });
        sheet.slots.forEach(function (s) {
          var full = s.filled >= s.capacity;
          var row = el('div', { class: 'v-slot' + (s.mine ? ' is-mine' : '') });
          row.appendChild(el('div', { class: 'v-slot__what' }, [
            el('strong', { text: (s.label || 'Volunteer') }),
            el('span', { text: span(s.start, s.end) }),
            el('span', { class: 'v-slot__count', text: s.filled + ' of ' + s.capacity + ' filled' })
          ]));
          var btn;
          if (s.mine) {
            btn = el('button', { class: 'btn btn--outline', type: 'button', text: 'Give up my spot' });
            btn.addEventListener('click', function () { btn.disabled = true; act(api('DELETE', '/api/fcdc/signups/' + s.mine)); });
          } else if (full) {
            btn = el('span', { class: 'v-slot__full', text: 'Filled' });
          } else if (data.signed_in) {
            btn = el('button', { class: 'btn btn--primary', type: 'button', text: 'Sign me up' });
            btn.addEventListener('click', function () { btn.disabled = true; act(api('POST', '/api/fcdc/signups', { slot: s.id })); });
          } else {
            btn = el('a', { class: 'btn btn--outline', href: joinLink(e), text: 'Join to sign up' });
          }
          row.appendChild(el('div', { class: 'v-slot__act' }, [s.mine ? el('span', { class: 'v-slot__you', text: 'You are signed up' }) : null, btn]));
          if (data.admin && s.people && s.people.length) {
            row.appendChild(peopleList(s.people, function (p) {
              if (window.confirm('Take ' + p.name + ' off ' + (s.label || 'this time slot') + '?')) act(api('DELETE', '/api/fcdc/signups/' + p.signup));
            }));
          }
          list.appendChild(row);
        });
        box.appendChild(list);
        return box;
      }

      /* The time map: the day runs left to right. Every spot is its own bar, so a
         glance shows when people are coming and where the gaps are. Admins get names
         on the bars; everyone else sees "Filled", "You" or "Open". */
      function timeMap(sheet) {
        var lo = Math.min.apply(null, sheet.slots.map(function (s) { return mins(s.start); }));
        var hi = Math.max.apply(null, sheet.slots.map(function (s) { return mins(s.end); }));
        lo = Math.floor(lo / 60) * 60; hi = Math.ceil(hi / 60) * 60;
        var total = Math.max(60, hi - lo);
        function pct(m) { return ((m - lo) / total * 100).toFixed(3) + '%'; }
        var step = total > 600 ? 120 : 60;

        var map = el('div', { class: 'tm', role: 'img', 'aria-label': 'Time map: ' + sheet.slots.map(function (s) {
          return (s.label || 'Volunteer') + ', ' + span(s.start, s.end) + ', ' + s.filled + ' of ' + s.capacity + ' filled'; }).join('; ') + '.' });
        var inner = el('div', { class: 'tm__in', style: 'min-width:' + Math.max(320, total / 60 * 72) + 'px' });
        map.appendChild(inner);

        var axis = el('div', { class: 'tm__axis', 'aria-hidden': 'true' });
        for (var t = lo; t <= hi; t += step) {
          var hh = ('0' + Math.floor(t / 60)).slice(-2) + ':00';
          axis.appendChild(el('span', { style: 'left:' + pct(t), class: t === hi ? 'is-last' : (t === lo ? 'is-first' : ''), text: clock(hh).replace(' ', '') }));
        }
        inner.appendChild(axis);

        var body = el('div', { class: 'tm__body', 'aria-hidden': 'true' });
        for (var g = lo; g <= hi; g += 60) body.appendChild(el('i', { class: 'tm__grid', style: 'left:' + pct(g) }));
        sheet.slots.forEach(function (s) {
          body.appendChild(el('p', { class: 'tm__label', style: 'margin-left:' + pct(mins(s.start)), text: (s.label || 'Volunteer') }));
          var shownLanes = Math.min(s.capacity, Math.max(s.filled, 0) + 4, 14);
          for (var i = 0; i < shownLanes; i++) {
            var person = s.people && s.people[i];
            var taken = i < s.filled;
            var isMe = !person && s.mine && i === 0;          // for a member, their own spot is drawn first
            var leftOpen = s.capacity - s.filled;
            var lastLane = i === shownLanes - 1 && s.capacity > shownLanes;
            var text = person ? person.name : (isMe ? 'You' : (taken ? 'Filled' : (lastLane ? leftOpen - (shownLanes - 1 - s.filled) + ' more open' : 'Open')));
            var lane = el('div', { class: 'tm__lane' }, [
              el('span', { class: 'tm__bar ' + (person || taken ? (isMe ? 'is-me' : 'is-taken') : 'is-open'),
                style: 'left:' + pct(mins(s.start)) + ';width:' + ((mins(s.end) - mins(s.start)) / total * 100).toFixed(3) + '%',
                title: text + ' · ' + span(s.start, s.end), text: text })
            ]);
            body.appendChild(lane);
          }
        });
        inner.appendChild(body);

        /* how many people are on hand, stretch by stretch */
        var cuts = {};
        sheet.slots.forEach(function (s) { cuts[mins(s.start)] = 1; cuts[mins(s.end)] = 1; });
        var edges = Object.keys(cuts).map(Number).sort(function (a, b) { return a - b; });
        var head = el('div', { class: 'tm__head', 'aria-hidden': 'true' });
        for (var k = 0; k < edges.length - 1; k++) {
          var a = edges[k], b = edges[k + 1], have = 0, need = 0;
          sheet.slots.forEach(function (s) { if (mins(s.start) <= a && mins(s.end) >= b) { have += Math.min(s.filled, s.capacity); need += s.capacity; } });
          if (!need) continue;
          head.appendChild(el('span', { class: have >= need ? 'is-full' : (have ? 'is-part' : 'is-none'),
            style: 'left:' + pct(a) + ';width:' + ((b - a) / total * 100).toFixed(3) + '%', text: have + '/' + need }));
        }
        inner.appendChild(el('p', { class: 'tm__headlabel', 'aria-hidden': 'true', text: 'People signed up / needed, through the day' }));
        inner.appendChild(head);

        return el('div', { class: 'tm-wrap' }, [map, el('ul', { class: 'tm-key', 'aria-hidden': 'true' }, [
          el('li', {}, [el('span', { class: 'tm__bar is-taken' }), data.admin ? 'Signed up' : 'Filled']),
          data.admin ? null : el('li', {}, [el('span', { class: 'tm__bar is-me' }), 'You']),
          el('li', {}, [el('span', { class: 'tm__bar is-open' }), 'Open'])
        ])]);
      }

      /* ---- admin: make or change the sheet ---- */
      function editorBlock(sheet) {
        var box = el('section', { class: 'v-block v-editor' });
        var open = !sheet;                       // a brand new sheet starts with the editor showing
        var toggle = el('button', { class: 'btn btn--outline', type: 'button', text: sheet ? 'Change the sign-up sheet' : 'Make a sign-up sheet' });
        var form = el('form', { class: 'v-form', novalidate: true, hidden: true });
        box.appendChild(el('h3', { text: 'Sign-up sheet (admins only)' }));
        if (!sheet) box.appendChild(el('p', { text: 'This event has no sign-up sheet yet. Add time slots and say how many people each one needs.' }));
        box.appendChild(toggle);
        box.appendChild(form);
        toggle.addEventListener('click', function () { form.hidden = !form.hidden; });

        var rows = el('div', { class: 'v-rows' });
        function addRow(s) {
          s = s || {};
          var row = el('div', { class: 'v-row', 'data-id': s.id || '' }, [
            el('label', {}, [el('span', { text: 'What' }), el('input', { type: 'text', name: 'label', maxlength: '80', value: s.label || '', placeholder: 'Setup, registration table…' })]),
            el('label', {}, [el('span', { text: 'From' }), el('input', { type: 'time', name: 'start', value: s.start || '', required: true })]),
            el('label', {}, [el('span', { text: 'To' }), el('input', { type: 'time', name: 'end', value: s.end || '', required: true })]),
            el('label', {}, [el('span', { text: 'People' }), el('input', { type: 'number', name: 'capacity', min: '1', max: '200', value: s.capacity || 2, required: true })])
          ]);
          var rm = el('button', { class: 'btn-link btn-link--danger', type: 'button', text: 'Remove', 'aria-label': 'Remove this time slot' });
          rm.addEventListener('click', function () { rows.removeChild(row); });
          row.appendChild(rm);
          rows.appendChild(row);
          return row;
        }
        (sheet ? sheet.slots : []).forEach(addRow);
        if (!sheet) addRow();

        /* quick fill */
        var qf = el('div', { class: 'v-quick' }, [
          el('p', { class: 'm-sub', text: 'Quick fill: split a stretch of the day into equal shifts' }),
          el('div', { class: 'v-row' }, [
            el('label', {}, [el('span', { text: 'From' }), el('input', { type: 'time', name: 'qf_from' })]),
            el('label', {}, [el('span', { text: 'To' }), el('input', { type: 'time', name: 'qf_to' })]),
            el('label', {}, [el('span', { text: 'Shift length' }), el('select', { name: 'qf_len' }, [
              el('option', { value: '30', text: '30 minutes' }), el('option', { value: '60', text: '1 hour', selected: true }),
              el('option', { value: '90', text: '1½ hours' }), el('option', { value: '120', text: '2 hours' })])]),
            el('label', {}, [el('span', { text: 'People each' }), el('input', { type: 'number', name: 'qf_cap', min: '1', max: '200', value: '2' })])
          ])
        ]);
        var qfBtn = el('button', { class: 'btn btn--outline', type: 'button', text: 'Add these shifts' });
        qf.appendChild(qfBtn);
        qfBtn.addEventListener('click', function () {
          var a = form.qf_from.value, b = form.qf_to.value, len = parseInt(form.qf_len.value, 10), cap = parseInt(form.qf_cap.value, 10) || 1;
          if (!a || !b || mins(b) <= mins(a)) { status(st, 'Pick a From and a To time for the quick fill.', true); return; }
          status(st, '');
          // drop a single untouched empty row before filling
          var only = rows.children.length === 1 && rows.children[0];
          if (only && !only.dataset.id && !$('[name=start]', only).value && !$('[name=label]', only).value) rows.removeChild(only);
          function hhmm(m) { return ('0' + Math.floor(m / 60)).slice(-2) + ':' + ('0' + (m % 60)).slice(-2); }
          for (var m = mins(a); m < mins(b); m += len) addRow({ start: hhmm(m), end: hhmm(Math.min(m + len, mins(b))), capacity: cap });
        });

        var addBtn = el('button', { class: 'btn btn--outline', type: 'button', text: 'Add a time slot' });
        addBtn.addEventListener('click', function () { $('input', addRow()).focus(); });

        var note = el('textarea', { name: 'note', id: 'sheet-note', maxlength: '800', rows: '3' });
        note.value = sheet ? sheet.note : '';
        var openBox = el('input', { type: 'checkbox', name: 'open', id: 'sheet-open', checked: sheet ? sheet.open : true });
        var st = el('p', { class: 'form__status', role: 'status', hidden: true });
        var save = el('button', { class: 'btn btn--primary', type: 'submit', text: 'Save the sheet' });

        form.appendChild(el('p', { class: 'm-sub', text: 'Time slots' }));
        form.appendChild(rows);
        form.appendChild(addBtn);
        form.appendChild(qf);
        form.appendChild(el('div', { class: 'field' }, [el('label', { for: 'sheet-note', text: 'A note for volunteers (optional)' }), note,
          el('p', { class: 'field__help', text: 'Shown above the time slots. For example where to park or what to wear.' })]));
        form.appendChild(el('p', { class: 'v-check' }, [openBox, el('label', { for: 'sheet-open', text: 'Open for sign-ups (untick to keep the sheet hidden while you build it)' })]));
        form.appendChild(el('p', { class: 'btn-row' }, [save]));
        form.appendChild(st);

        if (sheet) {
          var del = el('button', { class: 'btn-link btn-link--danger', type: 'button', text: 'Delete this sheet' });
          del.addEventListener('click', function () {
            var n = sheet.filled;
            if (!window.confirm('Delete the whole sign-up sheet for ' + e.title + '?' + (n ? ' ' + plural(n, 'sign-up', 'sign-ups') + ' will be deleted with it.' : '') + ' This cannot be undone.')) return;
            act(api('DELETE', '/api/fcdc/admin/sheets/' + sheet.id));
          });
          form.appendChild(el('p', { class: 'mb-0' }, [del]));
        }

        function send(force) {
          var slots = [].map.call(rows.children, function (row) {
            return { id: row.dataset.id || '', label: $('[name=label]', row).value, start: $('[name=start]', row).value,
              end: $('[name=end]', row).value, capacity: parseInt($('[name=capacity]', row).value, 10) };
          });
          if (!e.start) { status(st, 'This event has no date yet. Give it a date on the calendar first, then make its sheet.', true); return; }
          save.disabled = true; status(st, '');
          api('POST', '/api/fcdc/admin/sheets', { event_id: e.id, title: e.title, date: e.start, location: e.location || '', note: note.value, open: openBox.checked, slots: slots, force: !!force })
            .then(load, function (err) {
              save.disabled = false;
              if (err.status === 409 && err.data && err.data.needs_force) {
                if (window.confirm(err.message.replace(' Save again to remove them too.', '') + ' Remove them and save?')) send(true);
                return;
              }
              status(st, err.message, true);
            });
        }
        form.addEventListener('submit', function (ev2) { ev2.preventDefault(); send(false); });
        if (open) form.hidden = false;
        return box;
      }

      load();
    }
  }
})();
