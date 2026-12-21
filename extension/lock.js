const $ = (id) => document.getElementById(id);
const send = (m) => chrome.runtime.sendMessage(m);
let st = null;
let timer = null;
let lockoutUntil = 0;
let lastErr = '';

function renderClock() {
  const now = new Date();
  const loc = LANG === 'bn' ? 'bn-BD' : 'en-US';
  $('time').textContent = now.toLocaleTimeString(loc, { hour: 'numeric', minute: '2-digit' });
  $('date').textContent = now.toLocaleDateString(loc, { weekday: 'long', day: 'numeric', month: 'long' });
}

function renderAvatar() {
  const av = $('avatar');
  av.innerHTML = '';
  av.classList.remove('initials');
  if (st.profilePhoto) {
    const img = document.createElement('img');
    img.src = st.profilePhoto; img.alt = '';
    av.appendChild(img);
  } else if (st.profileName) {
    av.textContent = initials(st.profileName);
    av.classList.add('initials');
  } else {
    const img = document.createElement('img');
    img.src = 'icons/icon48.png'; img.alt = ''; img.className = 'fallback';
    av.appendChild(img);
  }
}

function render() {
  setLang(st.lang);
  document.title = '🔒 ' + (st.profileName || t('tabTitle'));
  renderAvatar();
  renderClock();
  if (!st.hasPassword) {
    $('title').textContent = t('setupTitle');
    $('sub').textContent = t('setupSub');
    $('pw2').hidden = false;
    $('btn').textContent = t('saveUnlock');
  } else {
    $('title').textContent = st.profileName || t('lockedTitle');
    $('sub').textContent = st.profileName ? t('lockedSubNamed') : t('lockedSub');
    $('btn').textContent = t('unlock');
  }
  $('msg').textContent = lastErr ? t(lastErr) : '';
  if (lockoutUntil > Date.now()) tickLockout();
}

function tickLockout() {
  const left = Math.ceil((lockoutUntil - Date.now()) / 1000);
  if (left <= 0) { clearInterval(timer); timer = null; $('msg').textContent = ''; $('btn').disabled = false; return; }
  $('btn').disabled = true;
  $('msg').textContent = t('errLockoutSec', { s: left });
}
function startLockout(until) {
  lockoutUntil = until; lastErr = '';
  clearInterval(timer); tickLockout(); timer = setInterval(tickLockout, 1000);
}

async function init() {
  st = await send({ type: 'status' });
  if (st.hasPassword && !st.locked) {
    const r = new URLSearchParams(location.search).get('r');
    location.replace(r || 'chrome://newtab/');
    return;
  }
  render();
  if (st.lockoutUntil > Date.now()) startLockout(st.lockoutUntil);
}

$('form').addEventListener('submit', async (e) => {
  e.preventDefault();
  lastErr = ''; $('msg').textContent = '';
  const pw = $('pw').value;
  if (!st.hasPassword) {
    if (pw !== $('pw2').value) { lastErr = 'errMismatch'; return render(); }
    const res = await send({ type: 'setup', password: pw });
    if (!res.ok) { lastErr = res.error; render(); }
    return;
  }
  $('btn').disabled = true;
  const res = await send({ type: 'unlock', password: pw });
  $('btn').disabled = false;
  if (!res.ok) {
    $('pw').value = ''; $('pw').focus();
    if (res.lockoutUntil > Date.now()) startLockout(res.lockoutUntil);
    else { lastErr = res.error; render(); }
  }
});

initLangSwitch(async () => { st.lang = LANG; render(); });
setInterval(renderClock, 10000);
chrome.storage.onChanged.addListener((c) => {
  if (c.locked && c.locked.newValue === false) return init();
  if (c.lang || c.profileName || c.profilePhoto) init();
});
init();
