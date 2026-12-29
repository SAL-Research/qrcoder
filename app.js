(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const form = $('form');
  const fields = form.elements;
  const buttons = [$('png'), $('svg'), $('copy')];
  const PNG_MIN_SIZE = 1024;

  let matrix = null;
  const touched = new Set(); // fields the user has left, so errors don't appear mid-typing

  const currentType = () => fields.type.value;

  function values() {
    const out = {};
    for (const el of form.querySelectorAll(`section[data-type="${currentType()}"] [name]`)) {
      out[el.name] = el.type === 'checkbox' ? el.checked : el.value;
    }
    return out;
  }

  function markInvalid(name) {
    for (const el of form.querySelectorAll('[aria-invalid]')) {
      el.removeAttribute('aria-invalid');
      el.removeAttribute('aria-describedby');
    }
    if (!name) return;
    fields[name].setAttribute('aria-invalid', 'true');
    fields[name].setAttribute('aria-describedby', 'status');
  }

  function setStatus(message, isError) {
    // Rewriting identical text would make screen readers repeat it.
    if ($('status').textContent !== message) $('status').textContent = message;
    $('status').classList.toggle('error', !!isError);
  }

  function render() {
    const type = currentType();
    for (const s of form.querySelectorAll('section')) s.hidden = s.dataset.type !== type;
    $('password-field').hidden = fields.security.value === 'nopass';
    for (const el of form.querySelectorAll('.time')) el.hidden = fields.allDay.checked;

    const result = Payloads[type](values());
    matrix = null;
    if (result.error) {
      const isError = touched.has(result.field) && fields[result.field].value !== '';
      markInvalid(isError ? result.field : null);
      setStatus(result.error, isError);
    } else {
      markInvalid(null);
      matrix = QR.encode(result.text, $('level').value);
      if (matrix) setStatus('Ready to scan');
      else setStatus('That is too much text for one QR code. Shorten it or lower the damage tolerance.', true);
    }

    $('code').toggleAttribute('data-empty', !matrix);
    $('code').innerHTML = matrix ? QR.toSvg(matrix) : '';
    if (matrix) {
      const svg = $('code').firstChild;
      svg.setAttribute('role', 'img');
      svg.setAttribute('aria-label', 'QR code');
    }
    for (const b of buttons) b.disabled = !matrix;
    $('raw').hidden = !matrix;
    $('text').textContent = matrix ? result.text : '';
  }

  // ---- Event dates ----

  const pad = (n) => String(n).padStart(2, '0');
  const readMoment = (which) => new Date(`${fields[which + 'Date'].value}T${fields[which + 'Time'].value}`);
  function writeMoment(which, d) {
    fields[which + 'Date'].value = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    fields[which + 'Time'].value = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  const HOUR = 3600e3;
  let duration = HOUR;

  function initEvent() {
    const start = new Date();
    start.setHours(start.getHours() + 1, 0, 0, 0);
    writeMoment('start', start);
    writeMoment('end', new Date(+start + HOUR));
    $('timezone').textContent =
      `Times are in your timezone, ${Intl.DateTimeFormat().resolvedOptions().timeZone}. Phones elsewhere convert them.`;
  }

  // Moving the start keeps the event the same length.
  function syncEventDates(name) {
    if (!/^(start|end)(Date|Time)$/.test(name)) return;
    const start = readMoment('start');
    if (isNaN(start)) return;
    if (name.startsWith('start')) {
      writeMoment('end', new Date(+start + duration));
    } else {
      const length = readMoment('end') - start;
      if (length >= 0) duration = length;
    }
  }

  // ---- Export ----

  function toPngBlob() {
    const full = matrix.size + QR.QUIET_ZONE * 2;
    const scale = Math.ceil(PNG_MIN_SIZE / full); // whole pixels keep the edges sharp
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = full * scale;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#000';
    for (let r = 0; r < matrix.size; r++) {
      for (let c = 0; c < matrix.size; c++) {
        if (matrix.isDark(r, c)) {
          ctx.fillRect((c + QR.QUIET_ZONE) * scale, (r + QR.QUIET_ZONE) * scale, scale, scale);
        }
      }
    }
    return new Promise((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG export failed'))), 'image/png'));
  }

  function download(blob, extension) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `qr-${currentType() === 'url' ? 'link' : currentType()}.${extension}`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  $('png').addEventListener('click', async () => download(await toPngBlob(), 'png'));
  $('svg').addEventListener('click', () =>
    download(new Blob([QR.toSvg(matrix)], { type: 'image/svg+xml' }), 'svg'));
  $('copy').addEventListener('click', async () => {
    try {
      // Safari needs the promise itself, not the awaited blob.
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': toPngBlob() })]);
      setStatus('Image copied');
    } catch {
      setStatus('Your browser blocked copying. Download the PNG instead.', true);
    }
  });

  form.addEventListener('input', render);
  form.addEventListener('change', (e) => {
    touched.add(e.target.name);
    syncEventDates(e.target.name);
    render();
  });
  form.addEventListener('submit', (e) => e.preventDefault());
  $('level').addEventListener('change', render);

  initEvent();
  render();
})();
