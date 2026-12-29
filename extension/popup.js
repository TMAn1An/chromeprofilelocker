const $ = (id) => document.getElementById(id);
const send = (m) => chrome.runtime.sendMessage(m);
let msgTimer;
const say = (text, ok) => {
  $('msg').textContent = text; $('msg').className = 'small ' + (ok ? 'ok' : 'err');
  clearTimeout(msgTimer); msgTimer = setTimeout(() => ($('msg').textContent = ''), 2500);
};
let st;

function renderHeader() {
  renderAvatarInto($('avatar'), st.profileName, st.profilePhoto);
  $('name').textContent = st.profileName || t('addName');
  $('name').classList.toggle('placeholder', !st.profileName);
  $('status').textContent = t(st.locked ? 'statusLocked' : 'statusUnlocked');
  $('status').className = 'pill ' + (st.locked ? 'red' : 'green');
  $('hideBtn').title = $('hideBtn').ariaLabel = t('hideNow');
  $('missed').hidden = !st.missed;
  $('missedText').textContent = t('missed', { n: st.missed });
}

(async () => {
  st = await send({ type: 'status' });
  setLang(st.lang);
  renderHeader();
  if (st.locked) { $('lockedView').hidden = false; $('openSettings').hidden = true; return; }
  $('unlockedView').hidden = false;
  initAutoLock(st, say);
  if (st.missed) send({ type: 'seenMissed' });
})();

initLangSwitch(() => renderHeader());
$('lockBtn').onclick = async () => { await send({ type: 'lock' }); window.close(); };
$('hideBtn').onclick = async () => { await send({ type: 'quickHide' }); window.close(); };
$('missed').onclick = () => { chrome.tabs.create({ url: 'options.html#activity' }); window.close(); };
$('openSettings').onclick = () => { chrome.runtime.openOptionsPage(); window.close(); };
$('name').onclick = () => { if (!st.locked && !st.profileName) { chrome.runtime.openOptionsPage(); window.close(); } };
