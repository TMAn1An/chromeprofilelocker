const $ = (id) => document.getElementById(id);
const send = (m) => chrome.runtime.sendMessage(m);
const r = new URLSearchParams(location.search).get('r') || ''; // the page behind this lock screen (encoded)
let st = null;
let timer = null;
let lockoutUntil = 0;
let lastErr = '';
let recovering = false; // "Forgot password?" form is open
let revealed = false;   // the neutral screen was dismissed in this tab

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

const isDecoy = () => st.decoy && !revealed;

// Which title / subtitle / button the card shows
function cardText() {
  if (!st.hasPassword) return [t('setupTitle'), t('setupSub'), t('saveUnlock')];
  if (recovering) return [t('recTitle'), st.recoveryQuestion, t('recSubmit')];
  if (st.siteLocked) return [st.siteLocked, t('siteLockedSub'), t('unlock')];
  if (st.profileName) return [st.profileName, t('lockedSubNamed'), t('unlock')];
  return [t('lockedTitle'), t('lockedSub'), t('unlock')];
}

function render() {
  setLang(st.lang);
  renderClock();
  document.body.dataset.theme = st.theme;

  const decoy = isDecoy();
  document.body.classList.toggle('decoy', decoy);
  $('decoyText').hidden = !decoy;
  $('card').hidden = decoy;
  if (decoy) {
    $('decoyText').textContent = document.title = st.decoyText || t('decoyDefault');
    return;
  }

  const [title, sub, button] = cardText();
  document.title = '🔒 ' + (st.siteLocked || st.profileName || t('tabTitle'));
  renderAvatar();
  $('title').textContent = title;
  $('sub').textContent = sub;
  $('btn').textContent = button;
  $('answer').hidden = !recovering;
  $('pw').placeholder = t(recovering ? 'newPw' : 'password');
  $('pw2').hidden = st.hasPassword && !recovering;
  $('helloBtn').hidden = !st.hello || recovering;
  $('forgot').hidden = !st.hasPassword || !st.recoveryQuestion;
  $('forgot').textContent = t(recovering ? 'back' : 'forgot');
  $('eye').ariaLabel = $('eye').title = t($('pw').type === 'password' ? 'showPw' : 'hidePw');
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

function showPassword(show) {
  $('pw').type = $('pw2').type = show ? 'text' : 'password';
  $('eye').classList.toggle('on', show);
}
function clearForm() {
  $('form').reset();
  showPassword(false);
  lastErr = '';
}
const focusForm = () => $(recovering ? 'answer' : 'pw').focus();

async function init() {
  st = await send({ type: 'status', r });
  if (st.hasPassword && !st.locked && !st.siteLocked) {
    location.replace(st.backUrl || 'chrome://newtab/');
    return;
  }
  render();
  if (st.lockoutUntil > Date.now()) startLockout(st.lockoutUntil);
}

function handle(res, clear) {
  if (res.ok) return clearForm(); // the background script takes this tab back to its page
  if (clear) clear.value = '';
  if (res.lockoutUntil > Date.now()) startLockout(res.lockoutUntil);
  else { lastErr = res.error; render(); }
  focusForm();
}

$('form').addEventListener('submit', async (e) => {
  e.preventDefault();
  lastErr = ''; $('msg').textContent = '';
  const password = $('pw').value;
  if ((!st.hasPassword || recovering) && password !== $('pw2').value) { lastErr = 'errMismatch'; return render(); }

  $('btn').disabled = true;
  const res = !st.hasPassword ? await send({ type: 'setup', password, r })
    : recovering ? await send({ type: 'recover', answer: $('answer').value, newPassword: password, r })
    : await send({ type: 'unlock', password, r });
  $('btn').disabled = false;
  handle(res, !st.hasPassword ? null : recovering ? $('answer') : $('pw'));
});

$('helloBtn').onclick = async () => {
  let signed;
  try { signed = await Hello.sign(); } catch (e) { return handle({ error: 'errHello' }); }
  handle(await send({ type: 'helloUnlock', ...signed, r }));
};
$('eye').onclick = () => { showPassword($('pw').type === 'password'); render(); $('pw').focus(); };
$('forgot').onclick = () => { recovering = !recovering; clearForm(); render(); focusForm(); };

// Neutral screen: a click or a normal key press brings up the password box
function reveal() {
  if (!st || !isDecoy()) return;
  revealed = true;
  render();
  focusForm();
}
addEventListener('pointerdown', (e) => { if (st && isDecoy()) { e.preventDefault(); reveal(); } });
addEventListener('keydown', (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey || ['Alt', 'Shift', 'Control', 'Meta'].includes(e.key)) return;
  reveal(); // the pressed key is typed into the password box
});

initLangSwitch(async () => { st.lang = LANG; render(); });
setInterval(renderClock, 10000);
chrome.storage.onChanged.addListener((c) => {
  if (c.locked || c.decoy) { revealed = recovering = false; clearForm(); }
  if (c.locked || c.decoy || c.lang || c.profileName || c.profilePhoto || c.theme || c.decoyText) init();
});
init();
