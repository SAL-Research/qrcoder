process.env.TZ = 'Europe/Berlin';
const test = require('node:test');
const assert = require('node:assert/strict');
const jsQR = require('jsqr');
const Payloads = require('../payloads.js');
const QR = require('../qr.js');

// Rasterise a matrix and read it back with an independent decoder.
function scan(text, level = 'M') {
  const m = QR.encode(text, level);
  const scale = 4;
  const size = (m.size + QR.QUIET_ZONE * 2) * scale;
  const px = new Uint8ClampedArray(size * size * 4).fill(255);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = Math.floor(y / scale) - QR.QUIET_ZONE;
      const c = Math.floor(x / scale) - QR.QUIET_ZONE;
      if (r >= 0 && c >= 0 && r < m.size && c < m.size && m.isDark(r, c)) {
        px.fill(0, (y * size + x) * 4, (y * size + x) * 4 + 3);
      }
    }
  }
  const hit = jsQR(px, size, size);
  return hit && Buffer.from(hit.binaryData).toString('utf8');
}

test('links get a scheme and are validated', () => {
  const url = (u) => Payloads.url({ url: u });
  assert.equal(url(' example.com/a?b=1&c=2 ').text, 'https://example.com/a?b=1&c=2');
  assert.equal(url('http://example.com/').text, 'http://example.com/');
  assert.equal(url('example.com:8080/x').text, 'https://example.com:8080/x');
  assert.equal(url('mailto:a@b.co').text, 'mailto:a@b.co');
  for (const bad of ['', 'hello', 'not a url', 'javascript:alert(1)']) assert.ok(url(bad).error, bad);
});

test('wifi escapes special characters and keeps spaces', () => {
  assert.equal(
    Payloads.wifi({ ssid: 'Cafe; "Bar"', security: 'WPA', password: ' p:a,s\\s;1 ' }).text,
    'WIFI:T:WPA;S:Cafe\\; \\"Bar\\";P: p\\:a\\,s\\\\s\\;1 ;;');
  assert.equal(
    Payloads.wifi({ ssid: 'Open', security: 'nopass', password: 'left over', hidden: true }).text,
    'WIFI:T:nopass;S:Open;H:true;;');
  assert.equal(Payloads.wifi({ ssid: 'x', password: 'short' }).field, 'password');
  assert.equal(Payloads.wifi({ ssid: 'x'.repeat(33), security: 'nopass' }).field, 'ssid');
});

test('contact builds a vCard', () => {
  const { text } = Payloads.contact({
    firstName: 'Ada', lastName: 'Lovelace', org: 'Engines, Ltd; UK', mobile: '+44 1', email: 'ada@example.com',
    website: 'example.com', city: 'London', note: 'one\ntwo',
  });
  assert.deepEqual(text.split('\r\n'), [
    'BEGIN:VCARD', 'VERSION:3.0', 'N:Lovelace;Ada;;;', 'FN:Ada Lovelace', 'ORG:Engines\\, Ltd\\; UK',
    'TEL;TYPE=CELL:+44 1', 'EMAIL:ada@example.com', 'URL:https://example.com/', 'ADR:;;;London;;;',
    'NOTE:one\\ntwo', 'END:VCARD',
  ]);
  assert.match(Payloads.contact({ org: 'Acme' }).text, /FN:Acme/);
  assert.equal(Payloads.contact({}).field, 'firstName');
  assert.equal(Payloads.contact({ firstName: 'A', email: 'nope' }).field, 'email');
});

test('timed events are converted to UTC, including across daylight saving', () => {
  const base = { summary: 'Talk', startTime: '10:00', endTime: '11:30' };
  const winter = Payloads.event({ ...base, startDate: '2027-01-15', endDate: '2027-01-15' }).text;
  assert.match(winter, /DTSTART:20270115T090000Z\r\nDTEND:20270115T103000Z/);
  const summer = Payloads.event({ ...base, startDate: '2027-07-15', endDate: '2027-07-15' }).text;
  assert.match(summer, /DTSTART:20270715T080000Z/);
  assert.equal(
    Payloads.event({ ...base, startDate: '2027-01-15', endDate: '2027-01-15', endTime: '09:00' }).field, 'endTime');
});

test('all-day events use an exclusive end date', () => {
  const { text } = Payloads.event({ summary: 'Trip', allDay: true, startDate: '2026-12-30', endDate: '2026-12-31' });
  assert.match(text, /DTSTART;VALUE=DATE:20261230\r\nDTEND;VALUE=DATE:20270101/);
});

test('every type scans back exactly at every damage tolerance', () => {
  const samples = [
    Payloads.url({ url: 'example.com/menu' }),
    Payloads.wifi({ ssid: 'Kahve ☕ Evi', password: 'şifre;1234' }),
    Payloads.contact({ firstName: 'Zoë', lastName: 'Yağmur', mobile: '+49 151 23456789', note: '日本語' }),
    Payloads.event({ summary: 'Yılbaşı 🎉', allDay: true, startDate: '2026-12-31', endDate: '2026-12-31' }),
  ];
  for (const { text } of samples) {
    for (const level of 'LMQH') assert.equal(scan(text, level), text);
  }
});

test('text that does not fit returns null', () => {
  assert.equal(QR.encode('x'.repeat(3000), 'L'), null);
});
