const $ = (id) => document.getElementById(id);
const send = (m) => chrome.runtime.sendMessage(m);
const r = new URLSearchParams(location.search).get('r') || ''; // the page behind this lock screen (encoded)
let st = null;
let timer = null;
let lockoutUntil = 0;
let lastErr = '';
let recovering = false; // "Forgot password?" form is open
let lockedAt = 0;
let revealed = false;   // the neutral screen was dismissed in this tab

function renderClock() {
  const now = new Date();
  const loc = LANG === 'bn' ? 'bn-BD' : 'en-US';
  $('time').textContent = now.toLocaleTimeString(loc, { hour: 'numeric', minute: '2-digit', second: st && isDecoy() ? '2-digit' : undefined });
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
  if (recovering) return [t('recTitle'), st.recoveryQuestion || t('resetExplain', { d: st.resetDays }), t('recSubmit')];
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
  $('decoy').hidden = !decoy;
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
  $('form').hidden = recovering && !st.recoveryQuestion;
  $('strength').hidden = st.hasPassword && !recovering;
  $('pw').placeholder = t(recovering ? 'newPw' : 'password');
  $('pw2').hidden = st.hasPassword && !recovering;
  $('helloBtn').hidden = !st.hello || recovering;
  const canReset = st.locked && st.hasPassword && !!st.resetDays;
  $('forgot').hidden = !st.hasPassword || !(st.recoveryQuestion || canReset);
  $('resetBtn').hidden = !recovering || !canReset || !!st.resetAt;
  $('resetBtn').textContent = t('resetAsk', { d: st.resetDays });
  $('resetNote').hidden = !st.resetAt;
  $('resetNote').textContent = t('resetPending', { when: new Date(st.resetAt).toLocaleString(LANG === 'bn' ? 'bn-BD' : 'en-US', { dateStyle: 'medium', timeStyle: 'short' }) });
  $('hint').hidden = !st.hint || recovering;
  $('hint').textContent = t('hintIs', { h: st.hint });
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

// Open the Windows Hello / Touch ID prompt by itself when you come back to the lock screen.
// Not right after locking, and only once per lock, so it never gets in the way.
async function autoHello() {
  if (!st?.hello || !st.hasPassword || isDecoy() || recovering || !document.hasFocus()) return;
  if (st.locked && Date.now() - lockedAt < 3000) return;
  const { helloPrompted } = await chrome.storage.session.get('helloPrompted');
  if (helloPrompted) return;
  await chrome.storage.session.set({ helloPrompted: true });
  useHello(true);
}
const focusForm = () => $(recovering ? 'answer' : 'pw').focus();

async function init() {
  st = await send({ type: 'status', r });
  if (st.hasPassword && !st.locked && !st.siteLocked) {
    location.replace(st.backUrl || 'chrome://newtab/');
    return;
  }
  lockedAt = Date.now() - st.lockedFor;
  if (!st.hasPassword) recovering = false;
  render();
  if (st.lockoutUntil > Date.now()) startLockout(st.lockoutUntil);
  autoHello();
}

function handle(res, clear) {
  if (res.ok) return clearForm(); // the background script takes this tab back to its page
  if (clear) clear.value = '';
  if (res.hint) { st.hint = res.hint; render(); }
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

// quiet: opened by itself, so closing the prompt is not an error
async function useHello(quiet) {
  let signed;
  try { signed = await Hello.sign(); } catch (e) { return quiet ? focusForm() : handle({ error: 'errHello' }); }
  handle(await send({ type: 'helloUnlock', ...signed, r }));
}
$('helloBtn').onclick = () => useHello(false);
$('resetBtn').onclick = () => send({ type: 'requestReset' });
$('eye').onclick = () => { showPassword($('pw').type === 'password'); render(); $('pw').focus(); };
$('forgot').onclick = () => { recovering = !recovering; clearForm(); render(); focusForm(); };

// Neutral screen: a click or a normal key press brings up the password box
function reveal() {
  if (!st || !isDecoy()) return;
  revealed = true;
  render();
  focusForm();
  autoHello();
}
addEventListener('focus', autoHello);
addEventListener('pointerdown', (e) => { if (st && isDecoy()) { e.preventDefault(); reveal(); } });
addEventListener('keydown', (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey || ['Alt', 'Shift', 'Control', 'Meta'].includes(e.key)) return;
  reveal(); // the pressed key is typed into the password box
});

initLangSwitch(async () => { st.lang = LANG; render(); });
initStrength();
setInterval(() => {
  renderClock();
  if (st?.resetAt && Date.now() >= st.resetAt) { st.resetAt = 0; init(); }
}, 1000);
chrome.storage.onChanged.addListener((c) => {
  if (c.locked || c.decoy) { revealed = recovering = false; clearForm(); }
  if (c.locked || c.decoy || c.lang || c.profileName || c.profilePhoto || c.theme || c.decoyText || c.resetAt) init();
});
init();
