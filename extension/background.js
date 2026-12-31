// Profile Lock — background service worker
const LOCK_PAGE = chrome.runtime.getURL('lock.html');
const MAX_TRIES = 5;          // এতবার ভুল হলে কিছুক্ষণ ব্লক
const LOCKOUT_MIN = [1, 5, 15]; // minutes; each block in a row is longer than the one before

// ---------- helpers ----------
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function hashPassword(password, saltB64) {
  const salt = saltB64 ? unb64(saltB64) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 200000, hash: 'SHA-256' }, key, 256);
  return { hash: b64(bits), salt: b64(salt) };
}

async function verify(password) {
  const { passHash, passSalt } = await chrome.storage.local.get(['passHash', 'passSalt']);
  if (!passHash) return false;
  // Keyboards can write the same Bangla or accented letter in two ways, so try the standard form too
  for (const form of new Set([password, password.normalize('NFC')]))
    if ((await hashPassword(form, passSalt)).hash === passHash) return true;
  return false;
}

// Runs async jobs one after another, so parallel calls can't overwrite each other's counters
function queue() {
  let last = Promise.resolve();
  return (job) => (last = last.then(job, job));
}
const attemptQueue = queue();
const logQueue = queue();

// ---------- activity log ----------
const LOG_MAX = 50;
// why: what triggered a lock (manual, panic, idle, screen, minimize, leave, closed, startup)
const addLog = (type, why) => logQueue(async () => {
  const { log = [] } = await chrome.storage.local.get('log');
  await chrome.storage.local.set({ log: [{ type, why, at: Date.now() }, ...log].slice(0, LOG_MAX) });
});

const HINT_AFTER = 3;
const shownHint = (streak, hint) => (streak >= HINT_AFTER && hint) || '';

// Every typed secret (password or recovery answer) goes through here, so all share one wrong-try limit.
// onLockScreen: wrong tries are counted for the "someone tried" alert after unlocking.
const attempt = (check, { onLockScreen = false, error = 'errWrong' } = {}) => attemptQueue(async () => {
  const s = await chrome.storage.local.get(['failCount', 'lockoutUntil', 'lockouts', 'missed', 'missedAt', 'streak', 'hint']);
  const now = Date.now();
  if ((s.lockoutUntil || 0) > now) return { ok: false, lockoutUntil: s.lockoutUntil, error: 'errLockout' };
  if (await check()) {
    await chrome.storage.local.set({ failCount: 0, lockoutUntil: 0, lockouts: 0, streak: 0 });
    return { ok: true };
  }
  const failCount = (s.failCount || 0) + 1;
  const lockouts = s.lockouts || 0;
  const minutes = LOCKOUT_MIN[Math.min(lockouts, LOCKOUT_MIN.length - 1)];
  const lockoutUntil = failCount >= MAX_TRIES ? now + minutes * 60 * 1000 : 0;
  const streak = (s.streak || 0) + 1; // wrong tries in a row; decides when the password hint appears
  await chrome.storage.local.set({
    failCount: lockoutUntil ? 0 : failCount,
    lockoutUntil,
    lockouts: lockouts + (lockoutUntil ? 1 : 0),
    streak,
    ...(onLockScreen ? { missed: (s.missed || 0) + 1, missedAt: [now, ...(s.missedAt || [])].slice(0, 5) } : {}),
  });
  await addLog('fail');
  return { ok: false, lockoutUntil, error, hint: shownHint(streak, s.hint) };
});

// ---------- recovery question ----------
const normAnswer = (a) => String(a || '').normalize('NFC').trim().toLowerCase().replace(/\s+/g, ' ');

async function verifyAnswer(answer) {
  const { recovery } = await chrome.storage.local.get('recovery');
  if (!recovery) return false;
  return (await hashPassword(normAnswer(answer), recovery.salt)).hash === recovery.hash;
}

// ---------- password reset after a wait ----------
// Off by default. Someone at the lock screen asks for it, then the wait starts; any unlock cancels it.
// When the time is up the old password is removed and the lock screen asks for a new one.
const RESET_DAYS = [0, 1, 2, 3, 7];

async function finishResetIfDue() {
  const due = async () => {
    const { resetAt } = await chrome.storage.local.get('resetAt');
    return !!resetAt && Date.now() >= resetAt && (await isLocked());
  };
  if (!(await due())) return;
  await attemptQueue(async () => {
    if (!(await due())) return; // another tab got here first
    await chrome.storage.local.remove(['resetAt', 'passHash', 'passSalt', 'recovery', 'hello', 'hint', 'failCount', 'lockoutUntil', 'lockouts', 'streak']);
    await addLog('reset');
  });
}

// ---------- Windows Hello / Touch ID (WebAuthn) ----------
const b64url = (buf) => b64(buf).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
const sha256 = async (data) => new Uint8Array(await crypto.subtle.digest('SHA-256', data));

async function newChallenge() {
  const challenge = b64url(crypto.getRandomValues(new Uint8Array(32)));
  await chrome.storage.session.set({ challenge });
  return challenge;
}

// WebAuthn sends ECDSA signatures as DER; WebCrypto wants raw r||s
function derToRaw(der) {
  const out = new Uint8Array(64);
  let pos = 2;
  for (const end of [32, 64]) {
    const len = der[pos + 1];
    let int = der.slice(pos + 2, pos + 2 + len);
    while (int.length > 32) int = int.slice(1);
    out.set(int, end - int.length);
    pos += 2 + len;
  }
  return out;
}

async function verifyHello(m) {
  const { hello } = await chrome.storage.local.get('hello');
  const { challenge } = await chrome.storage.session.get('challenge');
  await chrome.storage.session.remove('challenge'); // one use only
  if (!hello || !challenge) return false;
  try {
    const clientData = unb64(m.clientData), authData = unb64(m.authData);
    const client = JSON.parse(new TextDecoder().decode(clientData));
    if (client.type !== 'webauthn.get' || client.challenge !== challenge || client.origin !== location.origin) return false;
    // For extensions Chrome uses the whole origin as the relying party ID
    if (b64(authData.slice(0, 32)) !== b64(await sha256(new TextEncoder().encode(location.origin)))) return false;
    if ((authData[32] & 5) !== 5) return false; // user present + user verified
    const es = hello.alg === -7;
    const algo = es ? { name: 'ECDSA', namedCurve: 'P-256', hash: 'SHA-256' } : { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
    const key = await crypto.subtle.importKey('spki', unb64(hello.publicKey), algo, false, ['verify']);
    const sig = unb64(m.signature);
    const signed = new Uint8Array([...authData, ...(await sha256(clientData))]);
    return await crypto.subtle.verify(algo, key, es ? derToRaw(sig) : sig, signed);
  } catch (e) { return false; }
}

async function isLocked() {
  const { locked, passHash } = await chrome.storage.local.get(['locked', 'passHash']);
  return !passHash || locked !== false; // পাসওয়ার্ড সেট না থাকলেও ব্লক (সেটআপ পেজ দেখাবে)
}

const isLockPage = (url) => !!url && url.startsWith(LOCK_PAGE);

// The lock page keeps the original address in ?r=, encoded so it can't be read off the address bar
const hideUrl = (url) => {
  let bin = '';
  for (const byte of new TextEncoder().encode(url)) bin += String.fromCharCode(byte);
  return btoa(bin).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
};
function showUrl(r) {
  if (!r || r.includes(':')) return r || ''; // plain address from version 1.3 or older
  try { return new TextDecoder().decode(unb64(r.replaceAll('-', '+').replaceAll('_', '/'))); } catch (e) { return ''; }
}

// ---------- locked sites ----------
// These ask for the password even while the profile is unlocked. Once opened, a site stays open until the next lock.
const hostOf = (url) => {
  try { return new URL(String(url).replace(/^(view-source|blob):/, '')).hostname; } catch (e) { return ''; }
};

function cleanDomain(text) {
  const raw = String(text || '').trim().replace(/^https?:\/\//i, '').replace(/^\*\./, ''); // *.example.com is the same as example.com
  const host = raw && !/\s/.test(raw) ? hostOf('https://' + raw).replace(/^www\./, '') : '';
  return host.includes('.') || host === 'localhost' ? host : '';
}

// Returns the domain if this address is a locked site that hasn't been opened yet, otherwise ''
async function lockedSite(url) {
  const host = hostOf(url);
  if (!host) return '';
  const { lockedSites = [] } = await chrome.storage.local.get('lockedSites');
  const { openSites = [] } = await chrome.storage.session.get('openSites');
  return lockedSites.find((d) => onSite(host, d) && !openSites.includes(d)) || '';
}
const onSite = (host, site) => host === site || host.endsWith('.' + site);

// The page a tab is on, or the one waiting behind its lock screen
function realUrl(tab) {
  const url = tab.url || tab.pendingUrl || '';
  return isLockPage(url) ? showUrl(new URL(url).searchParams.get('r')) : url;
}

// Optional: a site asks for the password again once none of its tabs are left
async function closeSites() {
  const { relockSites } = await chrome.storage.local.get('relockSites');
  const { openSites = [] } = await chrome.storage.session.get('openSites');
  if (!relockSites || !openSites.length) return;
  const hosts = (await chrome.tabs.query({})).map((tab) => hostOf(realUrl(tab)));
  await chrome.storage.session.set({ openSites: openSites.filter((site) => hosts.some((h) => onSite(h, site))) });
}

async function openSite(url) {
  const site = await lockedSite(url);
  if (!site) return;
  const { openSites = [] } = await chrome.storage.session.get('openSites');
  await chrome.storage.session.set({ openSites: [...openSites, site] });
}

async function guardTab(tab) {
  if (!tab || tab.id === undefined || tab.id < 0) return;
  const url = tab.pendingUrl || tab.url || '';
  if (isLockPage(url)) return;
  if (!(await isLocked()) && !(await lockedSite(url))) return;
  // A page that has finished opening stays in the tab's history, so unlocking can go back to it
  const canGoBack = !tab.pendingUrl && tab.status === 'complete';
  try {
    await chrome.storage.session.set({ ['back' + tab.id]: canGoBack ? url : '' });
    await chrome.tabs.update(tab.id, { url: LOCK_PAGE + '?r=' + hideUrl(url) });
  } catch (e) { /* tab may be gone */ }
}

// ---------- other extensions ----------
// While locked, turn off other extensions so their toolbar buttons / popups can't be used.
// Only the ones we turned off are turned back on. This runs one job at a time and looks at the lock itself,
// so a quick lock and unlock, or a restart half-way, can't leave the user's extensions turned off.
const extQueue = queue();
const syncOthers = () => extQueue(async () => {
  const { blockOtherExt = true, passHash, disabledByLock = [] } =
    await chrome.storage.local.get(['blockOtherExt', 'passHash', 'disabledByLock']);
  const all = await chrome.management.getAll();
  if (await isLocked()) {
    if (!blockOtherExt || !passHash) return;
    const targets = all.filter((e) => e.id !== chrome.runtime.id && e.enabled && e.mayDisable && e.type === 'extension');
    if (!targets.length) return;
    const list = [...new Set([...disabledByLock, ...targets.map((e) => e.id)])];
    await chrome.storage.local.set({ disabledByLock: list }); // save first, so we can always restore
    for (const e of targets) await chrome.management.setEnabled(e.id, false).catch(() => {});
  } else if (disabledByLock.length) {
    const failed = [];
    for (const e of all.filter((e) => disabledByLock.includes(e.id) && !e.enabled))
      await chrome.management.setEnabled(e.id, true).catch(() => failed.push(e.id));
    await chrome.storage.local.set({ disabledByLock: failed }); // tried again the next time
  }
});
syncOthers();

// ---------- lock window ----------
// While locked, the lock screen gets a window of its own without a toolbar, and every other window is minimized.
// So the menu of the toolbar icon, with "Remove from Chrome", can't be reached before the password.
// Other windows are left alone until Chrome is used, so nothing pops up over another app. If this window
// can't be opened, they stay as they are: each tab shows the lock screen too.
const LOCK_WINDOW = LOCK_PAGE + '?w=1';
const isLockWindowUrl = (url) => !!url && url.startsWith(LOCK_WINDOW);
const isLockWindow = (w) => w.type === 'popup' && !!w.tabs?.some((tab) => isLockWindowUrl(tab.url || tab.pendingUrl));
const winQueue = queue();

// show: open it now; otherwise only if a window (or the one that just got the focus) is being used
const holdWindows = ({ show = false, focusedId } = {}) => winQueue(async () => {
  const { passHash, fullLock } = await chrome.storage.local.get(['passHash', 'fullLock']);
  if (!passHash || !(await isLocked())) return;
  const wins = await chrome.windows.getAll({ populate: true });
  const lockWin = wins.find(isLockWindow);
  // A new window ignores full screen for a moment, so this is done on a later look. It also undoes F11.
  if (fullLock && lockWin?.focused && lockWin.state === 'normal') await chrome.windows.update(lockWin.id, { state: 'fullscreen' }).catch(() => {});
  const open = wins.filter((w) => !isLockWindow(w) && w.state !== 'minimized');
  const used = open.find((w) => w.focused) || open.find((w) => w.id === focusedId);
  if (!open.length || !(show || used)) return;

  const front = used || open[0];
  try {
    if (lockWin) await chrome.windows.update(lockWin.id, { focused: true, ...(lockWin.state === 'minimized' && { state: 'normal' }) });
    else {
      // Remember the page in use, so one password opens it even if it is a locked site
      const tab = front.tabs?.find((t) => t.active);
      const url = LOCK_WINDOW + '&r=' + hideUrl(tab ? realUrl(tab) : '');
      const { left, top, width, height } = front; // takes the place of the window it covers
      await chrome.windows.create({ url, type: 'popup', focused: true, left, top, width, height })
        .catch(() => chrome.windows.create({ url, type: 'popup', focused: true })); // e.g. partly off the screen
    }
  } catch (e) { return; }

  const { heldWindows = [] } = await chrome.storage.session.get('heldWindows');
  for (const w of open) if (!heldWindows.some((h) => h.id === w.id)) heldWindows.push({ id: w.id, state: w.state, used: w === front });
  await chrome.storage.session.set({ heldWindows }); // save first, so they can always be brought back
  for (const w of open) await chrome.windows.update(w.id, { state: 'minimized' }).catch(() => {});
});

// After unlocking: bring the windows back, then close the lock window
const releaseWindows = () => winQueue(async () => {
  if (await isLocked()) return;
  const { heldWindows = [] } = await chrome.storage.session.get('heldWindows');
  await chrome.storage.session.remove('heldWindows');
  const wins = await chrome.windows.getAll({ populate: true });
  const lockWins = wins.filter(isLockWindow);
  const others = wins.filter((w) => !isLockWindow(w));
  const held = heldWindows.filter((h) => others.some((w) => w.id === h.id));
  for (const h of held) await chrome.windows.update(h.id, { state: h.state }).catch(() => {});
  if (lockWins.length && !others.length) await chrome.windows.create({});
  const front = held.find((h) => h.used) || held[0];
  if (front) await chrome.windows.update(front.id, { focused: true }).catch(() => {});
  for (const w of lockWins) await chrome.windows.remove(w.id).catch(() => {});
});

const guardAllTabs = async () => Promise.all((await chrome.tabs.query({})).map(guardTab));

// decoy: show the neutral "session paused" screen instead of the lock card
async function markLocked(why, decoy = false) {
  const s = await chrome.storage.local.get(['passHash', 'locked', 'lockedSince', 'decoy']);
  const wasLocked = s.locked !== false;
  const now = Date.now();
  await chrome.storage.session.remove(['openSites', 'helloPrompted', 'pauseUntil']);
  await chrome.storage.local.set({
    locked: true,
    lockedAt: now, // the last time something locked it
    lockedSince: (wasLocked && s.lockedSince) || now, // shown on the lock screen
    decoy: decoy || (wasLocked && !!s.decoy),
  });
  if (s.passHash && !wasLocked) await addLog('lock', why);
}

async function lockAll(why = 'manual', decoy = false) {
  await markLocked(why, decoy);
  syncOthers();
  await guardAllTabs();
  if (why !== 'panic') await holdWindows({ show: ['manual', 'startup'].includes(why) });
}

// Panic mode: lock, show the neutral screen, and minimize every window.
// Sound stops too, because every tab leaves its page.
async function panic() {
  const { passHash } = await chrome.storage.local.get('passHash');
  if (!passHash) return;
  await lockAll('panic', true);
  for (const w of await chrome.windows.getAll()) chrome.windows.update(w.id, { state: 'minimized' }).catch(() => {});
}

// Going back in the tab's history keeps the scroll position and half-filled forms; opening the address again would not.
async function goBackTo(tabId, url) {
  const key = 'back' + tabId;
  const saved = (await chrome.storage.session.get(key))[key];
  await chrome.storage.session.remove(key);
  if (!url || saved !== url) return false;
  try {
    await chrome.tabs.goBack(tabId);
    for (let i = 0; i < 20; i++) {
      const now = (await chrome.tabs.get(tabId)).url || '';
      if (!isLockPage(now)) return now === url;
      await new Promise((done) => setTimeout(done, 50));
    }
  } catch (e) { /* nothing to go back to */ }
  return false;
}

// Send a lock-page tab back to where it was (a tab on a still-locked site stays)
const restoring = new Set(); // the lock page may ask for the same tab again while it is on its way
async function restoreTab(tab) {
  if (!isLockPage(tab.url || tab.pendingUrl || '') || restoring.has(tab.id)) return;
  const url = realUrl(tab);
  restoring.add(tab.id);
  try {
    if (await lockedSite(url) || await goBackTo(tab.id, url)) return;
    await chrome.tabs.update(tab.id, { url: url || 'chrome://newtab/' });
  } catch (e) {
    await chrome.tabs.update(tab.id, { url: 'chrome://newtab/' }).catch(() => {});
  } finally {
    restoring.delete(tab.id);
  }
}
const restoreTabs = async (except) =>
  Promise.all((await chrome.tabs.query({})).filter((tab) => tab.id !== except && !isLockWindowUrl(tab.url)).map(restoreTab));

// Wrong tries worth showing right after unlocking. One or two in the last moments are most likely
// the owner's own typing mistakes; those only show up as the number on the toolbar icon.
const OWN_TYPO_MS = 2 * 60 * 1000;
async function missedAlert() {
  const { missed = 0, missedAt = [] } = await chrome.storage.local.get(['missed', 'missedAt']);
  const worth = missed >= 3 || missedAt.some((at) => Date.now() - at > OWN_TYPO_MS);
  return missed && worth ? { count: missed, times: missedAt } : null;
}

// url: the page behind the lock screen where the password was typed; if it is a locked site, it opens too.
// Returns the wrong tries to show in that tab, if any; the tab then stays until the user continues.
async function grant(how, url, tabId) {
  let alert = null;
  await openSite(url);
  if (await isLocked()) {
    alert = await missedAlert();
    await chrome.storage.local.set({ locked: false, decoy: false, failCount: 0, lockoutUntil: 0, lockouts: 0 });
    await chrome.storage.local.remove('resetAt');
    syncOthers();
    if (how) await addLog(how);
    await showMissed();
  }
  await restoreTabs(alert ? tabId : undefined);
  if (!alert) await releaseWindows(); // otherwise once the wrong tries have been seen
  return alert;
}

// Red number on the toolbar icon = wrong tries since you last looked
async function showMissed() {
  const { missed = 0 } = await chrome.storage.local.get('missed');
  chrome.action.setBadgeBackgroundColor({ color: '#f05252' });
  chrome.action.setBadgeText({ text: missed ? String(missed) : '' });
}

// ---------- settings ----------
const DEFAULTS = { autoLockEnabled: true, autoLockMin: 10, lockOnScreenLock: true, lockOnMinimize: false, lockOnLeave: false, stayWhilePlaying: false };

async function getSettings() {
  const s = await chrome.storage.local.get(Object.keys(DEFAULTS));
  return {
    autoLockEnabled: s.autoLockEnabled ?? DEFAULTS.autoLockEnabled,
    autoLockMin: s.autoLockMin > 0 ? s.autoLockMin : DEFAULTS.autoLockMin,
    lockOnScreenLock: s.lockOnScreenLock ?? DEFAULTS.lockOnScreenLock,
    lockOnMinimize: s.lockOnMinimize ?? DEFAULTS.lockOnMinimize,
    lockOnLeave: s.lockOnLeave ?? DEFAULTS.lockOnLeave,
    stayWhilePlaying: s.stayWhilePlaying ?? DEFAULTS.stayWhilePlaying,
  };
}

const idleSeconds = (st) => Math.max(60, st.autoLockMin * 60);

async function applyIdleSetting() {
  const st = await getSettings();
  // অটো-লক বন্ধ থাকলে idle ইভেন্ট দরকার নেই, কিন্তু Windows লক ('locked') এমনিতেই ধরা পড়ে
  chrome.idle.setDetectionInterval(st.autoLockEnabled ? idleSeconds(st) : 14400);
}

// "Pause auto-lock" in the popup: holds the inactivity, minimize and leave locks. A Windows lock still locks.
const PAUSE_MIN = [0, 30, 60, 120];
async function pausedUntil() {
  const { pauseUntil = 0 } = await chrome.storage.session.get('pauseUntil');
  return pauseUntil > Date.now() ? pauseUntil : 0;
}
const isPlaying = async () => (await chrome.tabs.query({ audible: true })).some((tab) => !tab.mutedInfo?.muted);

// Windows লক হলে state = 'locked'; নিষ্ক্রিয় থাকলে state = 'idle'
async function onIdleState(state) {
  const { passHash } = await chrome.storage.local.get('passHash');
  if (!passHash) return;
  const st = await getSettings();
  if (state === 'locked' && st.lockOnScreenLock) return lockAll('screen');
  if (state === 'idle' && st.autoLockEnabled) {
    if (await pausedUntil() || (st.stayWhilePlaying && await isPlaying())) return; // tick() looks again
    return lockAll('idle');
  }
}

// Once a minute. Chrome reports inactivity only once, so look again after a pause or a video has ended.
// It has no event for sleep, but a long gap between two ticks means the computer was asleep.
const SLEEP_GAP_MS = 3 * 60 * 1000;
async function tick() {
  const now = Date.now();
  const { lastTick = now } = await chrome.storage.session.get('lastTick');
  await chrome.storage.session.set({ lastTick: now });
  if (await isLocked()) return;
  const st = await getSettings();
  if (st.lockOnScreenLock && now - lastTick > SLEEP_GAP_MS) return lockAll('screen');
  if (st.autoLockEnabled && (await chrome.idle.queryState(idleSeconds(st))) === 'idle') return onIdleState('idle');
}
chrome.alarms.onAlarm.addListener(tick);
chrome.alarms.get('tick').then((alarm) => alarm || chrome.alarms.create('tick', { periodInMinutes: 1 }));

// ---------- events ----------
chrome.runtime.onInstalled.addListener(async () => {
  await applyIdleSetting();
  await lockAll('startup'); // প্রথমবার: সেটআপ পেজ খুলবে
  const tabs = await chrome.tabs.query({});
  if (!tabs.length) chrome.tabs.create({ url: LOCK_PAGE });
});

chrome.runtime.onStartup.addListener(async () => {
  await chrome.storage.local.set({ decoy: false });
  await applyIdleSetting();
  await lockAll('startup'); // ব্রাউজার খুললেই লক
});

chrome.tabs.onCreated.addListener(guardTab);
chrome.tabs.onUpdated.addListener((tabId, info, tab) => {
  if (info.url || info.status === 'loading') guardTab(tab);
});
chrome.tabs.onRemoved.addListener(async (tabId) => {
  await chrome.storage.session.remove('back' + tabId);
  await closeSites();
});
chrome.tabs.onReplaced.addListener(async (addedId) => {
  try { guardTab(await chrome.tabs.get(addedId)); } catch (e) {}
});

// শেষ উইন্ডো বন্ধ হলেই লক — Chrome ব্যাকগ্রাউন্ডে চলতে থাকলেও পরের বার খুললে লক থাকবে
chrome.windows.onRemoved.addListener(async () => {
  const wins = await chrome.windows.getAll();
  const { passHash } = await chrome.storage.local.get('passHash');
  if (passHash && wins.length === 0) await markLocked('closed');
  else await releaseWindows(); // the lock window was closed while it showed the wrong tries
});

// নতুন উইন্ডো খুললেও চেক
chrome.windows.onCreated.addListener(async (w) => {
  const tabs = await chrome.tabs.query({ windowId: w.id });
  await Promise.all(tabs.map(guardTab));
  await holdWindows();
});
chrome.windows.onFocusChanged.addListener((id) => {
  if (id !== chrome.windows.WINDOW_ID_NONE) holdWindows({ focusedId: id });
});

// Unlocked: lock when every window is minimized, or when another app or Chrome profile is used.
// Locked: put a window that was brought back behind the lock window again.
// Chrome doesn't reliably report these as events, so look once a second, only while there is something
// to look for. The calls also keep this service worker awake.
const LEAVE_MS = 10 * 1000; // dialogs take the focus too, so wait a little before locking
let watchTimer;
let awaySince = 0;
async function checkWindows() {
  const s = await chrome.storage.local.get(['passHash', 'locked', 'lockOnMinimize', 'lockOnLeave']);
  if (s.passHash && s.locked !== false) { awaySince = 0; return holdWindows(); }
  if (!s.passHash || !(s.lockOnMinimize || s.lockOnLeave)) {
    clearInterval(watchTimer); watchTimer = null; awaySince = 0;
    return;
  }
  if (await pausedUntil()) { awaySince = 0; return; }
  const wins = await chrome.windows.getAll();
  if (!wins.length) return;
  if (s.lockOnMinimize && wins.every((w) => w.state === 'minimized')) return lockAll('minimize');
  if (wins.some((w) => w.focused)) awaySince = 0;
  else awaySince ||= Date.now();
  if (s.lockOnLeave && awaySince && Date.now() - awaySince >= LEAVE_MS) return lockAll('leave');
}
function watchWindows() {
  awaySince = 0;
  watchTimer ||= setInterval(checkWindows, 1000); // stops itself when there is nothing to watch
}
watchWindows();
chrome.storage.onChanged.addListener((c) => { if (c.locked || c.passHash || c.lockOnMinimize || c.lockOnLeave) watchWindows(); });

chrome.idle.onStateChanged.addListener(onIdleState);
applyIdleSetting(); // সার্ভিস ওয়ার্কার রিস্টার্ট হলেও সেটিং বহাল থাকবে

chrome.commands.onCommand.addListener(async (cmd) => {
  const { passHash } = await chrome.storage.local.get('passHash');
  if (cmd === 'lock-now' && passHash) lockAll();
  if (cmd === 'quick-hide') panic();
});

// Settings that are saved as they are: key → clean-up function
const PREFS = {
  blockOtherExt: Boolean,
  lockOnMinimize: Boolean,
  lockOnLeave: Boolean,
  stayWhilePlaying: Boolean,
  relockSites: Boolean,
  fullLock: Boolean,
  noIncognitoTip: Boolean,
  noRecoveryTip: Boolean,
  hint: (v) => String(v || '').trim().slice(0, 60),
  theme: (v) => (['ocean', 'forest', 'sunset', 'neon', 'light'].includes(v) ? v : ''),
  decoyText: (v) => String(v || '').trim().slice(0, 60),
  decoyMsg: (v) => String(v || '').trim().slice(0, 120),
};
const NEEDS_UNLOCK = ['changePassword', 'checkPassword', 'setPref', 'saveProfile', 'saveSettings', 'saveRecovery', 'removeRecovery', 'saveReset',
  'helloSave', 'helloOff', 'addSite', 'removeSite', 'activity', 'clearActivity', 'seenMissed', 'pause', 'restoreTab'];

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  (async () => {
    await finishResetIfDue();
    const s = await chrome.storage.local.get(['passHash', 'lockoutUntil']);
    const locked = await isLocked();
    const backUrl = showUrl(msg.r); // the page behind the lock screen that sent this
    if (locked && NEEDS_UNLOCK.includes(msg.type)) return sendResponse({ ok: false, error: 'errUnlockFirst' });
    const tooShort = (pw) => !pw || pw.length < 4;
    const setPassword = async (pw) => {
      const { hash, salt } = await hashPassword(pw.normalize('NFC'));
      await chrome.storage.local.set({ passHash: hash, passSalt: salt });
    };

    switch (msg.type) {
      case 'status': {
        const x = await chrome.storage.local.get(['lang', 'profileName', 'profilePhoto', 'blockOtherExt', 'fullLock', 'theme',
          'decoy', 'decoyText', 'decoyMsg', 'recovery', 'hello', 'lockedSites', 'relockSites', 'missed',
          'lockedAt', 'lockedSince', 'hint', 'streak', 'resetDays', 'resetAt', 'noIncognitoTip', 'noRecoveryTip']);
        return sendResponse({
          hasPassword: !!s.passHash,
          locked,
          siteLocked: locked ? '' : await lockedSite(backUrl),
          backUrl,
          lockoutUntil: s.lockoutUntil || 0,
          ...(await getSettings()),
          lang: x.lang, profileName: x.profileName, profilePhoto: x.profilePhoto,
          theme: x.theme || '', decoy: locked && !!x.decoy, decoyText: x.decoyText || '', decoyMsg: x.decoyMsg || '',
          blockOtherExt: x.blockOtherExt ?? true, fullLock: !!x.fullLock,
          recoveryQuestion: x.recovery?.question || '',
          hello: !!x.hello,
          resetDays: x.resetDays || 0,
          resetAt: (locked && x.resetAt) || 0,
          lockedFor: Date.now() - (x.lockedAt || 0),
          lockedSince: (locked && x.lockedSince) || 0,
          hint: locked ? shownHint(x.streak || 0, x.hint) : x.hint || '',
          ...(locked ? {} : {
            lockedSites: x.lockedSites || [], relockSites: !!x.relockSites, missed: x.missed || 0,
            pauseUntil: await pausedUntil(),
            noIncognitoTip: !!x.noIncognitoTip, noRecoveryTip: !!x.noRecoveryTip,
          }),
        });
      }

      case 'setup':
        if (s.passHash) return sendResponse({ ok: false, error: 'errAlreadySet' });
        if (tooShort(msg.password)) return sendResponse({ ok: false, error: 'errTooShort' });
        await setPassword(msg.password);
        await grant(null, backUrl, sender.tab?.id);
        return sendResponse({ ok: true });

      case 'unlock': {
        const r = await attempt(() => verify(msg.password || ''), { onLockScreen: true });
        if (r.ok) r.alert = await grant('unlock', backUrl, sender.tab?.id);
        return sendResponse(r);
      }

      case 'recover': {
        if (tooShort(msg.newPassword)) return sendResponse({ ok: false, error: 'errTooShort' });
        const r = await attempt(() => verifyAnswer(msg.answer), { onLockScreen: true, error: 'errAnswer' });
        if (r.ok) {
          await setPassword(msg.newPassword);
          r.alert = await grant('recover', backUrl, sender.tab?.id);
        }
        return sendResponse(r);
      }

      case 'helloChallenge':
        return sendResponse({ challenge: await newChallenge(), id: (await chrome.storage.local.get('hello')).hello?.id });

      case 'helloUnlock':
        if (!(await verifyHello(msg))) return sendResponse({ ok: false, error: 'errHello' });
        return sendResponse({ ok: true, alert: await grant('hello', backUrl, sender.tab?.id) });

      // A lock page that is no longer needed asks to be taken back to its page
      case 'restoreTab':
        if (isLockWindowUrl(sender.tab?.url)) await releaseWindows();
        else if (sender.tab) await restoreTab(await chrome.tabs.get(sender.tab.id));
        return sendResponse({ ok: true });

      case 'pause': {
        const minutes = PAUSE_MIN.includes(msg.minutes) ? msg.minutes : 0;
        const pauseUntil = minutes ? Date.now() + minutes * 60 * 1000 : 0;
        await chrome.storage.session.set({ pauseUntil });
        return sendResponse({ ok: true, pauseUntil });
      }

      case 'lock':
        if (!s.passHash) return sendResponse({ ok: false });
        await lockAll();
        return sendResponse({ ok: true });

      // Close the profile without unlocking it. Its tabs come back the next time, still locked.
      case 'closeProfile':
        if (!locked) return sendResponse({ ok: false });
        sendResponse({ ok: true });
        // The lock window first, so the last window Chrome remembers is one of the user's own
        for (const w of (await chrome.windows.getAll({ populate: true })).sort((a, b) => isLockWindow(b) - isLockWindow(a)))
          await chrome.windows.remove(w.id).catch(() => {});
        return;

      case 'panic':
        await panic();
        return sendResponse({ ok: true });

      case 'checkPassword':
        return sendResponse(await attempt(() => verify(msg.password || '')));

      case 'changePassword': {
        if (tooShort(msg.newPassword)) return sendResponse({ ok: false, error: 'errTooShort' });
        const r = await attempt(() => verify(msg.oldPassword || ''), { error: 'errOldWrong' });
        if (r.ok) await setPassword(msg.newPassword);
        return sendResponse(r);
      }

      // Anything that adds a new way in, or opens a locked site for good, needs the password again
      case 'saveRecovery': {
        const question = String(msg.question || '').trim().slice(0, 120);
        const answer = normAnswer(msg.answer);
        if (!question || answer.length < 3) return sendResponse({ ok: false, error: 'errRecovery' });
        const r = await attempt(() => verify(msg.password || ''));
        if (r.ok) await chrome.storage.local.set({ recovery: { question, ...(await hashPassword(answer)) } });
        return sendResponse(r);
      }

      case 'removeRecovery':
        await chrome.storage.local.remove('recovery');
        return sendResponse({ ok: true });

      case 'saveReset': {
        const days = RESET_DAYS.includes(msg.days) ? msg.days : 0;
        const r = days ? await attempt(() => verify(msg.password || '')) : { ok: true };
        if (r.ok) await chrome.storage.local.set({ resetDays: days });
        return sendResponse(r);
      }

      case 'requestReset': {
        const { resetDays, resetAt } = await chrome.storage.local.get(['resetDays', 'resetAt']);
        if (!locked || !s.passHash || !resetDays) return sendResponse({ ok: false });
        if (!resetAt) {
          await chrome.storage.local.set({ resetAt: Date.now() + resetDays * 24 * 60 * 60 * 1000 });
          await addLog('resetAsk');
        }
        return sendResponse({ ok: true });
      }

      case 'helloSave': {
        const r = await attempt(() => verify(msg.password || ''));
        if (r.ok) await chrome.storage.local.set({ hello: { id: msg.id, publicKey: msg.publicKey, alg: msg.alg } });
        return sendResponse(r);
      }

      case 'helloOff':
        await chrome.storage.local.remove('hello');
        return sendResponse({ ok: true });

      case 'addSite': {
        const site = cleanDomain(msg.site);
        if (!site) return sendResponse({ ok: false, error: 'errSite' });
        const { lockedSites = [] } = await chrome.storage.local.get('lockedSites');
        const list = [...new Set([...lockedSites, site])];
        await chrome.storage.local.set({ lockedSites: list });
        await guardAllTabs();
        return sendResponse({ ok: true, lockedSites: list });
      }

      case 'removeSite': {
        const r = await attempt(() => verify(msg.password || ''));
        if (!r.ok) return sendResponse(r);
        const { lockedSites = [] } = await chrome.storage.local.get('lockedSites');
        const list = lockedSites.filter((d) => d !== msg.site);
        await chrome.storage.local.set({ lockedSites: list });
        await restoreTabs();
        return sendResponse({ ok: true, lockedSites: list });
      }

      case 'activity':
        return sendResponse({ ok: true, log: (await chrome.storage.local.get('log')).log || [] });

      case 'clearActivity':
        await logQueue(() => chrome.storage.local.set({ log: [] }));
        return sendResponse({ ok: true });

      case 'seenMissed':
        await chrome.storage.local.set({ missed: 0, missedAt: [] });
        await showMissed();
        await releaseWindows(); // the alert was all that kept them back
        return sendResponse({ ok: true });

      case 'setPref':
        if (!Object.hasOwn(PREFS, msg.key)) return sendResponse({ ok: false });
        await chrome.storage.local.set({ [msg.key]: PREFS[msg.key](msg.value) });
        return sendResponse({ ok: true });

      case 'setLang':
        await chrome.storage.local.set({ lang: msg.lang === 'bn' ? 'bn' : 'en' });
        return sendResponse({ ok: true });

      case 'saveProfile': {
        const upd = {};
        if (typeof msg.name === 'string') upd.profileName = msg.name.trim().slice(0, 60);
        if (msg.photo === null) upd.profilePhoto = '';
        else if (typeof msg.photo === 'string') {
          if (!msg.photo.startsWith('data:image/') || msg.photo.length > 2_000_000)
            return sendResponse({ ok: false, error: 'errPhoto' });
          upd.profilePhoto = msg.photo;
        }
        await chrome.storage.local.set(upd);
        return sendResponse({ ok: true });
      }

      case 'saveSettings': {
        const m = parseInt(msg.autoLockMin, 10);
        if (!(m >= 1 && m <= 1440)) return sendResponse({ ok: false, error: 'errRange' });
        await chrome.storage.local.set({
          autoLockEnabled: !!msg.autoLockEnabled,
          autoLockMin: m,
          lockOnScreenLock: !!msg.lockOnScreenLock,
        });
        await applyIdleSetting();
        return sendResponse({ ok: true, ...(await getSettings()) });
      }
    }
    sendResponse({ ok: false });
  })().catch((e) => {
    console.error(e);
    sendResponse({ ok: false, error: 'errTry' }); // always answer, or the lock screen would wait forever
  });
  return true; // async response
});
