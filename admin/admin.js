(() => {
  'use strict';

  const $ = (selector, root = document) => root.querySelector(selector);
  const workspace = $('#workspace');
  const loginForm = $('#login-form');
  const ACCESS = {owner:['overview','pages','products','media','seo','enquiries','analytics','customers','publish','team','integrations','audit','backups','settings'],manager:['overview','pages','products','media','seo','enquiries','analytics','customers','publish','settings'],editor:['overview','pages','products','media','seo','settings'],sales:['overview','enquiries','analytics','settings'],viewer:['overview','settings']};
  const ROLE_LABELS={owner:'Owner',manager:'Manager',editor:'Content editor',sales:'Sales executive',viewer:'Viewer'};
  const allowed=view=>Boolean(user&&Object.hasOwn(ACCESS,user.role)&&ACCESS[user.role].includes(view));
  const roleOptions=role=>Object.entries(ROLE_LABELS).filter(([id])=>id!=='owner').map(([id,label])=>'<option value="'+id+'"'+(id===role?' selected':'')+'>'+label+'</option>').join('');
  const updateNavigation=()=>document.querySelectorAll('.sidebar [data-view]').forEach(el=>{el.hidden=!allowed(el.dataset.view);});
  const VIEWS = new Set(['overview', 'pages', 'products', 'media', 'seo', 'enquiries', 'analytics', 'publish', 'team', 'integrations', 'audit', 'backups', 'settings', 'customers']);
  const STATUS_LABELS = { new: 'New', contacted: 'Contacted', closed: 'Closed' };
  const EMAIL_LABELS = { pending: 'Queued', accepted: 'Accepted by email service', review: 'Needs review' };
  const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
  const date = value => new Date(value).toLocaleString();
  const button = (label, attrs = '') => `<button type="button" ${attrs}>${label}</button>`;
  const emptyRow = (cols, text) => `<tr><td colspan="${cols}">${text}</td></tr>`;
  let csrf = '', user = null, content = null, media = [], categories = {}, pageFields = [], pageGroup = '';
  let view = 'overview', productId = 'onions', dirty = false, locked = false;
  let releaseMode = '', enquiries = [], noticeTimer, workspaceFocusPending = false;

  function message(text, error = false) {
    const el = $(error ? '#error' : '#notice');
    el.textContent = text;
    el.hidden = false;
    if (error) {
      $('#notice').hidden = true;
      el.focus();
    } else {
      $('#error').hidden = true;
      clearTimeout(noticeTimer);
      noticeTimer = setTimeout(() => { el.hidden = true; }, 6500);
    }
  }

  function setDirty(value) {
    dirty = value;
    $('#mode-label').textContent = [releaseMode, dirty ? 'Unsaved changes' : ''].filter(Boolean).join(' · ');
  }

  // Serialize operations so navigation and edits cannot race a save or publication.
  async function run(task, trigger, { quiet401 = false } = {}) {
    if (locked) return;
    locked = true;
    workspaceFocusPending = false;
    $('#error').hidden = true;
    workspace.inert = true;
    workspace.setAttribute('aria-busy', 'true');
    loginForm.inert = true;
    if (trigger) { trigger.disabled = true; trigger.setAttribute('aria-busy', 'true'); }
    let ok = false;
    try {
      await task();
      ok = true;
    } catch (error) {
      if (!(quiet401 && error.status === 401)) message(error.message || 'Request failed.', true);
    } finally {
      locked = false;
      workspace.inert = false;
      workspace.removeAttribute('aria-busy');
      loginForm.inert = false;
      if (trigger) { trigger.disabled = false; trigger.removeAttribute('aria-busy'); }
      if (ok && !$('#admin-shell').hidden && (workspaceFocusPending || !document.activeElement || document.activeElement === document.body)) workspace.focus();
    }
  }

  async function api(path, options = {}) {
    if (!path.startsWith('/api/')) throw new Error('Invalid request.');
    const headers = {
      'Content-Type': 'application/json',
      ...(csrf ? { 'X-CSRF-Token': csrf } : {}),
      ...options.headers
    };
    let res;
    try {
      res = await fetch(path, { ...options, headers, credentials: 'same-origin', cache: 'no-store' });
    } catch {
      throw new Error('Connection unavailable. Check your network and reload before repeating an uncertain save.');
    }
    if (res.status === 401 && path !== '/api/login') signedOut();
    let data;
    try { data = await res.json(); }
    catch { throw Object.assign(new Error('The server returned an unexpected response. Try reloading.'), { status: res.status }); }
    if (!res.ok) {
      const reason = res.status === 401 && path !== '/api/login' ? 'Session expired. Sign in again.'
        : res.status === 409 ? (data.error || 'A conflicting update occurred.') + ' Reload the latest draft before retrying.'
        : res.status >= 500 ? 'The server could not complete this request. Verify its state before retrying.'
        : data.error || 'Unable to complete the request.';
      throw Object.assign(new Error(reason), { status: res.status });
    }
    return data;
  }

  function signedOut() {
    csrf = ''; user = null; content = null; media = []; categories = {}; enquiries = []; pageFields = []; pageGroup = '';
    view = 'overview'; productId = 'onions'; releaseMode = ''; setDirty(false);
    workspace.replaceChildren();
    $('#account-label').textContent = '';
    document.querySelectorAll('[data-owner]').forEach(el => { el.hidden = true; });
    $('#admin-shell').hidden = true;
    $('#login-screen').hidden = false;
    loginForm.reset();
  }

  async function signedIn(data) {
    user = data.user;
    csrf = data.csrf;
    $('#login-screen').hidden = true;
    $('#admin-shell').hidden = false;
    loginForm.reset();
    $('#account-label').textContent = user.email + ' · ' + (ROLE_LABELS[user.role]||user.role);
    updateNavigation();
    workspace.innerHTML = '<p>Loading workspace…</p>';
    try {
      if(allowed('pages')) await loadContent();
      await render('overview');
    } catch (err) {
      if (user) workspace.innerHTML = '<section class="panel"><h1>Workspace unavailable</h1><p>Try loading the dashboard again.</p><button type="button" data-view="overview">Retry</button></section>';
      throw err;
    }
  }

  async function loadContent() {
    const data = await api('/api/admin/content');
    content = data.content;
    content.pages ??= {};
    pageFields = Array.isArray(data.pageFields) ? data.pageFields : [];
    if (!pageFields.some(field => field.group === pageGroup)) pageGroup = pageFields[0]?.group || '';
    media = data.media;
    categories = Object.fromEntries(data.categories.map(p => [p.id, p.name]));
    releaseMode = data.public ? 'Public release mode' : 'Private review · noindex';
    setDirty(false);
    if (!content.products.some(p => p.id === productId)) productId = content.products[0]?.id;
  }

  function head(title, description, actions = '') {
    return `<div class="page-head"><div><h1>${title}</h1><p>${description}</p></div><div class="actions">${actions}</div></div>`;
  }

  function field(name, label, value, max = 500, area = false, min = 0) {
    const attrs = `name="${escape(name)}" maxlength="${max}"${min ? ` minlength="${min}" required` : ''}`;
    return `<label>${escape(label)}${area
      ? `<textarea ${attrs} rows="4">${escape(value)}</textarea>`
      : `<input ${attrs} value="${escape(value)}">`}</label>`;
  }

  function imagePreview(path, id) {
    if (path === '/assets/' + id + '.webp') return path;
    const match = /^\/assets\/uploads\/([0-9a-f-]{36})\.webp$/i.exec(path);
    return match ? '/api/admin/media/' + match[1] : '/assets/' + id + '.webp';
  }

  function pairs(name, values) {
    return `<div data-pairs="${name}">${values.map(([label, body]) =>
      `<div class="pair">${field('pair-label', 'Label / question', label, 160, false, 2)}
      ${field('pair-value', 'Details / answer', body, 800, true, 3)}
      ${button('Remove', 'data-remove-pair')}</div>`).join('')}</div>
      ${button(name === 'specs' ? 'Add requirement' : 'Add question', `data-add-pair="${name}"`)}`;
  }

  function table(headers, rows) {
    return `<div class="table-wrap"><table><thead><tr>${headers.map(h => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>`;
  }

  function statusBadge(status) {
    return `<span class="badge${status === 'new' ? ' status-new' : ''}">${escape(STATUS_LABELS[status] || status)}</span>`;
  }

  function metric(label, value, hint = '') {
    return `<div class="card"><p>${escape(label)}</p><strong>${escape(value)}</strong>${hint ? `<p>${escape(hint)}</p>` : ''}</div>`;
  }

  async function overview() {
    const stats = await api('/api/admin/overview');
    if(!content){categories=Object.fromEntries((stats.categories||[]).map(p=>[p.id,p.name]));releaseMode=stats.public?'Public release mode':'Private review · noindex';}
    return head('Overview', 'Manage content and review business activity.', button('Refresh','data-view="overview"')) +
      `<div class="cards">
        ${metric('Product categories', stats.productCategories)}
        ${metric('Saved draft revision', stats.draftRevision, 'Publish separately')}
        ${metric('Uploaded images', stats.mediaCount)}
        ${stats.enquiries ? metric('New enquiries', stats.enquiries.new, 'All recorded website enquiries') + metric('Enquiries in last 30 days', stats.enquiries.last30Days) + metric('Total enquiries', stats.enquiries.total) : ''}
      </div>
      <section class="panel"><h2>Quick actions</h2><div class="actions">
        ${allowed('pages')?button('Edit pages', 'data-view="pages" class="primary"'):''}
        ${allowed('products')?button('Edit products', 'data-view="products"'):''}
        ${allowed('media')?button('Upload images', 'data-view="media"'):''}
        ${allowed('enquiries')?button('Review enquiries','data-view="enquiries"'):''}${allowed('publish')?button('Review publishing','data-view="publish"'):''}
      </div></section>
      <section class="panel"><h2>Website</h2><p><strong>vertexglobals.in</strong></p>
      <p>${escape(stats.public ? 'Public release mode' : 'Private review · noindex')} · ${stats.activeRelease ? 'Published version available' : 'Original website build'}</p>
      <a href="/" target="_blank" rel="noopener noreferrer">Open public website</a></section>`;
  }

  function pages() {
    if (!pageFields.length) return head('Pages & content', 'Page editing requires the updated backend.');
    const groups = [...new Set(pageFields.map(field => field.group))];
    const fields = pageFields.filter(field => field.group === pageGroup);
    return head('Pages & content', 'Edit the allowed public text fields. Save a draft, then publish to update the website.',
      button('Reload draft', 'data-reload') + '<button type="submit" form="page-form" class="primary">Save page draft</button>') +
      `<label>Page or section<select id="page-group">${groups.map(group => `<option value="${escape(group)}"${group === pageGroup ? ' selected' : ''}>${escape(group)}</option>`).join('')}</select></label>
      <div class="notice-box">Blank fields use the original website copy. Layout, links, contact routing, privacy terms and code are managed separately.</div>
      <form id="page-form" class="panel" method="post"><h2>${escape(pageGroup)}</h2>
      ${fields.map(field => {
        const value = content.pages[field.key] || '';
        const attrs = `name="${escape(field.key)}" maxlength="${escape(field.max)}" placeholder="${escape(field.default)}"`;
        return `<div class="page-field"><label>${escape(field.label)}${field.max > 160 ? `<textarea ${attrs} rows="3">${escape(value)}</textarea>` : `<input ${attrs} value="${escape(value)}">`}</label>
        <p class="muted">Original: ${escape(field.default)}</p></div>`;
      }).join('')}</form>`;
  }

  async function savePages(form) {
    const draft = structuredClone(content);
    draft.pages ??= {};
    for (const field of pageFields.filter(field => field.group === pageGroup)) {
      const value = form.elements.namedItem(field.key).value.trim();
      if (value) draft.pages[field.key] = value;
      else delete draft.pages[field.key];
    }
    content = (await api('/api/admin/content', { method: 'PUT', body: JSON.stringify(draft) })).content;
    setDirty(false);
    await render('pages');
    message('Page draft saved. The public website is unchanged.');
  }

  async function analytics() {
    const {enquiries: stats} = await api('/api/admin/overview');
    if (!stats) throw new Error('Owner access required.');
    const max = Math.max(stats.total, 1);
    const meter = (label, value) => `<div class="metric-row"><label>${escape(label)} <strong>${escape(value)}</strong><progress max="${escape(max)}" value="${escape(value)}">${escape(value)}</progress></label></div>`;
    return head('Enquiry analytics', 'Actual website submissions, not website visits or sales revenue.', button('Refresh','data-view="analytics"')) +
      `<div class="cards">${metric('All-time enquiries', stats.total)}${metric('Last 30 days',stats.last30Days)}${metric('Awaiting contact',stats.new)}</div>
      <section class="panel"><h2>Enquiry status breakdown</h2>${meter('New',stats.new)}${meter('Contacted',stats.contacted)}${meter('Closed',stats.closed)}
      <p class="muted">Phone, WhatsApp and direct email conversations are not automatically included.</p></section>`;
  }

  async function mediaLibrary() {
    const result = await api('/api/admin/media');
    const valid = result.media.filter(m => /^[a-f0-9-]{36}$/i.test(m.id));
    const size = valid.reduce((sum,m) => sum+(m.sizeBytes || 0),0);
    return head('Media library', 'Uploaded product photographs can be selected in the product editor.', button('Refresh','data-view="media"')) +
      `<section class="panel"><h2>Upload a photograph</h2><p class="muted">JPEG, PNG or WebP · maximum 5 MB · minimum 200 × 200 px. Stored images are converted to WebP.</p>
      <label>Choose image<input id="image-file" type="file" accept="image/jpeg,image/png,image/webp"></label>${button('Upload image','id="library-upload" class="primary"')}</section>
      <section class="panel"><h2>Uploaded images (${escape(valid.length)})</h2>
      <p class="muted">${escape((size/1048576).toFixed(2))} MB shown · limit 100 images / 25 MB</p>
      <div class="media-grid">${valid.map(m=>`<article class="media-card"><img src="/api/admin/media/${escape(m.id)}" alt="Uploaded product photograph" loading="lazy"><div><h3>${escape(m.id.slice(0,8))}</h3><p>${escape(m.sizeBytes === null ? 'Size unavailable' : Math.ceil(m.sizeBytes/1024)+' KB')} · ${escape(date(m.created))}</p></div></article>`).join('') || '<p>No uploaded images yet.</p>'}</div>
      <p class="muted">Deleting files is disabled because existing published releases may still reference them.</p></section>`;
  }

  async function team() {
    const data=await api('/api/admin/team');
    const rows=data.accounts.map(a=>`<tr><td>${escape(a.email)}${a.self?' (you)':''}</td><td>${escape(ROLE_LABELS[a.role]||a.role)}</td><td>${a.active?'Active':'Inactive'}</td><td>${a.role==='owner'?'Protected':button('Manage access',`data-team-member="${escape(a.id)}" data-role="${escape(a.role)}" data-active="${a.active}" data-email="${escape(a.email)}"`)+' '+button('Revoke sessions',`data-revoke-editor="${escape(a.id)}"`)}</td></tr>`).join('');
    const invites=(data.invites||[]).map(i=>`<tr><td>${escape(i.email)}</td><td>${escape(ROLE_LABELS[i.role])}</td><td>${escape(date(i.expires))}</td><td>${button('Cancel invitation',`data-cancel-invite="${escape(i.id)}"`)}</td></tr>`).join('');
    return head('Team & access','Invite employees and manage permissions.',button('Refresh','data-view="team"'))+
      `<section class="panel"><h2>Invite a member</h2><p class="muted">Create a private, single-use invitation. Share the link securely with the intended employee. It expires in 24 hours; creating a new link for the same email revokes the previous one.</p>
      <form id="team-invite"><div class="grid"><label>Email<input name="email" type="email" maxlength="150" required></label><label>Role<select name="role">${roleOptions('editor')}</select></label><label>Fresh owner authenticator code<input name="code" required inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6"></label></div><button class="primary" type="submit">Create invitation</button></form>
      <div id="team-invite-result" hidden><p>Copy the private invitation link now. It is not stored in readable form.</p><label>Invitation link<input id="team-link" readonly></label><button type="button" id="copy-team-link">Copy link</button></div></section>
      <section class="panel"><h2>Employees</h2>${table(['Account','Role','Status','Action'],rows||emptyRow(4,'No accounts.'))}<div id="team-editor" hidden></div></section>
      <section class="panel"><h2>Pending invitations</h2>${table(['Email','Role','Expires','Action'],invites||emptyRow(4,'No pending invitations.'))}<div id="team-cancel" hidden></div></section>`;
  }

  async function customers() {
    const data=await api('/api/admin/customers');
    const rows=data.customers.map(c=>`<tr><td>${escape(c.name)}<br>${escape(c.email)}</td><td>${escape(c.company)}<br>${escape(c.country)}</td><td>${c.enquiries}</td><td>${c.active?'Active':'Suspended'}</td><td>${button(c.active?'Suspend':'Reactivate',`data-customer-access="${escape(c.id)}" data-active="${c.active?'false':'true'}"`)}</td></tr>`).join('');
    return head('Customer accounts','Review registered buyers and manage access.',button('Refresh','data-view="customers"'))+`<section class="panel">${table(['Customer','Company','Enquiries','Status','Action'],rows||emptyRow(5,'No registered customers.'))}${data.hasMore?'<p>Showing first 100 accounts.</p>':''}</section>`;
  }

  async function integrations() {
    const data = await api('/api/admin/integrations');
    const n = data.email.notifications;
    return head('Integrations', 'Configuration indicators, not provider uptime or delivery guarantees.', button('Refresh','data-view="integrations"')) +
      `<div class="cards">${metric('Database', data.database.remote ? 'Remote' : 'Local', data.database.engine)}${metric('Email provider',data.email.configured ? 'Configured' : 'Not configured')}${metric('Website',data.website.public ? 'Public' : 'Private review')}${metric('Google sign-in',data.google?.configured?'Configured':'Not configured')}</div>
      <section class="panel"><h2>Email notifications</h2><div class="cards">${metric('Queued',n.pending)}${metric('Accepted',n.accepted)}${metric('Needs review',n.review)}</div>
      <p class="muted">Acceptance means the email service received the request, not that it reached an inbox.</p></section>
      <section class="panel"><h2>External services</h2><ul class="settings-list"><li>Database administration and recovery: Supabase console</li><li>Hosting, environment configuration and logs: Render console</li><li>Email credentials: email provider and hosting settings</li><li>Indexing: Google Search Console and Bing Webmaster Tools</li></ul>
      <p>Credentials cannot be revealed or changed here.</p></section>`;
  }

  async function backups() {
    const data = await api('/api/admin/integrations');
    const last = data.backup.lastCreatedAt;
    return head('Backups', 'Create an encrypted export and store it securely outside the hosting environment.', button('Refresh','data-view="backups"')) +
      `<div class="cards">${metric('Last export',last ? date(last) : 'Not recorded')}${metric('Storage',data.database.remote ? 'Remote database' : 'Local database')}</div>
      <section class="panel"><h2>Encrypted backup</h2><p>Download and verify the file. The backup timestamp does not prove it was downloaded or stored off-server.</p>
      ${button('Create encrypted backup','id="backup" class="primary"')}
      <p class="muted">Restore, encryption-key management and scheduled backups remain operator tasks.</p></section>`;
  }

  function products() {
    const p = content.products.find(p => p.id === productId);
    if (!p) return head('Products & media', 'No editable categories are available.');
    return head('Products & media', 'Edit a category, save the draft, then publish separately.',
      button('Reload draft', 'data-reload') + '<button type="submit" form="product-form" class="primary">Save draft</button>') +
      `<label>Category<select id="product-select">${content.products.map(p =>
        `<option value="${escape(p.id)}"${p.id === productId ? ' selected' : ''}>${escape(categories[p.id] || p.id)}</option>`).join('')}</select></label>
      <div class="product-layout"><form id="product-form" class="panel" method="post">
        <h2>Category content</h2>
        ${field('items', 'Products — one per line (maximum 20)', p.items.join('\n'), 2200, true, 2)}
        ${field('headline', 'Headline', p.headline, 160, false, 5)}
        ${field('short', 'Catalogue summary', p.short, 220, true, 10)}
        ${field('description', 'Product description', p.description, 500, true, 30)}
        ${field('packing', 'Packaging guidance', p.packing, 1000, true, 10)}
        ${field('alt', 'Image description (alt text)', p.alt, 220, false, 5)}
        <label>Category image<select name="image">
          <option value="/assets/${escape(p.id)}.webp"${p.image === '/assets/' + p.id + '.webp' ? ' selected' : ''}>Original category image</option>
          ${media.map(path => `<option value="${escape(path)}"${p.image === path ? ' selected' : ''}>Uploaded · ${escape(path.split('/').at(-1).slice(0, 8))}</option>`).join('')}
        </select></label>
        <h2>Specifications</h2>${pairs('specs', p.specs)}
        <h2>Buyer questions</h2>${pairs('faq', p.faq)}
      </form><aside class="panel preview">
        <p class="eyebrow">Draft preview</p>
        <img id="preview-image" src="${escape(imagePreview(p.image, p.id))}" alt="${escape(p.alt)}">
        <h2 id="preview-headline">${escape(p.headline)}</h2><p id="preview-summary">${escape(p.short)}</p>
        <hr><h2>Upload photograph</h2><p class="muted">JPEG, PNG or WebP · maximum 5 MB · minimum 200 × 200 px.</p>
        <label>Choose image<input id="image-file" type="file" accept="image/jpeg,image/png,image/webp"></label>
        ${button('Upload image', 'id="upload-image"')}
        <p class="muted">Upload, save the draft, then publish to make the selected image public.</p>
      </aside></div>`;
  }

  function refreshPreview() {
    const form = $('#product-form');
    if (!form) return;
    $('#preview-headline').textContent = form.elements.headline.value;
    $('#preview-summary').textContent = form.elements.short.value;
    const img = $('#preview-image');
    const src = imagePreview(form.elements.image.value, productId);
    if (img.getAttribute('src') !== src) img.setAttribute('src', src);
    img.alt = form.elements.alt.value;
  }

  async function saveProduct(form) {
    const draft = structuredClone(content);
    const item = draft.products.find(p => p.id === productId);
    item.items = form.elements.items.value.split(/\r?\n/).map(v => v.trim()).filter(Boolean);
    if (!item.items.length || item.items.length > 20 || item.items.some(v => v.length < 2 || v.length > 100)) {
      throw new Error('Enter 1–20 product names, each 2–100 characters long.');
    }
    if (new Set(item.items.map(v => v.toLowerCase())).size !== item.items.length) throw new Error('Remove duplicate product names.');
    for (const key of ['headline', 'short', 'description', 'packing', 'alt', 'image']) item[key] = form.elements[key].value;
    for (const key of ['specs', 'faq']) {
      item[key] = [...form.querySelectorAll(`[data-pairs="${key}"] .pair`)]
        .map(row => [row.querySelector('[name="pair-label"]').value, row.querySelector('[name="pair-value"]').value]);
    }
    content = (await api('/api/admin/content', { method: 'PUT', body: JSON.stringify(draft) })).content;
    setDirty(false);
    await render('products');
    message('Draft saved. The public website is unchanged.');
  }

  async function uploadImage(libraryOnly = false) {
    const file = $('#image-file').files[0];
    if (!file) throw new Error('Choose a photograph first.');
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('Choose a JPEG, PNG or WebP photograph.');
    if (file.size > 5 * 1024 * 1024) throw new Error('Choose an image no larger than 5 MB.');
    const result = await api('/api/admin/media', { method: 'POST', headers: { 'Content-Type': file.type }, body: file });
    if (!media.includes(result.path)) media.push(result.path);
    if (libraryOnly) { await render('media'); message('Image uploaded. Select it in the product editor.'); return; }
    const select = $('#product-form').elements.image;
    const option = document.createElement('option');
    option.value = result.path;
    option.textContent = 'New uploaded image';
    select.append(option);
    select.value = result.path;
    setDirty(true);
    refreshPreview();
    message('Image uploaded. Save the draft to keep this selection.');
  }

  function seo() {
    return head('Search visibility', 'Edit page titles and search descriptions. Blank fields use default metadata.',
      button('Reload draft', 'data-reload') + '<button type="submit" form="seo-form" class="primary">Save SEO draft</button>') +
      `<form id="seo-form" method="post">${Object.entries(content.seo).map(([route, p]) =>
        `<section class="panel" data-route="${escape(route)}"><h2>${route === '/' ? 'Homepage' : escape(route)}</h2>
        <div class="grid">${field('title', 'Page title (12–70 characters, or blank)', p.title, 70)}
        ${field('description', 'Description (30–180 characters, or blank)', p.description, 180, true)}</div></section>`).join('')}</form>
      <div class="notice-box">Publishing regenerates the public metadata, sitemap and related search files. Domain verification and indexing are managed outside this portal.</div>`;
  }

  async function saveSeo(form) {
    const draft = structuredClone(content);
    const titles = new Set();
    for (const panel of form.querySelectorAll('[data-route]')) {
      const title = $('[name="title"]', panel).value.trim();
      const description = $('[name="description"]', panel).value.trim();
      if (title && title.length < 12) throw new Error('SEO title is too short: ' + panel.dataset.route);
      if (description && description.length < 30) throw new Error('SEO description is too short: ' + panel.dataset.route);
      if (title && titles.has(title)) throw new Error('Each custom SEO title must be unique.');
      if (title) titles.add(title);
      draft.seo[panel.dataset.route] = { title, description };
    }
    content = (await api('/api/admin/content', { method: 'PUT', body: JSON.stringify(draft) })).content;
    setDirty(false);
    await render('seo');
    message('SEO draft saved. Publish when ready.');
  }

  function enquiryRows() {
    const status = $('#enquiry-filter')?.value || 'all';
    const query = ($('#enquiry-search')?.value || '').trim().toLowerCase();
    const rows = enquiries.filter(e => (status === 'all' || e.status === status) && String(e.id).toLowerCase().includes(query));
    $('#enquiry-count').textContent = rows.length + ' of ' + enquiries.length + ' recent enquiries';
    $('#enquiry-rows').innerHTML = rows.map(e =>
      `<tr><td>${escape(e.id)}</td><td>${escape(date(e.created))}</td><td>${statusBadge(e.status)}</td>
      <td>${escape(EMAIL_LABELS[e.email_status] || 'No email record')}</td>
      <td>${button('Open enquiry', `data-enquiry="${escape(e.id)}"`)}</td></tr>`).join('') || emptyRow(5, 'No matching enquiries.');
  }

  async function inbox() {
    enquiries = (await api('/api/admin/enquiries')).enquiries;
    return head('Enquiries', 'Website enquiries only. Showing up to the latest 100 submissions.', button('Refresh', 'data-view="enquiries"')) +
      `<section class="panel"><div class="grid">
      <label>Search reference<input id="enquiry-search" type="search" placeholder="VG-…" maxlength="25"></label>
      <label>Status<select id="enquiry-filter"><option value="all">All statuses</option>
      ${Object.entries(STATUS_LABELS).map(([key, label]) => `<option value="${key}">${label}</option>`).join('')}</select></label>
      </div><p id="enquiry-count" class="muted" role="status"></p>
      <div class="table-wrap"><table><thead><tr><th scope="col">Reference</th><th scope="col">Received</th><th scope="col">Status</th><th scope="col">Email notification</th><th scope="col">Action</th></tr></thead><tbody id="enquiry-rows"></tbody></table></div></section>
      <section id="enquiry-detail" aria-label="Enquiry details" hidden></section>`;
  }

  async function openEnquiry(id) {
    const data = await api('/api/admin/enquiries/' + encodeURIComponent(id));
    const detail = $('#enquiry-detail');
    const d = data.details;
    // Only business fields needed to respond to a buyer; no internal identifiers or tokens.
    const facts = [['Name', d.name], ['Company', d.company], ['Email', d.email], ['Country', d.country], ['Destination', d.destination], ['Timeline', d.timeline]];
    const itemRows = (d.items || []).map(p => `<tr><td>${escape(categories[p.id] || p.id)}</td><td>${escape(p.quantity)} ${escape(p.unit)}</td><td>${escape(p.specification || '—')}</td><td>${escape(p.packaging || '—')}</td></tr>`).join('');
    detail.className = 'panel';
    detail.innerHTML = `<div class="page-head"><div><h2>${escape(data.id)}</h2><p>Received ${escape(date(data.created))}</p></div>${button('Close details', 'data-close-enquiry')}</div>
      <div class="grid">${facts.map(([name, value]) => `<div><h3>${name}</h3><p>${escape(value || '—')}</p></div>`).join('')}</div>
      <h3>Requested products</h3>${table(['Category', 'Quantity', 'Specification', 'Packaging'], itemRows || emptyRow(4, 'No products recorded.'))}
      <h3>Buyer message</h3><p>${escape(d.message || 'No additional message.')}</p>
      <label>Status<select id="enquiry-status">${Object.entries(STATUS_LABELS).map(([key, label]) =>
        `<option value="${key}"${key === data.status ? ' selected' : ''}>${label}</option>`).join('')}</select></label>
      ${button('Save status', `class="primary" data-save-status="${escape(data.id)}"`)}`;
    detail.hidden = false;
    detail.scrollIntoView({ block: 'start', behavior: 'auto' });
  }

  async function publishing() {
    const data = await api('/api/admin/releases');
    const rows = data.releases.map(r => `<tr><td>${escape(r.id.slice(0, 8))}</td><td>${escape(date(r.created))}</td>
      <td>${r.id === data.active ? '<span class="badge status-new">Current</span>' : 'Previous'}</td>
      <td>${r.id === data.active ? '—' : button('Restore version', `data-rollback="${escape(r.id)}"`)}</td></tr>`).join('');
    return head('Publishing', 'Saved drafts are separate from the version visitors see.', button('Reload draft', 'data-reload')) +
      `<section class="panel"><h2>Saved revision ${escape(content.revision)}</h2><p>Review the saved content and images before publishing. The server controls public or private release mode.</p>
      ${button('Publish saved draft', 'id="publish" class="primary"')}</section>
      <section class="panel"><h2>Version history</h2>${table(['Version', 'Published', 'State', 'Action'], rows || emptyRow(4, 'No admin publications yet.'))}</section>`;
  }

  async function audit() {
    const data = await api('/api/admin/audit');
    return head('Activity log', 'Recent account, content and publication events.', button('Refresh', 'data-view="audit"')) +
      `<section class="panel">${table(['Time', 'Actor ID', 'Event', 'Reference'],
        data.events.map(e => `<tr><td>${escape(date(e.at))}</td><td>${escape(e.actor ?? 'System / public')}</td><td>${escape(e.event)}</td><td>${escape(e.entity)}</td></tr>`).join('') || emptyRow(4, 'No recent events.'))}</section>`;
  }

  function settings() {
    return head('Settings', 'Your account and access information.') +
      `<section class="panel"><h2>Your account</h2><p>${escape(user.email)} · ${escape(user.role)}</p>
      <p>Password and authenticator recovery are managed by the trusted operator through the setup process.</p>
      <p>Sign out from the sidebar when using a shared computer.</p></section>
      ${user.role === 'owner' ? `<section class="panel"><h2>Administration</h2><div class="actions">${button('Team & access','data-view="team"')}${button('Security & audit','data-view="audit"')}${button('Backups','data-view="backups"')}</div></section>` : ''}`;
  }

  async function render(next) {
    if (!user || !VIEWS.has(next)) return;
    if (!allowed(next)) throw new Error('Permission required.');
    if (!content && allowed('pages')) await loadContent();
    const renderer = { overview, pages, products, media: mediaLibrary, seo, enquiries: inbox, analytics, publish: publishing, team, integrations, audit, backups, settings, customers }[next];
    const html = await renderer();
    if (!user) return;
    workspace.innerHTML = html;
    workspaceFocusPending = true;
    view = next;
    setDirty(false);
    document.querySelectorAll('.sidebar [data-view]').forEach(el => {
      if (el.dataset.view === view) el.setAttribute('aria-current', 'page');
      else el.removeAttribute('aria-current');
    });
    if (view === 'enquiries') enquiryRows();
  }

  function mayDiscard() {
    return !dirty || confirm('Discard unsaved changes?');
  }

  document.addEventListener('input', event => {
    if (event.target.closest('#product-form, #seo-form, #page-form')) {
      setDirty(true);
      if (view === 'products') refreshPreview();
    }
    if (event.target.id === 'enquiry-search') enquiryRows();
    if (event.target.id === 'enquiry-status') setDirty(true);
  });

  document.addEventListener('change', event => {
    if (event.target.id === 'enquiry-filter') enquiryRows();
    if (event.target.id === 'enquiry-status') setDirty(true);
    if (event.target.closest('#product-form')) { setDirty(true); refreshPreview(); }
    if (event.target.id === 'page-group') {
      const select = event.target;
      if (locked || !mayDiscard()) { select.value = pageGroup; return; }
      const previous = pageGroup;
      pageGroup = select.value;
      run(async () => {
        try { await render('pages'); } catch (err) { pageGroup = previous; select.value = previous; throw err; }
      });
    }
    if (event.target.id === 'product-select') {
      const select = event.target;
      if (locked || !mayDiscard()) { select.value = productId; return; }
      const prev = productId;
      productId = select.value;
      run(async () => {
        try { await render('products'); } catch (err) { productId = prev; select.value = prev; throw err; }
      });
    }
  });

  document.addEventListener('submit', event => {
    const form = event.target;
    if (!['login-form', 'product-form', 'seo-form', 'page-form', 'team-invite', 'team-edit', 'team-cancel-form'].includes(form.id)) return;
    event.preventDefault();
    if (locked || !form.reportValidity()) return;
    const trigger = event.submitter;
    if (form === loginForm) {
      run(async () => {
        const data = await api('/api/login', { method: 'POST', body: JSON.stringify({
          email: form.elements.email.value, password: form.elements.password.value, code: form.elements.code.value
        }) });
        await signedIn(data);
      }, trigger);
    } else if(form.id==='team-invite'){
      run(async()=>{const data=await api('/api/admin/team/invite',{method:'POST',body:JSON.stringify({email:form.elements.email.value,role:form.elements.role.value,code:form.elements.code.value})});await render('team');$('#team-link').value=data.url;$('#team-invite-result').hidden=false;message('Invitation created. Share the link privately.');},trigger);
    } else if(form.id==='team-edit'){
      run(async()=>{await api('/api/admin/team/'+form.dataset.id,{method:'PUT',body:JSON.stringify({role:form.elements.role.value,active:form.elements.active.checked,code:form.elements.code.value})});await render('team');message('Employee access updated; old sessions revoked.');},trigger);
    } else if(form.id==='team-cancel-form'){
      run(async()=>{await api('/api/admin/team/invites/'+form.dataset.id+'/cancel',{method:'POST',body:JSON.stringify({code:form.elements.code.value})});await render('team');message('Invitation cancelled.');},trigger);
    } else if (form.id === 'product-form') run(() => saveProduct(form), trigger);
    else if (form.id === 'page-form') run(() => savePages(form), trigger);
    else run(() => saveSeo(form), trigger);
  });

  document.addEventListener('click', event => {
    const target = event.target.closest('button');
    if (!target || target.type === 'submit') return;
    if (locked) { event.preventDefault(); return; }
    if (target.dataset.view) {
      if (!mayDiscard()) return;
      run(() => render(target.dataset.view), target);
    } else if (target.hasAttribute('data-reload')) {
      if (!mayDiscard()) return;
      run(async () => { await loadContent(); await render(view); message('Latest draft loaded.'); }, target);
    } else if (target.id === 'logout') {
      if (!mayDiscard()) return;
      run(async () => { await api('/api/logout', { method: 'POST', body: '{}' }); signedOut(); message('Signed out.'); }, target);
    } else if (target.hasAttribute('data-remove-pair')) {
      const group = target.closest('[data-pairs]');
      if (group.children.length <= 2) { message('Keep at least two entries.', true); return; }
      const pair = target.closest('.pair');
      const adjacent = pair.previousElementSibling || pair.nextElementSibling;
      pair.remove();
      adjacent?.querySelector('input')?.focus();
      setDirty(true);
    } else if (target.hasAttribute('data-add-pair')) {
      const group = $('[data-pairs="' + target.dataset.addPair + '"]');
      if (group.children.length >= 8) { message('Maximum eight entries.', true); return; }
      const clone = group.firstElementChild.cloneNode(true);
      clone.querySelectorAll('input, textarea').forEach(el => { el.value = ''; });
      group.append(clone);
      clone.querySelector('input').focus();
      setDirty(true);
    } else if (target.id === 'upload-image') run(() => uploadImage(false), target);
    else if (target.id === 'library-upload') run(() => uploadImage(true), target);
    else if(target.id==='copy-team-link'){navigator.clipboard.writeText($('#team-link').value).then(()=>message('Private link copied.')).catch(()=>{$('#team-link').select();message('Select and copy the link manually.');});}
    else if(target.dataset.teamMember){
      const panel=$('#team-editor');panel.hidden=false;panel.innerHTML=`<h3>Manage ${escape(target.dataset.email)}</h3><form id="team-edit" data-id="${escape(target.dataset.teamMember)}"><label>Role<select name="role">${roleOptions(target.dataset.role)}</select></label><label><input type="checkbox" name="active" ${target.dataset.active==='true'?'checked':''}> Active account</label><label>Fresh owner authenticator code<input name="code" required inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6"></label><button type="submit" class="primary">Save access</button></form>`;panel.scrollIntoView({block:'nearest'});
    }
    else if(target.dataset.cancelInvite){
      const panel=$('#team-cancel');panel.hidden=false;panel.innerHTML=`<form id="team-cancel-form" data-id="${escape(target.dataset.cancelInvite)}"><label>Fresh owner authenticator code<input name="code" required inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6"></label><button type="submit">Confirm cancellation</button></form>`;panel.scrollIntoView({block:'nearest'});
    }
    else if(target.dataset.customerAccess){
      const active=target.dataset.active==='true';
      if(!confirm(active?'Reactivate this customer?':'Suspend this customer and revoke their sessions?'))return;
      run(async()=>{await api('/api/admin/customers/'+encodeURIComponent(target.dataset.customerAccess),{method:'PUT',body:JSON.stringify({active})});await render('customers');message('Customer access updated.');},target);
    }
    else if (target.dataset.revokeEditor) {
      if (!confirm('Sign this editor out of all existing sessions? They can sign in again.')) return;
      run(async () => {
        await api('/api/admin/team/' + encodeURIComponent(target.dataset.revokeEditor) + '/revoke-sessions', {method:'POST',body:'{}'});
        await render('team');
        message('Editor sessions revoked.');
      }, target);
    }
    else if (target.dataset.enquiry) {
      if (!mayDiscard()) return;
      run(async () => { await openEnquiry(target.dataset.enquiry); setDirty(false); }, target);
    } else if (target.hasAttribute('data-close-enquiry')) {
      if (!mayDiscard()) return;
      const detail = $('#enquiry-detail'); detail.hidden = true; detail.replaceChildren(); setDirty(false);
      $('#enquiry-search').focus();
    } else if (target.dataset.saveStatus) {
      run(async () => {
        const id = target.dataset.saveStatus, status = $('#enquiry-status').value;
        await api('/api/admin/enquiries/' + encodeURIComponent(id), { method: 'PUT', body: JSON.stringify({ status }) });
        const row = enquiries.find(e => e.id === id); if (row) row.status = status;
        enquiryRows(); setDirty(false); message('Enquiry status updated.');
      }, target);
    } else if (target.id === 'publish') {
      if (!confirm('Publish the saved draft to the running website?')) return;
      run(async () => { await api('/api/admin/publish', { method: 'POST', body: JSON.stringify({ revision: content.revision }) }); message('Publication complete.'); await render('publish'); }, target);
    } else if (target.dataset.rollback) {
      if (!confirm('Restore this version? This replaces the current saved draft and public release.')) return;
      run(async () => { await api('/api/admin/rollback', { method: 'POST', body: JSON.stringify({ id: target.dataset.rollback }) }); await loadContent(); await render('publish'); message('Version restored.'); }, target);
    } else if (target.id === 'backup') {
      run(async () => {
        const result = await api('/api/admin/backup', { method: 'POST', body: '{}' });
        if (typeof result.download !== 'string' || !/^\/api\/admin\/backups\/vertex-[0-9TZ-]+(?:-[a-f0-9-]{36})?\.vgbackup$/.test(result.download)) throw new Error('The server did not provide a valid backup download.');
        const link = document.createElement('a');
        link.href = result.download; link.download = result.file || 'vertex.vgbackup';
        document.body.append(link); link.click(); link.remove();
        if (view === 'backups') await render('backups');
        message('Encrypted backup requested. Verify the download and store it securely.');
      }, target);
    }
  });

  addEventListener('beforeunload', event => {
    if (dirty || locked) { event.preventDefault(); event.returnValue = ''; }
  });
  run(async () => { await signedIn(await api('/api/session')); }, null, { quiet401: true });
})();
