# qrcoder

Makes QR codes for links, WiFi networks, contacts and calendar events. Runs entirely in the browser: no server, no tracking, works offline.

Open `index.html`, or run `npm start` and go to http://localhost:8000.

- `payloads.js`: form values to scannable text (URL, `WIFI:`, vCard 3.0, iCalendar)
- `qr.js`: text to QR matrix and SVG
- `app.js`, `index.html`, `style.css`: the page
- `vendor/qrcode.js`: [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) 2.0.4 (MIT)

`npm install && npm test` runs the tests, which read generated codes back with a separate decoder.
