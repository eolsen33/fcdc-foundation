/* FCDC HOPE Foundation — site behaviour.
   Progressive enhancement only: every page works with JS disabled. */
(function () {
  'use strict';

  // Form delivery: the Foundation's own form backend (PocketBase on the studio server,
  // the same one the members area uses). Source and settings: ../backend.
  const FORM = { endpoint: "https://fcdcdb.ericolsen.studio/api/form/send", timeoutMs: 20000 };

  // POSTs a form as JSON. Resolves only when the backend confirms the message was
  // delivered; a slow or failed request rejects so the page can show the email and phone.
  // A rejection carries the backend's own explanation in err.shown when it gave one.
  function sendForm(form) {
    var data = {};
    new FormData(form).forEach(function (value, key) {
      data[key] = key in data ? data[key] + ', ' + value : value;
    });
    var ctl = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = ctl ? setTimeout(function () { ctl.abort(); }, FORM.timeoutMs) : null;
    var httpOk = false;
    return fetch(FORM.endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify(data),
      signal: ctl ? ctl.signal : undefined
    })
      .then(function (res) {
        httpOk = res.ok;
        return res.json().catch(function () { return {}; });
      })
      .then(function (out) {
        if (timer) clearTimeout(timer);
        if (!httpOk || out.ok !== true) {
          var err = new Error(out.error || 'Form submission failed');
          err.shown = typeof out.error === 'string' ? out.error : '';
          throw err;
        }
        return out;
      }, function (err) {
        if (timer) clearTimeout(timer);
        throw err;
      });
  }

  document.documentElement.classList.add('js');

  /* ---------------------------------------------------------------- nav */
  var toggle = document.querySelector('.nav-toggle');
  var nav = document.getElementById('site-nav');

  if (toggle && nav) {
    toggle.addEventListener('click', function () {
      var open = toggle.getAttribute('aria-expanded') === 'true';
      toggle.setAttribute('aria-expanded', String(!open));
      nav.classList.toggle('is-open', !open);
    });

    // Close on Escape, return focus to the toggle.
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
        toggle.setAttribute('aria-expanded', 'false');
        nav.classList.remove('is-open');
        toggle.focus();
      }
    });

    // Close when the viewport grows past the desktop breakpoint.
    var mq = window.matchMedia('(min-width: 900px)');
    var sync = function () {
      if (mq.matches) {
        nav.classList.remove('is-open');
        toggle.setAttribute('aria-expanded', 'false');
      }
    };
    mq.addEventListener ? mq.addEventListener('change', sync) : mq.addListener(sync);
  }

  /* ------------------------------------------------------- donate links */
  // Any element with [data-donate] gets its href built from donate-config.js.
  // data-amount="35"  data-monthly="true"
  if (window.fcdcDonateUrl) {
    var ready = window.fcdcDonateReady();

    document.querySelectorAll('[data-donate]').forEach(function (el) {
      var amount = el.getAttribute('data-amount');
      var monthly = el.getAttribute('data-monthly') === 'true';
      var url = window.fcdcDonateUrl({
        amount: amount ? Number(amount) : undefined,
        monthly: monthly
      });

      if (url) {
        el.setAttribute('href', url);
        el.setAttribute('rel', 'noopener');
      }
      // Not configured yet: leave the authored href (ways-to-give.html), which
      // always shows a working way to give. Never leave a dead link.
    });

    // Surface setup state to whoever is reviewing the site.
    document.querySelectorAll('[data-donate-setup]').forEach(function (el) {
      el.hidden = ready;
    });
    document.querySelectorAll('[data-donate-live]').forEach(function (el) {
      el.hidden = !ready;
    });

    // Build the embedded form only when configured.
    var mount = document.getElementById('donate-embed');
    if (mount && ready) {
      var iframe = document.createElement('iframe');
      iframe.src = window.fcdcDonateUrl({ embed: true });
      iframe.title = 'Donation form for the Flagler County Drug Court Foundation';
      iframe.loading = 'lazy';
      iframe.allow = 'payment';
      mount.innerHTML = '';
      mount.appendChild(iframe);
    }
  }

  /* -------------------------------------------------------- sticky bar */
  if (document.querySelector('.mobile-donate')) {
    document.body.classList.add('has-mobile-donate');
  }

  /* ------------------------------------------------------------ reveal */
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var reveals = document.querySelectorAll('.reveal');

  if (reveals.length) {
    if (reduce || !('IntersectionObserver' in window)) {
      reveals.forEach(function (el) { el.classList.add('is-visible'); });
    } else {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            io.unobserve(entry.target);
          }
        });
      }, { rootMargin: '0px 0px -10% 0px', threshold: 0.05 });
      reveals.forEach(function (el) { io.observe(el); });
    }
  }

  /* ----------------------------------------------------- contact form */
  var form = document.getElementById('contact-form');
  if (form) {
    var status = form.querySelector('.form__status');

    // Links such as contact.html?subject=narcan choose the matching topic.
    var topic = form.querySelector('#subject');
    var wanted = new URLSearchParams(window.location.search).get('subject');
    if (topic && wanted) {
      for (var oi = 0; oi < topic.options.length; oi++) {
        if (topic.options[oi].value === wanted) { topic.value = wanted; break; }
      }
    }

    var setError = function (field, message) {
      var wrap = field.closest('.field');
      wrap.classList.add('has-error');
      wrap.querySelector('.field__error').textContent = message;
      field.setAttribute('aria-invalid', 'true');
    };
    var clearError = function (field) {
      var wrap = field.closest('.field');
      wrap.classList.remove('has-error');
      field.removeAttribute('aria-invalid');
    };

    // Validate on blur, not on every keystroke.
    form.querySelectorAll('input[required], textarea[required]').forEach(function (field) {
      field.addEventListener('blur', function () {
        if (!field.value.trim()) {
          setError(field, 'This field is required.');
        } else if (field.type === 'email' && !field.checkValidity()) {
          setError(field, 'Please enter a valid email address, like name@example.com.');
        } else {
          clearError(field);
        }
      });
    });

    form.addEventListener('submit', function (e) {
      var firstBad = null;

      form.querySelectorAll('input[required], textarea[required]').forEach(function (field) {
        if (!field.value.trim()) {
          setError(field, 'This field is required.');
          firstBad = firstBad || field;
        } else if (field.type === 'email' && !field.checkValidity()) {
          setError(field, 'Please enter a valid email address, like name@example.com.');
          firstBad = firstBad || field;
        } else {
          clearError(field);
        }
      });

      if (firstBad) {
        e.preventDefault();
        firstBad.focus();
        if (status) status.textContent = 'Please fix the highlighted fields and try again.';
        return;
      }

      // Send it ourselves so the result shows here on the page. With JS off the
      // form still posts to its action= and the backend shows its own thank-you page.
      e.preventDefault();
      var btn = form.querySelector('button[type="submit"]');
      if (btn) {
        btn.disabled = true;
        btn.textContent = 'Sending…';
      }
      if (status) status.textContent = 'Sending your message…';

      sendForm(form)
        .then(function () {
          form.reset();
          if (status) status.textContent = 'Thank you — your message is on its way. We will reply within a couple of days.';
        })
        .catch(function (err) {
          if (status) status.textContent = (err && err.shown) || 'Something went wrong. Please email fcdcfoundation01@gmail.com or call (401) 864-6997.';
        })
        .then(function () {
          if (btn) {
            btn.disabled = false;
            btn.textContent = 'Send message';
          }
        });
    });
  }

  /* ---------------------------------------------------- Facebook feed */
  // Facebook's Page Plugin, as a plain iframe (no SDK). Nothing is requested
  // from Facebook until the section is close to the viewport. The plugin is a
  // fixed width (180–500px) chosen at load, so it is re-requested if the
  // column changes width. The link inside the box stays as the fallback.
  var fbBox = document.querySelector('[data-fb-page]');
  if (fbBox) {
    var FB_HEIGHT = 640;
    var fbFrame = null;
    var fbWidth = 0;
    fbBox.classList.add('fb-feed--live');

    var fbRender = function () {
      var width = Math.max(180, Math.min(500, Math.floor(fbBox.clientWidth)));
      if (width === fbWidth) return;
      fbWidth = width;
      if (!fbFrame) {
        fbFrame = document.createElement('iframe');
        fbFrame.title = 'Latest posts from the Flagler County Drug Court Foundation Facebook page';
        fbFrame.setAttribute('scrolling', 'no');
        fbFrame.setAttribute('referrerpolicy', 'no-referrer');
        fbFrame.setAttribute('allow', 'encrypted-media; picture-in-picture; web-share');
        fbBox.textContent = '';
        fbBox.appendChild(fbFrame);
      }
      fbFrame.width = String(width);
      fbFrame.height = String(FB_HEIGHT);
      fbFrame.src = 'https://www.facebook.com/plugins/page.php?href=' +
        encodeURIComponent(fbBox.getAttribute('data-fb-page')) +
        '&tabs=timeline&width=' + width + '&height=' + FB_HEIGHT +
        '&small_header=true&adapt_container_width=true&hide_cover=false&show_facepile=false';
    };

    var fbStart = function () {
      fbRender();
      var timer;
      window.addEventListener('resize', function () {
        clearTimeout(timer);
        timer = setTimeout(fbRender, 300);
      });
    };

    if ('IntersectionObserver' in window) {
      var fbObserver = new IntersectionObserver(function (entries) {
        if (entries.some(function (e) { return e.isIntersecting; })) {
          fbObserver.disconnect();
          fbStart();
        }
      }, { rootMargin: '0px' });   // only once the section itself is on screen: nothing goes to Facebook before that
      fbObserver.observe(fbBox);
    } else {
      fbStart();
    }
  }

  /* -------------------------------------------------- home event cards */
  // The cards are written when the site is built, and the site can go weeks
  // without a rebuild. Same idea as js/calendar.js on the events page: a card
  // whose day is over is hidden, a repeating event moves on to its next date,
  // and a spare card (built hidden) takes the empty place.
  var evGrid = document.querySelector('[data-home-events]');
  if (evGrid) {
    var EV_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June',
                     'July', 'August', 'September', 'October', 'November', 'December'];
    var two = function (n) { return (n < 10 ? '0' : '') + n; };
    var evNow = new Date();
    // The visitor's own date as YYYY-MM-DD; these compare correctly as text.
    var evToday = evNow.getFullYear() + '-' + two(evNow.getMonth() + 1) + '-' + two(evNow.getDate());
    var evLimit = parseInt(evGrid.getAttribute('data-home-events'), 10) || 3;
    var evShown = [];
    var evSpare = [];

    Array.prototype.forEach.call(evGrid.children, function (card) {
      var end = card.getAttribute('data-end');   // no data-end: no date set yet, never past
      var dates = (card.getAttribute('data-dates') || '').split(' ').filter(Boolean);
      if (dates.length) {
        var next = dates.filter(function (d) { return d >= evToday; })[0];
        if (next && next !== dates[0]) {
          var when = card.querySelector('.tier__amount');
          var p = next.split('-');
          if (when) when.textContent = EV_MONTHS[+p[1] - 1] + ' ' + (+p[2]);
          Array.prototype.forEach.call(card.querySelectorAll('a[href$="-' + dates[0] + '"]'), function (a) {
            a.setAttribute('href', a.getAttribute('href').slice(0, -dates[0].length) + next);
          });
        }
        end = next || dates[dates.length - 1];
      }
      card.hidden = true;
      if (end && end < evToday) return;
      card._when = end || '9999-12-31';
      (card.hasAttribute('data-spare') ? evSpare : evShown).push(card);
    });

    evShown = evShown.concat(evSpare).slice(0, evLimit);
    evShown.sort(function (a, b) { return a._when < b._when ? -1 : a._when > b._when ? 1 : 0; });
    evShown.forEach(function (card) { card.hidden = false; evGrid.appendChild(card); });

    if (!evShown.length) {
      var none = document.createElement('p');
      none.className = 'lede';
      none.appendChild(document.createTextNode('Nothing on the calendar just now. '));
      var cal = document.createElement('a');
      cal.href = 'events.html';
      cal.textContent = 'Check the calendar';
      none.appendChild(cal);
      none.appendChild(document.createTextNode(' — we add events as they are set.'));
      evGrid.parentNode.replaceChild(none, evGrid);
    }
  }

  /* ------------------------------------------------------ event pop-up */
  // Home page only. Shown once per visit (browser session) and never after the
  // moment in data-until, so it retires itself. ?popup=1 always shows it.
  var pop = document.querySelector('dialog[data-popup]');
  if (pop && pop.showModal) {
    var popKey = 'fcdc_pop_' + pop.getAttribute('data-popup');
    var popSeen = false;
    try { popSeen = sessionStorage.getItem(popKey) === '1'; } catch (e) {}
    var popForce = /[?&]popup=1/.test(location.search);
    // "2026-12-16T20:00" with no zone reads as the visitor's local time.
    var popUntil = new Date(pop.getAttribute('data-until')).getTime();
    if (popForce || (!popSeen && Date.now() < popUntil)) {
      setTimeout(function () {
        if (nav && nav.classList.contains('is-open')) return;
        pop.showModal();
        try { sessionStorage.setItem(popKey, '1'); } catch (e) {}
      }, 700);
    }
    pop.querySelector('.pop__x').addEventListener('click', function () { pop.close(); });
    // A click on the dimmed page behind it closes it too.
    pop.addEventListener('click', function (e) { if (e.target === pop) pop.close(); });
  }

  /* --------------------------------------------------- visitor counter */
  // One anonymous "this page was viewed" note to our own server (hit.php): the page
  // path and the site the visitor came from. No cookies, no third party.
  // Open any page with ?nocount=1 once to leave this browser out of the numbers
  // (?nocount=0 puts it back).
  (function () {
    try {
      var m = /[?&]nocount=([01])/.exec(location.search);
      if (m) localStorage.setItem('fcdc_nocount', m[1]);
      if (localStorage.getItem('fcdc_nocount') === '1') return;
    } catch (e) {}
    if (navigator.webdriver || location.hostname !== 'fcdcfoundation.org') return;
    var note = JSON.stringify({ p: location.pathname, r: document.referrer });
    try {
      if (!navigator.sendBeacon || !navigator.sendBeacon('/hit.php', note)) {
        fetch('/hit.php', { method: 'POST', body: note, keepalive: true }).catch(function () {});
      }
    } catch (e) {}
  })();

  /* ------------------------------------------------------ current year */
  document.querySelectorAll('[data-year]').forEach(function (el) {
    el.textContent = String(new Date().getFullYear());
  });
})();
