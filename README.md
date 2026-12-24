# Milan ♥ Purvisha — Interactive Wedding Invitation Website

A faithful recreation of the digital wedding invite demonstrated in the
Instagram reel by **Vipul Maran (@aikathekedaar)**,
"Viral Wedding Invite 2027" (21 Nov 2026 · 197K likes · 150K comments):
https://www.instagram.com/reel/DgCEtbStnIR/

> "This isn't a wedding card. It's an experience 💍✨
> Tap, and the book opens 📖 · Pull the tassel, and the date is revealed 🎀 ·
> Swipe through every function and dress code 💃 · One tap, and guests land right at the venue 📍"

## What was in the reel (frame-by-frame)

The reel is 62s, vertical (1080×1920), split-screen at the start (phone demo on
top, creator talking below with the overlay *"how to make this Viral Wedding
Invite 2027"*), then a full-screen phone demo, then the Claude prompt on
screen, then a talking-head close with *"Comment 'Wedding'"*.

**Audio:** Instagram labels it "Original audio" — the creator's own voice
(talking-head at the start/end, voiceover over the demo). There is no separate
music track credited; the *website itself* contains music (see the ♪ button
bottom-right in the demo), which matches his visible prompt line
*"Use the details, photos and music I have attached."* No caption/subtitle
track is published with the reel, and this sandbox has no speech-to-text
engine, so a verbatim transcript isn't reproduced here — the spoken script is
carried by the caption and his on-screen prompt (below).

**The website shown in the reel** (hosted on claude.ai, titled
"Aarav Weds Ananya"):

1. **Cover** — sealed invitation book with a satin pearl bow. Tap → it opens.
2. **Hero** — arched frame, floral corners, falling petals, interlocked "AA"
   monogram, *"TOGETHER WITH THEIR FAMILIES"*, then **Aarav** (SON OF Mr. Rajesh
   Sharma & Mrs. Sunita Sharma) **& Ananya** (DAUGHTER OF Mr. Vikram Mehta &
   Mrs. Kavita Mehta), *"request the pleasure of your company at their wedding"*,
   with a SCROLL cue and a floating music toggle.
3. **Save the Date — "Pull to Reveal"** — a scroll with gold rollers and a
   hanging tassel. Pulling the tassel unrolls it to reveal
   **Friday 12 February 2027 · Pheras at 10:30 pm · Raj Vilas Palace**, confetti
   petals, a live countdown (82 days · 12 hrs · 49 min · … in the reel) and an
   **ADD TO CALENDAR** button.
4. **Wedding Festivities** — *"SWIPE THROUGH THE CELEBRATIONS"* cover-flow
   carousel; each card has a coloured visual, icon badge, day/date/time, venue
   and a dress-code swatch:
   Mata Pujan (beige) · Haldi (wear yellow, Garden Lawns) · Mehendi (wear
   green, The Courtyard) · Ghar Sthapana (orange & saffron) · Sangeet
   (Thu 11 Feb 7:30 PM, Darbar Hall, Indo-western purple & pink) · Baraat & Pheras.
5. **Our Story** — *"MOMENTS"* arch-photo carousel with caption pills
   (*"By the sea"*, *"Racing up together"*, …) and dot indicators.
6. **Grand Reception** — deep-maroon card: *Saturday, 13 February 2027,
   8:00 pm onwards · Dinner & dance · Sheesh Mahal, Raj Vilas Palace ·
   DRESS CODE: BLACK TIE & SAREES*.
7. **How to Reach** — stylised map with dotted route to a pin, venue card
   *"Raj Vilas Palace — Tap to open in Maps"*, address
   *"Amer Road, near Jal Mahal, Jaipur 302002"*, **GET DIRECTIONS** (opens
   Google Maps) and **COPY ADDRESS** buttons.
8. **Kindly Respond** — RSVP section heading peeks in as the reel cuts to Maps.

**The prompt he used** (visible at 0:45–0:52 in the reel):

> Create a single-file interactive wedding invitation website (HTML artifact) …
> made for mobile phones. Use the details, photos and music I have attached.
> COUPLE & FAMILY — Groom: [name], son of [Father] & [Mother] · Bride: [name],
> daughter of [Father] & [Mother] · Closing line: [With love, the …]
> VENUE / Google Maps link · FUNCTIONS (name | day & date | time | place |
> dress code | colour): Mata Pujan (Traditional, beige) · Haldi (Wear yellow)
> · Mehendi (Wear green) · Sangeet (Indo-western, purple & pink) ·
> Baraat & Pheras (… & gold) · Reception (day & date | … dress code) · PHOTOS …

## This recreation (`index.html`, single file — just like his prompt)

Same experience, fully working — no build step, no dependencies except
Google Fonts and optional Unsplash photos:

- Premium 3D cover card (double gold border, A&A monogram with gold leaf, satin bow with pearl, cherry blossoms + silk waves background) — gently floats, tilts in 3D with the mouse (with a moving light glare), slow drifting petals, and opens with a 3D book-flip into the invitation (typing names + music starts)
- Luxury hero panel: ivory card with double champagne-gold arch borders, cherry blossoms in all four corners, soft-focus couple photo, gold separators; GSAP entrance + mouse/scroll parallax (`hero-animations.js`, GSAP via CDN with offline CSS fallback)
- Spec palette tokens (`#F5C6D2`, `#FBE8EC`, `#FFF9F5`, `#800F35`, `#C9A45C`, `#DFA6B5`), desktop silk/blossom background decor outside the phone column, GSAP ScrollTrigger section reveals (`enhance.js`, IntersectionObserver fallback)
- Carousel prev/next arrows on both carousels, **Add Reception to Calendar** (`.ics` download), RSVP loading spinner + phone validation with inline errors + prefill of your last response
- Petal-fall canvas throughout, arched hero with monogram & parents' names
- **Draggable tassel** pull-to-reveal scroll (also click/tap or keyboard)
- **Live countdown** to the pheras + **Add to Calendar** buttons that download
  real `.ics` files (wedding & reception)
- Cover-flow **Wedding Festivities** and **Our Story** carousels (touch swipe,
  mouse drag, dot navigation)
- Burgundy **Grand Reception** card with its own calendar download
- Stylised **How to Reach** map — GET DIRECTIONS opens Google Maps,
  COPY ADDRESS copies to clipboard
- **RSVP form** (name, phone, accepts/declines, guests, message) with a
  success state; responses are saved in the browser
- Floating **music toggle** (bottom-right, as in the reel) playing a gentle
  generative piano loop via WebAudio — no audio file needed
- Mobile-first phone-width column, reduced-motion support, keyboard friendly

### Make it yours in one place

**Easiest: use the admin panel** — open `/admin.html` on the deployed site and
edit everything (names, dates, events, photos, colours, sections) with a live
preview. See [Admin panel (Neon)](#admin-panel-neon) below.

Or edit `index.html` directly — the `CONFIG` block at the top of the `<script>`:

- `groom` / `bride`, `weddingISO` (drives the countdown), `venue`, `addressText`
- `mapsDirURL` — your Google Maps directions link
- `whatsappNumber` — set it (digits incl. country code, e.g. `919876543210`)
  and the RSVP form gains a "Send on WhatsApp" button addressed to you

Also update the visible text (parents' names, function times/venues, dress
codes) and swap the Unsplash `<img>` URLs in the hero / Our Story cards for
your own photos. Details that were hidden under the creator's thumb in the
reel (exact Haldi/Mata Pujan times) are sensible placeholders — edit freely.

### Run it

Just open `index.html` in a browser, or serve the folder:

```
cd aarav-weds-ananya
python -m http.server 8000   # → http://localhost:8000
```

To share it like he does ("put it live as your own website, for free"), drop
the folder on any static host (Netlify Drop, Vercel, GitHub Pages, Cloudflare
Pages) and send guests the link — it even works offline once loaded, except
maps/photos.

## Admin panel (Neon)

`/admin.html` is a password-gated control panel for the whole invitation.
Edits are stored in **Neon** (serverless Postgres) and the live site loads
them on every visit:

```
admin.html ──PUT /api/content (x-admin-password)──▶ api/content.js ──▶ Neon (site_content JSONB)
index.html ──GET /api/content─────────────────────▶ api/content.js ──▶ Neon
guest RSVP ──POST /api/rsvps──────────────────────▶ api/rsvps.js ────▶ Neon (rsvps table)
admin.html ──GET  /api/rsvps (admin)──────────────▶ Guest RSVPs tab (list + CSV export)
```

- **Editable:** couple & family names (English + Gujarati), wedding/reception
  dates & ISO datetimes, every event card (add/remove/reorder, dress codes,
  colours, icons), story photos (URL or upload), venue & exact Maps links,
  RSVP deadline + WhatsApp number, theme colours, music autoplay, and
  show/hide per section — with a live preview iframe.
- **Separation of secrets:** `DATABASE_URL` and `ADMIN_PASSWORD` exist only
  as server environment variables (`api/` functions). They are never in
  browser code. If `ADMIN_PASSWORD` is unset, admin writes are refused (503).
- **Fallbacks:** if the API/Neon is unreachable (e.g. opening `index.html`
  as a file, or static-only hosting like GitHub Pages), the site silently
  uses the built-in defaults from `content-defaults.js` — the invitation
  never blanks. The admin panel likewise opens offline with an Export JSON
  backup option (see `.env.example`).

### Setup (one time)

1. Create a free project at [neon.tech](https://neon.tech) and copy its
   **connection string** (Postgres URI with `?sslmode=require`).
2. Deploy this folder to **Vercel** (a static host without serverless
   functions won't run `api/`). Vercel installs `@neondatabase/serverless`
   from `package.json` and creates the functions automatically.
3. In Vercel → Project Settings → Environment Variables, add:
   - `DATABASE_URL` = your Neon connection string
   - `ADMIN_PASSWORD` = a long, unique password (this unlocks `/admin.html`)
4. Redeploy, open `/admin.html`, log in, edit, and press **Save changes**.
   Tables (`site_content`, `rsvps` — see `sql/schema.sql`) are created
   automatically on first use; no manual SQL step is required.

### API endpoints

| Endpoint | Auth | Description |
|---|---|---|
| `GET /api/content` | public | Live site content (JSON) or factory defaults |
| `PUT /api/content` | admin | Save edited content `{ "content": { … } }` |
| `POST /api/rsvps` | public | Store a guest RSVP |
| `GET /api/rsvps` | admin | List RSVPs (for the panel) |
| `DELETE /api/rsvps?id=…` | admin | Delete one RSVP |

Local development: `npm install` then `npx vercel dev` (serves the site and
`api/` together), with `DATABASE_URL`/`ADMIN_PASSWORD` in `.env.local`
(copy `.env.example`).

---

Recreated from the reel for learning/personal use, then customised for
Milan & Purvisha (Surat, 28 Feb 2027) with a Neon-backed admin panel.
