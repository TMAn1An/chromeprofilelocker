const $ = (id) => document.getElementById(id);
const send = (m) => chrome.runtime.sendMessage(m);
let photo = '';
let toastTimer;

function toast(text, ok) {
  if (!text) return;
  const el = $('toast');
  el.textContent = text; el.className = 'toast show ' + (ok ? 'ok' : 'err');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => (el.className = 'toast'), 2600);
}

function renderAvatar() {
  renderAvatarInto($('avatar'), $('name').value, photo);
  $('removePhoto').hidden = !photo;
}

// Crop to a square and shrink to 256×256 so it stays small
function loadPhoto(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const size = 256, side = Math.min(img.width, img.height);
      const c = document.createElement('canvas'); c.width = c.height = size;
      c.getContext('2d').drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
      URL.revokeObjectURL(img.src);
      resolve(c.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}

// Shows the result of a request as a toast; returns whether it worked
function report(r, okText = 'savedShort') {
  toast(t(r.ok ? okText : r.error || 'errSave'), r.ok);
  return r.ok;
}
const setPref = async (key, value) => report(await send({ type: 'setPref', key, value }));

// Resolves with the password once it is correct, or null if cancelled
function askPassword() {
  const dlg = $('confirm');
  $('confirmPw').value = ''; $('confirmErr').textContent = '';
  dlg.showModal();
  $('confirmPw').focus();
  return new Promise((resolve) => {
    let result = null;
    $('confirmNo').onclick = () => dlg.close();
    dlg.onclose = () => { $('confirmPw').value = ''; resolve(result); };
    $('confirmForm').onsubmit = async (e) => {
      e.preventDefault();
      const password = $('confirmPw').value;
      $('confirmYes').disabled = true;
      const r = await send({ type: 'checkPassword', password });
      $('confirmYes').disabled = false;
      if (r.ok) { result = password; return dlg.close(); }
      $('confirmErr').textContent = t(r.error);
      $('confirmPw').select();
    };
  });
}

function renderTheme(theme) {
  document.querySelectorAll('#themes button').forEach((b) => {
    b.classList.toggle('active', b.dataset.theme === theme);
    b.title = b.ariaLabel = t(b.dataset.name);
  });
}

function renderRecovery() {
  $('recState').textContent = t(st.recoveryQuestion ? 'on' : 'off');
  $('recQ').value = st.recoveryQuestion;
  $('recA').value = '';
  $('removeRec').hidden = !st.recoveryQuestion;
}

function renderSites() {
  $('sites').replaceChildren(...st.lockedSites.map((site) => {
    const tag = document.createElement('span');
    const x = document.createElement('button');
    x.className = 'link danger'; x.textContent = '×'; x.title = x.ariaLabel = t('remove') + ' ' + site;
    x.onclick = async () => {
      const password = await askPassword();
      if (!password) return;
      const r = await send({ type: 'removeSite', site, password });
      if (report(r)) { st.lockedSites = r.lockedSites; renderSites(); }
    };
    tag.append(site, x);
    return tag;
  }));
}

const LOG_TEXT = { unlock: 'actUnlock', hello: 'actHello', recover: 'actRecover', lock: 'actLock', fail: 'actFail' };
async function renderLog() {
  const { log = [] } = await send({ type: 'activity' });
  const fmt = new Intl.DateTimeFormat(LANG === 'bn' ? 'bn-BD' : 'en-US', { dateStyle: 'medium', timeStyle: 'short' });
  $('clearLog').hidden = !log.length;
  $('log').replaceChildren(...(log.length ? log : [null]).map((e) => {
    const li = document.createElement('li');
    if (!e) { li.textContent = t('actEmpty'); return li; }
    const what = document.createElement('span'), when = document.createElement('time');
    what.textContent = t(LOG_TEXT[e.type]);
    when.textContent = fmt.format(e.at);
    if (e.type === 'fail') li.className = 'err';
    li.append(what, when);
    return li;
  }));
}

function renderTexts() {
  renderTheme(st.theme);
  $('recState').textContent = t(st.recoveryQuestion ? 'on' : 'off');
  if (!st.hello && !st.helloReady) $('helloHint').textContent = t('helloNone');
  renderSites();
  renderLog();
}

let st;
(async () => {
  st = await send({ type: 'status' });
  if (st.locked) return; // the background script sends this tab to the lock screen
  st.helloReady = await Hello.available();
  setLang(st.lang);
  $('name').value = st.profileName || '';
  photo = st.profilePhoto || '';
  $('otherExt').checked = st.blockOtherExt;
  $('minimize').checked = st.lockOnMinimize;
  $('decoyText').value = st.decoyText;
  $('hello').checked = st.hello;
  $('hello').disabled = !st.hello && !st.helloReady;
  renderAvatar();
  renderRecovery();
  renderTexts();
  initAutoLock(st, toast);
  if (location.hash) document.querySelector(location.hash)?.scrollIntoView();
})();

initLangSwitch(renderTexts);
chrome.storage.onChanged.addListener((c) => { if (c.log && st && !st.locked) renderLog(); });
$('name').oninput = renderAvatar;
$('file').onchange = async () => {
  const f = $('file').files[0];
  if (!f) return;
  try { photo = await loadPhoto(f); renderAvatar(); }
  catch { toast(t('errPhoto'), false); }
  $('file').value = '';
};
$('removePhoto').onclick = () => { photo = ''; renderAvatar(); };
$('saveProfile').onclick = async () => {
  const r = await send({ type: 'saveProfile', name: $('name').value, photo: photo || null });
  report(r, 'profileSaved');
};
document.querySelectorAll('#themes button').forEach((b) => (b.onclick = async () => {
  if (await setPref('theme', b.dataset.theme)) renderTheme(st.theme = b.dataset.theme);
}));
$('otherExt').onchange = () => setPref('blockOtherExt', $('otherExt').checked);
$('minimize').onchange = () => setPref('lockOnMinimize', $('minimize').checked);
$('decoyText').onchange = () => setPref('decoyText', $('decoyText').value);

$('hello').onchange = async () => {
  if (!$('hello').checked) { report(await send({ type: 'helloOff' })); return; }
  $('hello').checked = false; // stays off until everything below worked
  const password = await askPassword();
  if (!password) return;
  let device;
  try { device = await Hello.create(); } catch (e) { return toast(t('errHello'), false); }
  $('hello').checked = report(await send({ type: 'helloSave', password, ...device }));
};

$('changePw').onclick = async () => {
  const r = await send({ type: 'changePassword', oldPassword: $('oldPw').value, newPassword: $('newPw').value });
  if (report(r, 'pwChanged')) $('oldPw').value = $('newPw').value = '';
};

$('saveRec').onclick = async () => {
  const question = $('recQ').value.trim(), answer = $('recA').value;
  if (!question || answer.trim().length < 3) return toast(t('errRecovery'), false);
  const password = await askPassword();
  if (!password) return;
  if (report(await send({ type: 'saveRecovery', question, answer, password }), 'recSaved')) {
    st.recoveryQuestion = question; renderRecovery();
  }
};
$('removeRec').onclick = async () => {
  if (report(await send({ type: 'removeRecovery' }))) { st.recoveryQuestion = ''; renderRecovery(); }
};

$('siteForm').onsubmit = async (e) => {
  e.preventDefault();
  const r = await send({ type: 'addSite', site: $('site').value });
  if (report(r)) { st.lockedSites = r.lockedSites; $('site').value = ''; renderSites(); }
};
$('clearLog').onclick = async () => { await send({ type: 'clearActivity' }); renderLog(); };
