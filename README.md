# Flagler County Drug Court Foundation — website

Static site for the Flagler County Drug Court Foundation (dba **FCDC HOPE Foundation**),
a Florida 501(c)(3), EIN **27-1349987**, established 2009.

Built by [EricOlsen.Studio](https://ericolsen.studio). Build fee donated.

---

## Stack

Vanilla HTML, CSS and JS. **No framework, no build step, no dependencies.**
Upload the files and it runs.

```
index.html  about.html  drug-court.html  narcan.html  podcast.html
events.html  ways-to-give.html  contact.html  404.html  robots.txt  sitemap.xml
data/events.json           ← the only file you edit to add or change an event
css/style.css              one stylesheet, palette as CSS custom properties
js/donate-config.js        ← the only file you edit to connect the donation form
js/main.js                 nav, form validation, donate links (progressive enhancement)
js/calendar.js             the month grid on events.html (enhancement only)
members.html volunteer.html  membership + volunteer sign-up; they talk to the member database
js/members.js              (PocketBase, source in ../backend/, README there). Only admins are sent names.
hit.php                    visitor counter (writes CSVs outside the web root; no cookies)
assets/fonts/              self-hosted Lexend + Source Sans 3 (88 KB, no Google request)
assets/img/                WebP with JPEG/PNG fallbacks
assets/video/              podcast theme (MP4 + WebM) and its .vtt caption track
brand/                     brand kit — colours, type, voice rules (noindex)
tools/                     OPTIONAL page generator; delete it and nothing breaks
```

Everything works with JavaScript disabled. Nothing loads from a third-party host
except the donation form iframe once it is connected.

---

## Deploy (static, VPS)

Serve the repo root as the document root. Nothing to compile.

```bash
rsync -avz --delete \
  --exclude '.git' --exclude 'tools' --exclude 'data' \
  --exclude 'README.md' --exclude 'HANDOFF.md' \
  ./ user@vps:/var/www/fcdcfoundation/
```

Caddy is already the reverse proxy on the studio VPS:

```caddy
fcdc.ericolsen.studio {
    root * /var/www/fcdcfoundation
    file_server
    encode gzip zstd
    handle_errors {
        @404 expression {http.error.status_code} == 404
        rewrite @404 /404.html
        file_server
    }
    header {
        Strict-Transport-Security "max-age=31536000; includeSubDomains"
        X-Content-Type-Options "nosniff"
        X-Frame-Options "SAMEORIGIN"
        Referrer-Policy "strict-origin-when-cross-origin"
        Permissions-Policy "geolocation=(), microphone=(), camera=()"
    }
    @static path *.woff2 *.webp *.jpg *.png *.css *.js
    header @static Cache-Control "public, max-age=31536000, immutable"
    @html path *.html /
    header @html Cache-Control "public, max-age=0, must-revalidate"
}
```

The old site's audit failed on security headers — the block above is what fixes it.
Keep the `@html` no-cache rule: it prevents the stale-HTML problem seen on Hostinger.

### When it moves to the real domain

The old site was served at both `www.fcdcfoundation.org` and `fcdcfoundation.org`,
which split its search ranking. Pick **one** canonical host and 301 the other to it.
The `<link rel="canonical">` tags currently point at `https://fcdc.ericolsen.studio/`
— if the apex is chosen instead, update the canonical and `og:url` tags in
`tools/bodies/_meta.py` and re-run the generator, plus `sitemap.xml` and `robots.txt`.

---

## Editing

Two options — pick one and stick with it.

**Hand-edit the HTML.** Every page is complete, readable HTML. Header and footer are
duplicated in each file, so a nav change means editing six files.

**Use the generator.** `tools/bodies/*.part` holds each page's content,
`tools/build-pages.py` wraps it in the shared header/footer:

```bash
python3 tools/build-pages.py
```

The generator is a convenience, not a dependency. The committed `.html` files are the
real site.

---

## Adding or changing an event

**Events are the one thing you must NOT hand-edit in the HTML.** They are generated
from a single file, `data/events.json`, into four places at once: the month grid on
`events.html`, the full list beside it, the three cards on the home page, and the
schema.org markup that puts them in Google.

```bash
# 1. edit the events in
open data/events.json

# 2. regenerate
python3 tools/build-pages.py

# 3. commit and deploy as usual
```

`data/events.json` documents its own fields at the top. The short version:

| field | notes |
|---|---|
| `title`, `summary` | the only required fields |
| `start`, `end` | `"YYYY-MM-DD"`. `start: null` puts it under "Dates still to come" instead of on the grid |
| `whenText` | overrides the printed date, e.g. `"Spring 2027"` — pair it with `start: null` |
| `time`, `location` | free text, both optional |
| `kind` | `fundraiser` \| `training` \| `community` — sets the dot colour and the tag |
| `link`, `linkText` | the button. Omit both for no button |
| `needsConfirming` | `true` prints an amber "date to be confirmed" note |

**Past events disappear on their own.** They are hidden at build time and hidden again
in the browser, so an event that passes between deploys still drops off the live site.
There is no need to delete anything, though you can once it is well past.

`data/` is excluded from the deploy because every event is already baked into the HTML —
the calendar reads an inlined copy, so the page needs no fetch and no server.

---

## Donations

**Platform: PayPal** (decided 2026-09-30). The Foundation's hosted PayPal button
(`Z4S96Q5ZEGJE4`, carried over from the old site) is the live route, plus a mailed check.
The button has "Make this a monthly donation" enabled and accepts cards without a PayPal
account, so the Club 100 monthly tiers work through it.

Every `Donate` / tier button keeps its authored href (`ways-to-give.html` or `#donate`),
which lands on that PayPal button. `js/donate-config.js` still contains a dormant Zeffy
path; `ZEFFY_SLUG` is empty, so it rewrites nothing.

---

## Connecting the contact form

`contact.html` posts to the Foundation's own backend, `https://fcdcdb.ericolsen.studio/api/form/send`
(the same PocketBase the members area uses; source and README in `../backend/`, settings in
`pb_hooks/siteform_config.js` there). It saves the message and emails it to fcdcfoundation01@gmail.com.
It replaced Formsubmit.co on 2026-12-28.

- `js/main.js` (`FORM` at the top) sends the form, gives up after 20 seconds, and shows the result
  in the status line under the button. The message counts as sent only when the backend says so.
- Without JavaScript the form posts to its `action=` and the backend shows a short thank-you page.
- The host must stay in `connect-src` and `form-action` in `.htaccess`.
- A post from anywhere but https://fcdcfoundation.org (a local preview, for one) is marked [TEST]
  and goes to the studio, not the Foundation.

---

## What still needs the client

See `HANDOFF.md` for the full list. Nothing in it was invented or guessed — every gap is
marked in the page with a hatched amber `[PLACEHOLDER]` block that is impossible to miss.

---

## Language rules — non-negotiable

Destigmatization is in the Foundation's mission statement, so stigmatizing copy would
contradict the client's own mission. This is a correctness constraint, not a style
preference. Full rules in `brand/`:

- **person with a substance use disorder** — never "addict", "abuser", "junkie"
- **substance use disorder** — never "drug problem"
- **returned to use** — never "relapsed"
- **positive / negative** test results — never "clean" / "dirty"
- No before/after framing, mugshots, or rock-bottom narratives
- Any participant story requires a signed release — **42 CFR Part 2** is stricter than
  HIPAA. Never write a fictional testimonial, even as a sample.

---

## Accessibility

The old site scored **F** on accessibility. This one targets WCAG 2.2 AA, AAA on text:

- Body text 17px (audience skews older), contrast 17.4:1; headings 9.4:1
- Visible 3px focus ring on every interactive element
- 44×44px minimum tap targets
- Real alt text on every meaningful image, `alt=""` on decorative ones
- Skip link, landmarks, one `<h1>` per page, no heading-level skips
- Cost bars carry text labels — never colour alone
- `prefers-reduced-motion` respected
- The podcast video never autoplays, carries an English caption track, and the whole
  lyric is also on the page as text

Verified: no horizontal overflow at 360/390/768px on any page; all internal links resolve.

⚠️ `assets/fonts/fonts.css` `src:` paths are relative to **that file**, not to
`css/style.css` which imports it. They were written as `../assets/fonts/X.woff2`, which
resolved to `/assets/assets/fonts/X.woff2` and 404'd silently — every page rendered in
system-ui instead of Lexend/Source Sans. Fixed 2026-09-03; keep the filenames bare.

## Performance

The old site shipped a 1.6 MB homepage graphic. The equivalent here is **20 KB**.
Whole site is ~5.7 MB including every image and font, of which 2.2 MB is the podcast
theme (MP4 + WebM). That clip is `preload="none"` — no bytes leave the server until a
visitor presses play, so it costs nothing on any other page load. Fonts are self-hosted
(88 KB) so there are zero third-party requests on load.
