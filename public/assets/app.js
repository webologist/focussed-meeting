/* MeetFlow — small progressive enhancements. Everything works as plain forms; JS adds convenience. */
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const pad = n => String(n).padStart(2, '0');
  const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const base = (window.FM && window.FM.base) || '/';

  // Auto-submit (checkbox toggles, date changes, filter selects)
  document.addEventListener('change', e => {
    const el = e.target;
    if (el.matches('[data-autosubmit]')) { const f = el.closest('form'); if (f) f.requestSubmit ? f.requestSubmit() : f.submit(); }
  });

  // Confirmation for destructive or bulk actions
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-confirm]');
    if (b && !window.confirm(b.getAttribute('data-confirm'))) { e.preventDefault(); e.stopPropagation(); }
  }, true);

  // Dialog close buttons
  document.addEventListener('click', e => {
    const c = e.target.closest('[data-close]');
    if (c) { const d = c.closest('dialog'); if (d) d.close(); }
  });

  // ---- Remind me ----
  const remDlg = $('#reminder-dialog');
  let remDue = '';
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-open-reminder]');
    if (!b || !remDlg) return;
    const t = new Date(); t.setDate(t.getDate() + 1);
    $('#rem-action').value = b.dataset.actionId || '';
    $('#rem-body').value = b.dataset.text || '';
    $('#rem-date').value = iso(t);
    $('#rem-time').value = '09:00';
    remDue = b.dataset.due || '';
    const before = $('#preset-before'); if (before) before.hidden = !remDue;
    remDlg.showModal();
    if (!b.dataset.text) $('#rem-body').focus();
  });
  document.addEventListener('click', e => {
    const p = e.target.closest('[data-preset]');
    if (!p) return;
    const d = new Date(); let t = '09:00';
    switch (p.dataset.preset) {
      case '1h': d.setMinutes(d.getMinutes() + 60); t = pad(d.getHours()) + ':' + pad(d.getMinutes()); break;
      case 'eve': t = '18:00'; if (d.getHours() >= 18) d.setDate(d.getDate() + 1); break;
      case 'tom': d.setDate(d.getDate() + 1); break;
      case 'mon': d.setDate(d.getDate() + (((8 - d.getDay()) % 7) || 7)); break;
      case 'before': if (remDue) { const x = new Date(remDue + 'T00:00:00'); x.setDate(x.getDate() - 1); if (iso(x) > iso(new Date())) { d.setTime(x.getTime()); } else { d.setMinutes(d.getMinutes() + 60); t = pad(d.getHours()) + ':' + pad(d.getMinutes()); } } break;
    }
    $('#rem-date').value = iso(d); $('#rem-time').value = t;
  });

  // ---- Send reminder (nudge) ----
  const nudgeDlg = $('#nudge-dialog');
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-open-nudge]');
    if (!b || !nudgeDlg) return;
    const first = (b.dataset.owner || '').split(' ')[0];
    $('#nudge-form').action = base.replace(/\/?$/, '/') + 'actions/' + b.dataset.actionId + '/nudge';
    $('#nudge-to').textContent = 'To ' + b.dataset.owner;
    $('#nudge-msg').value = 'Hi ' + first + ', a quick reminder about "' + b.dataset.text + '". It is due ' + b.dataset.due + (b.dataset.overdue === '1' ? ' and is now overdue' : '') + '. Please update the status or add a note.\n\nThanks,\n' + ((window.FM && window.FM.me) || '');
    nudgeDlg.showModal();
  });

  // ---- Mark complete: confirm first. It goes to the host for approval unless you are the host ----
  const actionUrl = (id, tail) => base.replace(/\/?$/, '/') + 'actions/' + id + '/' + tail;
  const completeDlg = $('#complete-dialog');
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-complete]');
    if (!b || !completeDlg) return;
    e.preventDefault();
    $('#complete-form').action = actionUrl(b.dataset.actionId, 'status');
    $('#complete-item').textContent = b.dataset.title || '';
    $('#complete-help').textContent = b.dataset.approver
      ? 'It will go to ' + b.dataset.approver + ' for approval. Until they approve it, you can still move it back and keep working on it.'
      : 'You’re the host for this item, so it will be marked done straight away.';
    completeDlg.showModal();
  });

  // ---- Host reviews a completed item: approve, or send it back with a message ----
  const reviewDlg = $('#review-dialog');
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-review]');
    if (!b || !reviewDlg) return;
    e.preventDefault();
    const f = $('#review-form');
    f.action = actionUrl(b.dataset.actionId, 'approve');
    $('#review-back').setAttribute('formaction', actionUrl(b.dataset.actionId, 'send-back'));
    $('#review-item').textContent = b.dataset.title || '';
    $('#review-help').textContent = (b.dataset.owner || 'The owner') + ' marked this complete. Approve it to close it, or send it back with what still needs doing.';
    f.note.value = ''; f.note.required = false;
    reviewDlg.showModal();
  });
  document.addEventListener('click', e => {
    if (e.target.id !== 'review-back') return;
    const note = $('#review-form').note;
    note.required = true;
    if (!note.value.trim()) { e.preventDefault(); note.focus(); note.reportValidity(); }
  });

  // ---- Minutes: ask for confirmation before saving, warn before leaving with unsaved changes ----
  const minutes = $('#minutes-form');
  if (minutes) {
    let dirty = false;
    minutes.addEventListener('input', () => { dirty = true; $('#minutes-state').textContent = 'Unsaved changes. Save before leaving.'; });
    minutes.addEventListener('change', () => { dirty = true; });
    window.addEventListener('beforeunload', e => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });
    const dlg = $('#minutes-confirm');
    minutes.addEventListener('submit', e => {
      const att = $('#attendance');
      // Attendance incomplete: no "finalise" question, the server keeps the text and lists who is left
      if (minutes.dataset.confirmed === '1' || !dlg || (att && +att.dataset.unmarked > 0)) { dirty = false; return; }
      e.preventDefault();
      const boxes = $$('textarea[name^="discussion"]', minutes).filter(t => !t.readOnly);
      const blank = boxes.filter(t => !t.value.trim());
      const present = att ? att.dataset.present : 0;
      const total = att ? att.dataset.total : 0;
      const items = [
        (boxes.length - blank.length) + ' of ' + boxes.length + ' agenda points have minutes',
        present + ' of ' + total + ' people marked present',
      ];
      if (blank.length) items.push('Still blank: ' + blank.slice(0, 4).map(t => t.dataset.point).join(', ') + (blank.length > 4 ? '…' : ''));
      $('#mc-summary').innerHTML = items.map((t, i) => '<li class="' + (i === 2 ? 'warn' : '') + '">' + esc(t) + '</li>').join('');
      dlg.showModal();
    });
    if (dlg) dlg.addEventListener('close', () => {
      if (dlg.returnValue === 'save') { minutes.dataset.confirmed = '1'; dirty = false; minutes.requestSubmit ? minutes.requestSubmit() : minutes.submit(); }
    });
    // Adding an action item posts the typed minutes too, so it doesn't count as leaving
    document.addEventListener('click', e => { if (e.target.closest('[data-add-action]')) dirty = false; }, true);
  }

  // ---- Copy a value (redirect URIs on the integrations page) ----
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-copy-value]');
    if (!b) return;
    const el = $(b.dataset.copyValue); if (!el) return;
    el.select();
    const done = () => { b.textContent = 'Copied'; setTimeout(() => { b.textContent = 'Copy'; }, 1500); };
    if (navigator.clipboard) navigator.clipboard.writeText(el.value).then(done, () => document.execCommand('copy') && done());
    else if (document.execCommand('copy')) done();
  });

  // ---- Drop-down menus: close when clicking elsewhere ----
  document.addEventListener('click', e => {
    $$('details.menu[open]').forEach(d => { if (!d.contains(e.target)) d.open = false; });
  });

  // ---- Quick add: icon changes when assigning to someone else ----
  const owner = $('[data-assign-select]');
  if (owner) {
    const btn = $('#qa-submit'); const me = owner.options[0] && owner.querySelector('option[selected]') ? owner.querySelector('option[selected]').value : owner.value;
    const sync = () => {
      const other = owner.value !== me;
      btn.innerHTML = other ? btn.dataset.iconOther : btn.dataset.iconSelf;
      const label = other ? 'Assign task to ' + owner.options[owner.selectedIndex].text : 'Add to-do';
      btn.setAttribute('aria-label', label); btn.title = label;
    };
    owner.addEventListener('change', sync); sync();
  }

  // ---- Attendance / invitee chips ----
  document.addEventListener('change', e => {
    const cb = e.target;
    if (cb.matches('.attend input[type=checkbox]')) cb.closest('label').classList.toggle('off', !cb.checked);
  });

  // ---- Minutes page: add action item without losing typed minutes ----
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-add-action]');
    if (!b) return;
    const box = b.closest('[data-action-form]');
    const f = $('#add-action-form');
    const get = k => box.querySelector('[data-f="' + k + '"]').value.trim();
    if (!get('title')) { box.querySelector('[data-f="title"]').focus(); return; }
    f.agenda_item_id.value = box.dataset.actionForm;
    ['title', 'priority', 'owner_id', 'deadline'].forEach(k => { f[k].value = get(k); });
    $$('#minutes-form textarea[name^="discussion"], #minutes-form textarea[name^="decision"]').forEach(t => {
      const h = document.createElement('input'); h.type = 'hidden'; h.name = t.name; h.value = t.value; f.appendChild(h);
    });
    f.submit();
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target.matches('[data-action-form] input')) { e.preventDefault(); e.target.closest('[data-action-form]').querySelector('[data-add-action]').click(); }
  });

  // ---- Copy MoM as text ----
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-copy]');
    if (!b) return;
    const el = $(b.dataset.copy); if (!el) return;
    const done = () => { const o = b.innerHTML; b.textContent = 'Copied'; setTimeout(() => { b.innerHTML = o; }, 1500); };
    if (navigator.clipboard) navigator.clipboard.writeText(el.innerText).then(done, () => { selectEl(el); });
    else selectEl(el);
  });
  function selectEl(el) { const r = document.createRange(); r.selectNodeContents(el); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }

  // ---- Note attachments preview (images get a thumbnail, documents a name chip) ----
  const files = $('#note-files');
  if (files) {
    const prev = $('#note-previews');
    const render = () => {
      prev.innerHTML = '';
      Array.from(files.files).forEach(f => {
        if (f.type.startsWith('image/')) {
          const url = URL.createObjectURL(f);
          const d = document.createElement('div'); d.className = 'thumb';
          d.innerHTML = '<img alt="">'; d.firstChild.src = url; prev.appendChild(d);
        } else {
          const d = document.createElement('div'); d.className = 'fchip';
          d.textContent = f.name; prev.appendChild(d);
        }
      });
    };
    files.addEventListener('change', render);
    const drop = $('#note-form');
    drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
    drop.addEventListener('dragleave', () => drop.classList.remove('over'));
    drop.addEventListener('drop', e => {
      e.preventDefault(); drop.classList.remove('over');
      if (e.dataTransfer.files.length) { const dt = new DataTransfer(); [...files.files, ...e.dataTransfer.files].forEach(f => dt.items.add(f)); files.files = dt.files; render(); }
    });
    document.addEventListener('paste', e => {
      const imgs = [...(e.clipboardData?.files || [])].filter(f => f.type.startsWith('image/'));
      if (!imgs.length) return;
      const dt = new DataTransfer(); [...files.files, ...imgs].forEach(f => dt.items.add(f)); files.files = dt.files; render();
    });
  }

  // ---- Declining a point request needs a message: say so on the spot instead of after a reload ----
  document.addEventListener('click', e => {
    const b = e.target.closest('.req.pending button[value="decline"]'); if (!b) return;
    const note = b.form && b.form.elements.note; if (!note || note.value.trim() !== '') return;
    e.preventDefault();
    note.setCustomValidity('Add a short message so they know why you declined.');
    note.reportValidity();
    note.addEventListener('input', () => note.setCustomValidity(''), { once: true });
  });

  // ---- SMTP presets ----
  const preset = $('#smtp-preset');
  if (preset) {
    const presets = JSON.parse(preset.dataset.presets);
    preset.addEventListener('change', () => {
      const p = presets[preset.value]; if (!p) return;
      $('#smtp-host').value = p.host;
      $('#smtp-port').value = p.port; $('#smtp-enc').value = p.encryption; $('#smtp-help').textContent = p.help;
      $('#smtp-user-label').textContent = p.user_label || 'Username (usually your email)';
      $('#smtp-pass-label').textContent = p.pass_label || 'Password or app password';
      $('#smtp-adv').hidden = preset.value !== 'custom'; // host, port and security only matter for "Other SMTP server"
    });
    $$('[data-pick-preset]').forEach(a => a.addEventListener('click', () => {
      preset.value = a.dataset.pickPreset; preset.dispatchEvent(new Event('change'));
      const d = preset.closest('details'); if (d) d.open = true;
    }));
  }

  // ---- Chart tooltips ----
  const tip = $('#tip');
  if (tip) {
    document.addEventListener('mousemove', e => {
      const el = e.target.closest && e.target.closest('[data-tip]');
      if (!el) { tip.hidden = true; return; }
      tip.innerHTML = el.getAttribute('data-tip'); tip.hidden = false;
      let x = e.clientX + 14, y = e.clientY - tip.offsetHeight - 10;
      if (x + tip.offsetWidth > innerWidth - 8) x = e.clientX - tip.offsetWidth - 14;
      if (y < 8) y = e.clientY + 16;
      tip.style.left = x + 'px'; tip.style.top = y + 'px';
    });
  }

  // ---- From / To times: moving From moves To by the same amount. To has to stay later than From ----
  const toMin = v => { const m = /^(\d{2}):(\d{2})$/.exec(v || ''); return m ? (+m[1]) * 60 + (+m[2]) : null; };
  const toTime = n => { n = Math.max(0, Math.min(23 * 60 + 59, n)); return pad(Math.floor(n / 60)) + ':' + pad(n % 60); };
  const timePair = el => { const scope = el.closest('form') || document; return { s: $('[data-t-start]', scope), e: $('[data-t-end]', scope) }; };
  const checkPair = (s, e) => {
    const a = toMin(s.value), b = toMin(e.value);
    e.setCustomValidity(a !== null && b !== null && b <= a ? 'The To time has to be later than the From time.' : '');
  };
  $$('[data-t-start]').forEach(s => {
    const { e } = timePair(s); if (!e) return;
    s.dataset.gap = String(Math.max(5, (toMin(e.value) ?? 0) - (toMin(s.value) ?? 0)));
    checkPair(s, e);
  });
  document.addEventListener('input', ev => {
    const el = ev.target;
    if (el.matches && el.matches('[data-t-start]')) {
      const { e } = timePair(el); if (!e) return;
      const a = toMin(el.value);
      if (a !== null) { e.value = toTime(a + (+el.dataset.gap || 30)); e.dispatchEvent(new Event('input', { bubbles: true })); }
      checkPair(el, e);
    } else if (el.matches && el.matches('[data-t-end]')) {
      const { s } = timePair(el); if (!s) return;
      const a = toMin(s.value), b = toMin(el.value);
      if (a !== null && b !== null && b > a) s.dataset.gap = String(b - a);
      checkPair(s, el);
    }
  });

  // ---- Meeting alerts: a pop-up before a meeting starts, 5 minutes before it ends, and when minutes are ready ----
  (function () {
    if (!$('.app')) return;
    const url = base.replace(/\/?$/, '/') + 'notifications/poll';
    const seen = new Set();
    let box = null;
    const container = () => {
      if (!box) {
        box = document.createElement('div'); box.className = 'toasts';
        box.setAttribute('role', 'region'); box.setAttribute('aria-label', 'Meeting alerts'); box.setAttribute('aria-live', 'polite');
        document.body.appendChild(box);
      }
      return box;
    };
    // Closed "minutes ready" pop-ups are remembered in this browser so they don't return on the next page.
    const closed = k => { try { return !!localStorage.getItem('mf-closed-' + k); } catch (e) { return false; } };
    const show = a => {
      if (seen.has(a.key) || closed(a.key)) return; seen.add(a.key);
      const mom = a.kind === 'mom';
      const t = document.createElement('div'); t.className = 'toast ' + a.kind;
      t.innerHTML = '<div class="t-head"><span class="t-kind">' + (mom ? 'Minutes ready' : a.kind === 'end' ? 'Meeting ending soon' : 'Meeting starting soon') + '</span><button type="button" class="t-x" aria-label="Dismiss">×</button></div>'
        + '<div class="t-text">' + esc(a.text) + '</div><div class="t-when">' + esc(a.when) + '</div>'
        + '<div class="t-actions"><a class="btn sm primary" href="' + esc(a.url) + '">' + (mom ? 'Open minutes' : 'Open meeting') + '</a>' + (a.join ? '<a class="btn sm" href="' + esc(a.join) + '" target="_blank" rel="noopener">Join</a>' : '') + '</div>';
      t.querySelector('.t-x').addEventListener('click', () => { t.remove(); if (mom) try { localStorage.setItem('mf-closed-' + a.key, '1'); } catch (e) {} });
      container().appendChild(t);
      while (box.children.length > 4) box.firstChild.remove();
    };
    const setBell = n => {
      $$('.bell').forEach(b => {
        let badge = $('.n', b);
        if (n > 0) { if (!badge) { badge = document.createElement('span'); badge.className = 'n'; b.appendChild(badge); } badge.textContent = n; }
        else if (badge) badge.remove();
      });
    };
    const poll = async () => {
      try {
        const r = await fetch(url, { credentials: 'same-origin', headers: { Accept: 'application/json' } });
        if (!r.ok || !(r.headers.get('content-type') || '').includes('json')) return;
        const d = await r.json();
        (d.alerts || []).forEach(show);
        if (typeof d.unread === 'number') setBell(d.unread);
      } catch (e) { /* offline or signed out: try again next time */ }
    };
    setTimeout(poll, 1500);
    setInterval(poll, 30000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) poll(); });
  })();

  // ---- Admin: create a user. Generate a password, show/hide it ----
  document.addEventListener('click', e => {
    const gen = e.target.closest('[data-gen-password]');
    if (gen) {
      const input = $(gen.dataset.genPassword); if (!input) return;
      const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz', digits = '23456789', all = letters + digits;
      const rnd = n => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; };
      let pw = letters[rnd(letters.length)] + digits[rnd(digits.length)];
      while (pw.length < 12) pw += all[rnd(all.length)];
      input.value = pw.split('').sort(() => rnd(3) - 1).join('');
      input.type = 'text';
      return;
    }
    const tog = e.target.closest('[data-toggle-password]');
    if (tog) { const input = $(tog.dataset.togglePassword); if (input) { input.type = input.type === 'password' ? 'text' : 'password'; tog.textContent = input.type === 'password' ? 'Show' : 'Hide'; } }
  });

  // ---- Projects: drag to set priority (mouse, touch and pen), or arrow keys on the handle ----
  const sortBody = $('[data-reorder]');
  if (sortBody) {
    const status = $('#order-status');
    const rows = () => $$('tr[data-id]', sortBody);
    const order = () => rows().map(r => r.dataset.id).join(',');
    let saved = order(), dragging = null, pointer = null, queue = Promise.resolve();
    const restore = ids => ids.split(',').forEach(id => { const r = rows().find(x => x.dataset.id === id); if (r) sortBody.appendChild(r); });
    const save = () => {
      queue = queue.then(async () => {   // one save at a time, always sending the latest order
        const now = order();
        if (now === saved) return;
        status.textContent = 'Saving…';
        try {
          const r = await fetch(sortBody.dataset.reorder, { method: 'POST', credentials: 'same-origin', headers: { Accept: 'application/json', 'X-CSRF-TOKEN': $('meta[name="csrf-token"]').content }, body: new URLSearchParams({ order: now }) });
          if (!r.ok || !(await r.json()).ok) throw new Error();
          saved = now; status.textContent = 'Order saved';
        } catch (e) { restore(saved); status.textContent = 'Could not save the order. Refresh the page and try again.'; }
      });
    };
    sortBody.addEventListener('pointerdown', e => {
      const h = e.target.closest('[data-drag]');
      if (!h || dragging || (e.pointerType === 'mouse' && e.button !== 0)) return;
      e.preventDefault();
      dragging = h.closest('tr'); pointer = e.pointerId; dragging.classList.add('dragging');
    });
    document.addEventListener('pointermove', e => {
      if (!dragging || e.pointerId !== pointer) return;
      e.preventDefault();
      if (e.clientY < 70) window.scrollBy(0, -12); else if (e.clientY > window.innerHeight - 90) window.scrollBy(0, 12);
      const others = rows().filter(r => r !== dragging);
      const before = others.find(r => { const b = r.getBoundingClientRect(); return e.clientY < b.top + b.height / 2; }) || null;
      if (dragging.nextElementSibling !== before) sortBody.insertBefore(dragging, before);
    }, { passive: false });
    const drop = e => {
      if (!dragging || e.pointerId !== pointer) return;
      dragging.classList.remove('dragging'); dragging = null;
      save();
    };
    document.addEventListener('pointerup', drop);
    document.addEventListener('pointercancel', drop);
    sortBody.addEventListener('keydown', e => {
      const h = e.target.closest('[data-drag]');
      if (!h || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
      e.preventDefault();
      const row = h.closest('tr'), next = e.key === 'ArrowUp' ? row.previousElementSibling : row.nextElementSibling;
      if (!next) return;
      sortBody.insertBefore(row, e.key === 'ArrowUp' ? next : next.nextElementSibling);
      h.focus(); save();
    });
  }

  // ---- Meeting planner ----
  const planner = $('#planner');
  if (planner) initPlanner(planner);

  function initPlanner(form) {
    const members = window.FM_MEMBERS || [];
    const meId = window.FM_ME;
    const builder = $('#agenda-builder');
    const agendaField = $('#agenda-json');
    const peopleField = $('#new-people-json');
    let uid = 0;
    const blank = () => ({ k: ++uid, title: '', details: '', presenter: '', mins: 10, subs: [] });
    let points = [];
    try { points = JSON.parse(agendaField.value || '[]').map(p => Object.assign(blank(), p, { k: ++uid })); } catch (e) { points = []; }
    if (!points.length) points = [blank(), blank()];
    let people = [];
    try { people = JSON.parse(peopleField.value || '[]'); } catch (e) { people = []; }

    const invitees = () => {
      const list = [{ id: meId, name: (members.find(m => m.id === meId) || { name: 'Me' }).name + ' (you)' }];
      $$('#member-list input:checked').forEach(cb => list.push({ id: +cb.value, name: cb.dataset.name }));
      return list;
    };

    function renderAgenda(focusKey, focusField) {
      const inv = invitees();
      builder.innerHTML = points.map((p, i) => `
        <div class="ag-card" data-k="${p.k}">
          <div class="ag-top"><span class="ag-num">${pad(i + 1)}</span>
            <input type="text" data-f="title" value="${esc(p.title)}" placeholder="${i === 0 ? 'Agenda point, e.g. Review last week’s action items' : 'Next point'}" aria-label="Agenda point ${i + 1}" style="font-weight:500" maxlength="250">
            <div class="ag-tools">
              <button type="button" class="icon-btn" data-move="-1" aria-label="Move up" ${i === 0 ? 'disabled' : ''}>▲</button>
              <button type="button" class="icon-btn" data-move="1" aria-label="Move down" ${i === points.length - 1 ? 'disabled' : ''}>▼</button>
              <button type="button" class="icon-btn" data-remove aria-label="Remove point">✕</button></div></div>
          <div class="ag-body">
            <textarea data-f="details" placeholder="Details, context, pre-reads or links (optional)" style="min-height:54px" aria-label="Details">${esc(p.details)}</textarea>
            <div class="ag-meta">
              <label class="f">Presenter<select data-f="presenter"><option value="">Not set</option>${inv.map(m => `<option value="${m.id}" ${String(p.presenter) === String(m.id) ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</select></label>
              <label class="f">Time (min)<input type="number" min="0" max="600" step="5" data-f="mins" value="${esc(p.mins)}"></label></div>
            <div class="subs">
              ${p.subs.map((s, j) => `<div class="sub-row"><input type="text" data-sub="${j}" value="${esc(s)}" placeholder="Sub-point" aria-label="Sub-point ${j + 1}" maxlength="250"><button type="button" class="icon-btn" data-rmsub="${j}" aria-label="Remove sub-point">✕</button></div>`).join('')}
              <div><button type="button" class="btn ghost sm" data-addsub>+ Sub-point</button></div></div>
          </div></div>`).join('');
      if (focusKey) {
        const card = builder.querySelector(`[data-k="${focusKey}"]`);
        const el = card && (focusField ? card.querySelector(focusField) : card.querySelector('[data-f="title"]'));
        if (el) el.focus();
      }
      updateAlloc(); preview();
    }
    const find = el => points.find(p => p.k === +el.closest('.ag-card').dataset.k);

    builder.addEventListener('input', e => {
      const p = find(e.target); if (!p) return;
      if (e.target.dataset.f) p[e.target.dataset.f] = e.target.dataset.f === 'mins' ? Math.max(0, +e.target.value || 0) : e.target.value;
      if (e.target.dataset.sub !== undefined) p.subs[+e.target.dataset.sub] = e.target.value;
      updateAlloc(); preview();
    });
    builder.addEventListener('change', e => { const p = find(e.target); if (p && e.target.dataset.f === 'presenter') p.presenter = e.target.value; });
    builder.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      const p = find(b); const i = points.indexOf(p);
      if (b.hasAttribute('data-remove')) { if (points.length > 1) points.splice(i, 1); else points[0] = blank(); renderAgenda(); }
      else if (b.dataset.move) { const j = i + +b.dataset.move; if (j >= 0 && j < points.length) { [points[i], points[j]] = [points[j], points[i]]; renderAgenda(); } }
      else if (b.hasAttribute('data-addsub')) { p.subs.push(''); renderAgenda(p.k, `[data-sub="${p.subs.length - 1}"]`); }
      else if (b.dataset.rmsub !== undefined) { p.subs.splice(+b.dataset.rmsub, 1); renderAgenda(); }
    });
    builder.addEventListener('keydown', e => {
      if (e.key !== 'Enter') return;
      if (e.target.dataset.sub !== undefined) { e.preventDefault(); const p = find(e.target); p.subs.splice(+e.target.dataset.sub + 1, 0, ''); renderAgenda(p.k, `[data-sub="${+e.target.dataset.sub + 1}"]`); }
      else if (e.target.dataset.f === 'title') { e.preventDefault(); const p = find(e.target); const n = blank(); points.splice(points.indexOf(p) + 1, 0, n); renderAgenda(n.k); }
    });
    $('#add-point').addEventListener('click', () => { const n = blank(); points.push(n); renderAgenda(n.k); });

    function durationMins() { const a = toMin($('#d-time').value), b = toMin($('#d-end').value); return a !== null && b !== null && b > a ? b - a : 30; }
    function updateAlloc() {
      const total = points.reduce((s, p) => s + (+p.mins || 0), 0);
      const dur = durationMins();
      $('#alloc-text').textContent = total + ' / ' + dur + ' min';
      $('#alloc-bar').style.width = Math.min(100, total / dur * 100) + '%';
      $('#alloc').classList.toggle('over', total > dur);
      $('#alloc-over').hidden = total <= dur;
    }

    // Invitees
    $('#member-list').addEventListener('change', () => { renderAgenda(); countInvitees(); });
    function renderPeople() {
      $('#np-list').innerHTML = people.map((p, i) => `<span class="chip">${esc(p.name)}${p.email || p.phone ? ' · ' + esc(p.email || p.phone) : ''}<button type="button" data-rmp="${i}" aria-label="Remove">×</button></span>`).join('');
      countInvitees();
    }
    $('#np-list').addEventListener('click', e => { const b = e.target.closest('[data-rmp]'); if (b) { people.splice(+b.dataset.rmp, 1); renderPeople(); } });
    if ($('#np-add')) $('#np-add').addEventListener('click', () => {
      const name = $('#np-name').value.trim(), email = $('#np-email').value.trim(), phone = $('#np-phone').value.trim();
      const chk = n => { const c = document.querySelector('input[name="' + n + '"]'); return !!(c && c.checked && !c.disabled); };
      const needEmail = chk('via_email'), needPhone = !needEmail && chk('via_whatsapp');
      const emailOk = /^\S+@\S+\.\S+$/.test(email), phoneOk = phone.replace(/\D/g, '').length >= 10;
      const bad = !name ? ['#np-name', 'Enter a name'] : (needEmail || email) && !emailOk ? ['#np-email', 'Enter a valid email'] : needPhone && !phoneOk ? ['#np-phone', 'Enter a WhatsApp number'] : null;
      if (bad) { const f = $(bad[0]); f.focus(); f.setCustomValidity(bad[1]); f.reportValidity(); setTimeout(() => f.setCustomValidity(''), 2000); return; }
      people.push({ name, email, phone }); $('#np-name').value = $('#np-email').value = $('#np-phone').value = ''; renderPeople(); $('#np-name').focus();
    });
    function countInvitees() { const n = $$('#member-list input:checked').length + people.length; $('#inv-count').textContent = n + (n === 1 ? ' person' : ' people') + ' invited'; }

    // Platform
    const plat = $('#d-plat');
    const syncPlat = () => {
      $('#loc-wrap').hidden = plat.value !== 'inperson';
      const w = $('#plat-warn');
      const missing = (plat.value === 'meet' && w.dataset.google !== '1') || (plat.value === 'teams' && w.dataset.ms !== '1');
      w.hidden = !missing;
      $('#plat-warn-text').textContent = missing ? (plat.value === 'meet' ? 'Google Meet' : 'Microsoft Teams') + ' isn’t connected yet, so no meeting link can be created.' : '';
      preview();
    };
    plat.addEventListener('change', syncPlat);
    const proj = $('#d-project');
    if (proj) proj.addEventListener('change', () => {
      const isNew = proj.value === '-1';
      $('#new-project-wrap').hidden = !isNew; $('#d-new-project').required = isNew;
      if (isNew) $('#d-new-project').focus();
      preview();
    });
    $$('[data-preview]', form).forEach(el => el.addEventListener('input', () => { preview(); updateAlloc(); }));

    // Repeat: mirrors the server rules so the host sees how many meetings this will create
    const rep = $('#d-repeat'), until = $('#d-until');
    const PHRASE = { daily: 'every day', weekdays: 'every weekday (Mon–Fri)', weekly: 'every week', biweekly: 'every 2 weeks', monthly: 'every month' };
    const fmtDay = x => new Date(x + 'T12:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
    function repeatInfo() {
      if (!rep || rep.value === 'none') return null;
      const start = $('#d-date').value, end = until.value;
      if (!start) return { problem: 'Pick the first date.' };
      const s = new Date(start + 'T12:00:00');
      if (rep.value === 'weekdays' && (s.getDay() === 0 || s.getDay() === 6)) return { problem: 'A Monday–Friday repeat has to start on a weekday. Pick a weekday as the first date.' };
      if (rep.value === 'monthly' && s.getDate() > 28) return { problem: 'A monthly repeat needs a first date between the 1st and the 28th, so it exists in every month.' };
      if (!end || end <= start) return { problem: 'Pick the date the repeat ends. It has to be after the first meeting.' };
      const u = new Date(end + 'T12:00:00'); const dates = []; let d = new Date(s), i = 0;
      while (d <= u && dates.length <= 60) {
        dates.push(iso(d)); i++;
        if (rep.value === 'daily') d.setDate(d.getDate() + 1);
        else if (rep.value === 'weekdays') { do { d.setDate(d.getDate() + 1); } while (d.getDay() === 0 || d.getDay() === 6); }
        else if (rep.value === 'weekly') d.setDate(d.getDate() + 7);
        else if (rep.value === 'biweekly') d.setDate(d.getDate() + 14);
        else d = new Date(s.getFullYear(), s.getMonth() + i, s.getDate(), 12);
      }
      if (dates.length > 60) return { problem: 'That repeats more than 60 times. Choose an earlier end date.' };
      if (dates.length < 2) return { problem: 'With that end date the meeting would not repeat. Pick a later end date.' };
      return { dates };
    }
    function syncRepeat() {
      if (!rep) return;
      const on = rep.value !== 'none';
      $('#repeat-until-wrap').hidden = !on; until.required = on;
      if (on && !until.value && $('#d-date').value) { const x = new Date($('#d-date').value + 'T12:00:00'); x.setMonth(x.getMonth() + 3); until.value = iso(x); }
      const info = repeatInfo(), note = $('#repeat-note');
      note.hidden = !on;
      note.style.color = info && info.problem ? 'var(--high)' : '';
      note.textContent = !on ? '' : info.problem ? info.problem : plural(info.dates.length, 'meeting') + ', ' + PHRASE[rep.value] + ': ' + fmtDay(info.dates[0]) + ' to ' + fmtDay(info.dates[info.dates.length - 1]) + '. Everyone gets one invite for the whole series.';
      const row = $('#pv-repeat-row');
      row.hidden = !on || !info || !!info.problem;
      if (!row.hidden) $('#pv-repeat').textContent = PHRASE[rep.value] + ' until ' + fmtDay(until.value) + ' (' + plural(info.dates.length, 'meeting') + ')';
    }
    const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
    if (rep) { rep.addEventListener('change', syncRepeat); until.addEventListener('input', syncRepeat); $('#d-date').addEventListener('input', syncRepeat); }

    function preview() {
      const title = $('#d-title').value.trim() || 'Untitled meeting';
      $('#pv-title').textContent = title; $('#pv-title2').textContent = title;
      const note = ($('#d-note') && $('#d-note').value.trim()) || '';
      $('#pv-note').hidden = !note; $('#pv-note').textContent = note;
      const proj = $('#d-project');
      const projName = !proj || !proj.value ? '' : (proj.value === '-1' ? $('#d-new-project').value.trim() : proj.options[proj.selectedIndex].text);
      $('#pv-project-row').hidden = !projName; $('#pv-project').textContent = projName;
      const d = $('#d-date').value, t = $('#d-time').value, t2 = $('#d-end').value;
      let when = '';
      const clock = (day, hm) => new Date(day + 'T' + (hm || '00:00')).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
      if (d) { const x = new Date(d + 'T' + (t || '00:00')); when = x.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) + ', ' + clock(d, t) + (t2 ? ' – ' + clock(d, t2) : ''); }
      $('#pv-when').textContent = when + ' (' + durationMins() + ' min)';
      syncRepeat();
      $('#pv-where').textContent = plat.value === 'inperson' ? ($('#d-loc').value || 'Location to be confirmed') : (plat.value === 'meet' ? 'Google Meet link' : 'Microsoft Teams link') + ' (created when you send)';
      const inv = invitees();
      const pts = points.filter(p => p.title.trim());
      $('#pv-agenda').innerHTML = pts.length ? '<ol>' + pts.map(p => {
        const who = inv.find(m => String(m.id) === String(p.presenter));
        const meta = [who ? who.name.replace(' (you)', '') : '', p.mins ? p.mins + ' min' : ''].filter(Boolean).join(' · ');
        return `<li><b>${esc(p.title)}</b>${meta ? ` <span class="tag">${esc(meta)}</span>` : ''}${p.details.trim() ? `<div class="faint" style="white-space:pre-wrap">${esc(p.details)}</div>` : ''}${p.subs.filter(s => s.trim()).length ? '<ul>' + p.subs.filter(s => s.trim()).map(s => `<li>${esc(s)}</li>`).join('') + '</ul>' : ''}</li>`;
      }).join('') + '</ol>' : '<div class="faint">Add agenda points</div>';
    }

    form.addEventListener('submit', e => {
      const pts = points.filter(p => p.title.trim()).map(p => ({ title: p.title.trim(), details: p.details.trim(), presenter: p.presenter, mins: +p.mins || 0, subs: p.subs.map(s => s.trim()).filter(Boolean) }));
      if (!pts.length) { e.preventDefault(); const first = builder.querySelector('[data-f="title"]'); first.setCustomValidity('Add at least one agenda point'); first.reportValidity(); setTimeout(() => first.setCustomValidity(''), 2000); return; }
      if (!$$('#member-list input:checked').length && !people.length) { e.preventDefault(); if ($('#np-name')) $('#np-name').focus(); alert('Add at least one invitee.'); return; }
      const rp = repeatInfo();
      if (rp && rp.problem) { e.preventDefault(); syncRepeat(); (rep.value === 'weekdays' || rep.value === 'monthly' ? $('#d-date') : until).focus(); $('#repeat-note').scrollIntoView({ block: 'center' }); return; }
      const proj = $('#d-project');
      if (proj && proj.value === '-1' && !$('#d-new-project').value.trim()) { e.preventDefault(); $('#d-new-project').focus(); $('#d-new-project').reportValidity(); return; }
      agendaField.value = JSON.stringify(pts);
      peopleField.value = JSON.stringify(people);
    });

    renderAgenda(); renderPeople(); syncPlat();
  }
})();
