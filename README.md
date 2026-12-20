# Uncanny X-Men #212 WebAR

Live: https://rafirdy14-beep.github.io/xmen212-ar/

```
Uncanny X-Men #212 - WebAR prototype (no Kivicube)

What it is
  index.html    AR page: opens the phone camera, recognises the artwork, plays the overlay
  preview.html  the same animation over the flat image, no camera needed
  overlay.js    the animation (colour flood, claw slashes, claw gleam; 9 s loop)
  targets.mind  compiled MindAR tracking target for the artwork
  art.jpg       the artwork (used to build the coloured overlay)
  lib/          MindAR 1.2.5, three.js 0.160, qrcode-generator (all open source, self-hosted)

Put it online (one step, free)
  1. Go to https://app.netlify.com/drop
  2. Drag this whole folder (the one containing index.html) onto the page.
  3. Netlify gives you an https://....netlify.app address. Sign in (free) to keep it permanently.
Open that address on a computer and the page shows a QR code for phones to scan.

Any static HTTPS host works too (GitHub Pages, Cloudflare Pages, Vercel). The camera only works over https.

Tips for printing / scanning
  - Print the artwork with a white border; matte paper reduces glare.
  - Hold the phone so the whole artwork is in view; the show restarts each time the art is found.
```
