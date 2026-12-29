# qrcoder

Makes QR codes for links, WiFi networks, contacts and calendar events.

**Use it at https://s4lresearch.org/qrcoder/**

Codes are generated in your browser, and nothing you type is sent anywhere. Download them as PNG or SVG, or copy the image.

WiFi codes contain the network password in readable form, so share them only with people who may have it.

## Run it locally

Open `index.html`, or run `npm start` and go to http://localhost:8000. There is no build step, and it works offline.

## Development

- `payloads.js`: form values to scannable text (URL, `WIFI:`, vCard 3.0, iCalendar)
- `qr.js`: text to QR matrix and SVG
- `app.js`, `index.html`, `style.css`: the page
- `vendor/qrcode.js`: [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) 2.0.4 (MIT)

`npm install && npm test` runs the tests, which read generated codes back with a separate decoder.

## Deployment

GitHub Pages serves the root of the `main` branch, so every push to `main` updates the site. Tests do not run automatically; run them before pushing.
