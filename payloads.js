// Turns form values into the text a phone's scanner understands.
// Pure functions, no DOM. Each builder returns { text } or { error, field }.
// `error` is what to tell the user; `field` is the input it refers to.
(function (root) {
  'use strict';

  const fail = (field, error) => ({ field, error });
  const trim = (v) => (v || '').trim();
  const byteLength = (s) => new TextEncoder().encode(s).length;

  // ---- Links ----

  function parseUrl(raw) {
    const input = trim(raw);
    if (!input) return null;
    // "example.com:8080" looks like a scheme too, so only trust "://" and
    // the well-known schemes that go without it.
    const hasScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(input) || /^(mailto|tel|sms|geo):/i.test(input);
    let url;
    try {
      url = new URL(hasScheme ? input : 'https://' + input);
    } catch {
      return null;
    }
    const host = url.hostname;
    if (!hasScheme && !host.includes('.') && !host.startsWith('[') && host !== 'localhost') return null;
    return url.href;
  }

  function url({ url: raw }) {
    if (!trim(raw)) return fail('url', 'Enter a link');
    const href = parseUrl(raw);
    return href ? { text: href } : fail('url', 'Enter a full link, like example.com/menu');
  }

  // ---- WiFi ----

  const escapeWifi = (s) => s.replace(/([\\;,:"])/g, '\\$1');

  // Network names and passwords are not trimmed: spaces in them are significant.
  function wifi({ ssid = '', security = 'WPA', password = '', hidden = false }) {
    if (!ssid) return fail('ssid', 'Enter the network name');
    if (byteLength(ssid) > 32) return fail('ssid', 'Network names can be at most 32 bytes long');
    if (security !== 'nopass') {
      if (!password) return fail('password', 'Enter the WiFi password');
      if (security === 'WPA' && !/^[0-9a-f]{64}$/i.test(password) &&
          (byteLength(password) < 8 || byteLength(password) > 63)) {
        return fail('password', 'WPA passwords are 8 to 63 characters long');
      }
    }
    let text = `WIFI:T:${security};S:${escapeWifi(ssid)};`;
    if (security !== 'nopass') text += `P:${escapeWifi(password)};`;
    if (hidden) text += 'H:true;';
    return { text: text + ';' };
  }

  // ---- Contacts (vCard 3.0) and events (iCalendar) share text escaping ----

  const escapeText = (s) =>
    trim(s).replace(/\\/g, '\\\\').replace(/\r\n|\r|\n/g, '\\n').replace(/([,;])/g, '\\$1');

  function contact(f) {
    const v = (k) => escapeText(f[k]);
    const fullName = [trim(f.firstName), trim(f.lastName)].filter(Boolean).join(' ') || trim(f.org);
    if (!fullName) return fail('firstName', 'Enter a name or a company');
    if (trim(f.email) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trim(f.email))) {
      return fail('email', 'Enter an email like name@example.com');
    }
    let website = '';
    if (trim(f.website)) {
      website = parseUrl(f.website);
      if (!website) return fail('website', 'Enter a full link, like example.com');
    }

    const lines = ['BEGIN:VCARD', 'VERSION:3.0'];
    lines.push(`N:${v('lastName')};${v('firstName')};;;`, `FN:${escapeText(fullName)}`);
    if (v('org')) lines.push(`ORG:${v('org')}`);
    if (v('title')) lines.push(`TITLE:${v('title')}`);
    if (v('mobile')) lines.push(`TEL;TYPE=CELL:${v('mobile')}`);
    if (v('workPhone')) lines.push(`TEL;TYPE=WORK:${v('workPhone')}`);
    if (v('email')) lines.push(`EMAIL:${v('email')}`);
    if (website) lines.push(`URL:${website}`);
    const address = ['street', 'city', 'region', 'postcode', 'country'].map(v);
    if (address.some(Boolean)) lines.push(`ADR:;;${address.join(';')}`);
    if (v('note')) lines.push(`NOTE:${v('note')}`);
    lines.push('END:VCARD');
    return { text: lines.join('\r\n') };
  }

  // Dates are "YYYY-MM-DD", times "HH:MM", in the browser's timezone.
  const utcStamp = (date) => date.toISOString().replace(/[-:]|\.\d{3}/g, '');

  function dayAfter(day) {
    const d = new Date(`${day}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 1);
    return d.toISOString().slice(0, 10);
  }

  function event(f) {
    if (!trim(f.summary)) return fail('summary', 'Enter the event name');
    if (!f.startDate) return fail('startDate', 'Choose a start date');
    if (!f.endDate) return fail('endDate', 'Choose an end date');

    let start, end;
    if (f.allDay) {
      if (f.endDate < f.startDate) return fail('endDate', 'The event ends before it starts');
      // iCalendar end dates are exclusive.
      start = `DTSTART;VALUE=DATE:${f.startDate.replace(/-/g, '')}`;
      end = `DTEND;VALUE=DATE:${dayAfter(f.endDate).replace(/-/g, '')}`;
    } else {
      if (!f.startTime) return fail('startTime', 'Choose a start time');
      if (!f.endTime) return fail('endTime', 'Choose an end time');
      const from = new Date(`${f.startDate}T${f.startTime}`);
      const to = new Date(`${f.endDate}T${f.endTime}`);
      if (isNaN(from)) return fail('startDate', 'Choose a valid start date');
      if (isNaN(to)) return fail('endDate', 'Choose a valid end date');
      if (to <= from) return fail('endTime', 'The event must end after it starts');
      // UTC, so the event lands at the right moment in any timezone.
      start = `DTSTART:${utcStamp(from)}`;
      end = `DTEND:${utcStamp(to)}`;
    }

    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'BEGIN:VEVENT', `SUMMARY:${escapeText(f.summary)}`, start, end];
    if (trim(f.location)) lines.push(`LOCATION:${escapeText(f.location)}`);
    if (trim(f.description)) lines.push(`DESCRIPTION:${escapeText(f.description)}`);
    lines.push('END:VEVENT', 'END:VCALENDAR');
    return { text: lines.join('\r\n') };
  }

  const api = { url, wifi, contact, event };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Payloads = api;
})(typeof self !== 'undefined' ? self : globalThis);
