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
  renderStates();
  $('recQ').value = st.recoveryQuestion;
  $('recA').value = '';
  $('removeRec').hidden = !st.recoveryQuestion;
}

function renderSites() {
  $('siteList').replaceChildren(...st.lockedSites.map((site) => {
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

const LOG_TEXT = { unlock: 'actUnlock', hello: 'actHello', recover: 'actRecover', lock: 'actLock', fail: 'actFail',
  reset: 'actReset', resetAsk: 'actResetAsk' };
const LOG_FILTER = { unlock: ['unlock', 'hello', 'recover'], fail: ['fail', 'reset', 'resetAsk'], lock: ['lock'] };
let logFilter = '';
const getLog = async () => (await send({ type: 'activity' })).log || [];
const logText = (e) => t(LOG_TEXT[e.type]) + (e.why ? ' · ' + t('why' + e.why[0].toUpperCase() + e.why.slice(1)) : '');
async function renderLog() {
  const all = await getLog();
  const log = logFilter ? all.filter((e) => LOG_FILTER[logFilter].includes(e.type)) : all;
  document.querySelectorAll('#logFilter button').forEach((b) => b.classList.toggle('active', b.dataset.f === logFilter));
  const fmt = new Intl.DateTimeFormat(LANG === 'bn' ? 'bn-BD' : 'en-US', { dateStyle: 'medium', timeStyle: 'short' });
  $('clearLog').hidden = $('saveLog').hidden = !all.length;
  $('log').replaceChildren(...(log.length ? log : [null]).map((e) => {
    const li = document.createElement('li');
    if (!e) { li.textContent = t('actEmpty'); return li; }
    const what = document.createElement('span'), when = document.createElement('time');
    what.textContent = logText(e);
    when.textContent = fmt.format(e.at);
    if (LOG_FILTER.fail.includes(e.type)) li.className = 'err';
    li.append(what, when);
    return li;
  }));
}

// The small On / Off words, and everything else whose text depends on the settings
function renderStates() {
  $('recState').textContent = t(st.recoveryQuestion ? 'on' : 'off');
  $('hintState').textContent = t(st.hint ? 'on' : 'off');
  $('resetState').textContent = t(st.resetDays ? 'd' + st.resetDays : 'off');
  document.querySelectorAll('#resetDays button').forEach((b) => b.classList.toggle('active', +b.dataset.days === st.resetDays));
  $('incogState').textContent = t(st.incognito ? 'on' : 'off');
  $('removeState').textContent = t(st.forced ? 'on' : 'off');
  $('removeState').className = 'state ' + (st.forced ? 'ok' : 'err');
  $('removeHint').textContent = t(st.forced ? 'removeOn' : 'removeOff');
  $('panicKey').textContent = st.panicKey || t('noShortcut');
  document.querySelectorAll('#decoyPresets button').forEach((b, i) =>
    b.classList.toggle('active', st.decoyText ? b.textContent === st.decoyText : i === 0));
}

// One section at a time, chosen by the address (#auto, #panic, …)
function showSection() {
  const id = document.querySelector(`#nav a[href="${location.hash}"]`) ? location.hash.slice(1) : 'screen';
  document.querySelectorAll('.s-main > .panel').forEach((p) => (p.hidden = p.id !== id));
  document.querySelectorAll('#nav a').forEach((a) => a.classList.toggle('active', a.hash === '#' + id));
}

function renderTexts() {
  renderTheme(st.theme);
  renderStates();
  if (!st.hello && !st.helloReady) $('helloHint').textContent = t('helloNone');
  renderSites();
  renderLog();
}

let st;
(async () => {
  st = await send({ type: 'status' });
  if (st.locked) return; // the background script sends this tab to the lock screen
  st.helloReady = await Hello.available();
  st.incognito = await chrome.extension.isAllowedIncognitoAccess();
  st.forced = (await chrome.management.getSelf()).installType === 'admin'; // installed by a Chrome policy: can't be removed
  st.panicKey = (await chrome.commands.getAll()).find((c) => c.name === 'quick-hide')?.shortcut;
  setLang(st.lang);
  $('name').value = st.profileName || '';
  photo = st.profilePhoto || '';
  $('otherExt').checked = st.blockOtherExt;
  $('minimize').checked = st.lockOnMinimize;
  $('leave').checked = st.lockOnLeave;
  $('full').checked = st.fullLock;
  $('playing').checked = st.stayWhilePlaying;
  $('relock').checked = st.relockSites;
  $('hint').value = st.hint;
  $('decoyText').value = st.decoyText;
  $('decoyMsg').value = st.decoyMsg;
  $('hello').checked = st.hello;
  $('hello').disabled = !st.hello && !st.helloReady;
  renderAvatar();
  renderRecovery();
  renderTexts();
  initAutoLock(st, toast);
})();

showSection();
addEventListener('hashchange', showSection);
initStrength();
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
$('leave').onchange = () => setPref('lockOnLeave', $('leave').checked);
$('full').onchange = () => setPref('fullLock', $('full').checked);
$('playing').onchange = () => setPref('stayWhilePlaying', $('playing').checked);
$('relock').onchange = () => setPref('relockSites', $('relock').checked);
$('decoyMsg').onchange = () => setPref('decoyMsg', $('decoyMsg').value);

async function saveDecoy(text) {
  if (!(await setPref('decoyText', text))) return;
  st.decoyText = $('decoyText').value = text.trim();
  renderStates();
}
$('decoyText').onchange = () => saveDecoy($('decoyText').value);
document.querySelectorAll('#decoyPresets button').forEach((b, i) => (b.onclick = () => saveDecoy(i ? b.textContent : '')));
$('hint').onchange = async () => {
  if (await setPref('hint', $('hint').value)) { st.hint = $('hint').value.trim(); renderStates(); }
};
document.querySelectorAll('#resetDays button').forEach((b) => (b.onclick = async () => {
  const days = +b.dataset.days;
  const password = days ? await askPassword() : '';
  if (days && !password) return;
  if (report(await send({ type: 'saveReset', days, password }))) { st.resetDays = days; renderStates(); }
}));
$('keys').onclick = () => chrome.tabs.create({ url: 'chrome://extensions/shortcuts' });
$('incogBtn').onclick = () => chrome.tabs.create({ url: 'chrome://extensions/?id=' + chrome.runtime.id });
document.querySelectorAll('#logFilter button').forEach((b) => (b.onclick = () => { logFilter = b.dataset.f; renderLog(); }));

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
  if (report(r, 'pwChanged')) {
    $('oldPw').value = $('newPw').value = '';
    $('newPw').dispatchEvent(new Event('input')); // empty the strength bar
  }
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
// A CSV file that opens in Excel (the first character tells it the text is UTF-8)
$('saveLog').onclick = async () => {
  const rows = (await getLog()).map((e) => `"${new Date(e.at).toLocaleString('sv-SE')}","${logText(e)}"`);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\ufeff' + rows.join('\r\n')], { type: 'text/csv' }));
  a.download = 'profile-lock-activity.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
$('clearLog').onclick = async () => { await send({ type: 'clearActivity' }); renderLog(); };
