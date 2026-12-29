const $ = (id) => document.getElementById(id);
const send = (m) => chrome.runtime.sendMessage(m);
let msgTimer;
const say = (text, ok) => {
  $('msg').textContent = text; $('msg').className = 'small ' + (ok ? 'ok' : 'err');
  clearTimeout(msgTimer); msgTimer = setTimeout(() => ($('msg').textContent = ''), 2500);
};
let st;
let site = ''; // the current tab's site, if it isn't on the locked list yet
let tip = null;

async function findSite() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const url = tab?.url ? new URL(tab.url) : null;
  if (!url || !/^https?:$/.test(url.protocol)) return '';
  const host = url.hostname.replace(/^www\./, '');
  return st.lockedSites.some((d) => host === d || host.endsWith('.' + d)) ? '' : host;
}

// At most one tip at a time
async function findTip() {
  if (!st.noIncognitoTip && !(await chrome.extension.isAllowedIncognitoAccess()))
    return { text: 'tipIncognito', off: 'noIncognitoTip', url: 'chrome://extensions/?id=' + chrome.runtime.id };
  if (!st.noRecoveryTip && !st.recoveryQuestion && !st.resetDays)
    return { text: 'tipRecovery', off: 'noRecoveryTip', url: 'options.html#unlock' };
  return null;
}
function renderPause() {
  const on = st.pauseUntil > Date.now();
  const when = new Date(st.pauseUntil).toLocaleTimeString(LANG === 'bn' ? 'bn-BD' : 'en-US', { hour: 'numeric', minute: '2-digit' });
  $('pauseTitle').textContent = on ? t('pausedUntil', { when }) : t('pauseOpt');
  $('pauseBtns').hidden = on;
  $('pauseEnd').hidden = !on;
}
async function pause(minutes) {
  st.pauseUntil = (await send({ type: 'pause', minutes })).pauseUntil;
  renderPause();
}
const openTab = (url) => { chrome.tabs.create({ url }); window.close(); };

function renderHeader() {
  renderAvatarInto($('avatar'), st.profileName, st.profilePhoto);
  $('name').textContent = st.profileName || t('addName');
  $('name').classList.toggle('placeholder', !st.profileName);
  $('status').textContent = t(st.locked ? 'statusLocked' : 'statusUnlocked');
  $('status').className = 'pill ' + (st.locked ? 'red' : 'green');
  $('missed').hidden = !st.missed;
  $('missedText').textContent = t('missed', { n: st.missed });
  if (site) $('siteBtn').textContent = '+ ' + t('lockSite', { site });
  $('tip').hidden = !tip;
  renderPause();
  if (tip) { $('tipText').textContent = t(tip.text); $('tipClose').title = $('tipClose').ariaLabel = t('dismiss'); }
}

(async () => {
  st = await send({ type: 'status' });
  setLang(st.lang);
  renderHeader();
  if (st.locked) { $('lockedView').hidden = false; $('openSettings').hidden = true; return; }
  [site, tip] = await Promise.all([findSite(), findTip()]);
  $('siteBtn').hidden = !site;
  renderHeader();
  const keys = Object.fromEntries((await chrome.commands.getAll()).map((c) => [c.name, c.shortcut]));
  $('lockKey').textContent = keys['lock-now']; $('lockKey').hidden = !keys['lock-now'];
  $('panicBtn').title = keys['quick-hide'] || '';
  $('unlockedView').hidden = false;
  initAutoLock(st, say);
  if (st.missed) send({ type: 'seenMissed' });
})();

initLangSwitch(() => renderHeader());
$('lockBtn').onclick = async () => { await send({ type: 'lock' }); window.close(); };
document.querySelectorAll('#pauseBtns button').forEach((b) => (b.onclick = () => pause(+b.dataset.p)));
$('pauseEnd').onclick = () => pause(0);
$('panicBtn').onclick = async () => { await send({ type: 'panic' }); window.close(); };
$('siteBtn').onclick = async () => {
  const r = await send({ type: 'addSite', site });
  if (r.ok) $('siteBtn').hidden = true;
  say(r.ok ? t('siteAdded', { site }) : t(r.error), r.ok);
};
$('tipText').onclick = () => openTab(tip.url);
$('tipClose').onclick = () => { send({ type: 'setPref', key: tip.off, value: true }); $('tip').hidden = true; };
$('missed').onclick = () => openTab('options.html#activity');
$('openSettings').onclick = () => { chrome.runtime.openOptionsPage(); window.close(); };
$('name').onclick = () => { if (!st.locked && !st.profileName) { chrome.runtime.openOptionsPage(); window.close(); } };
