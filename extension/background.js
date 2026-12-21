// Profile Lock — background service worker
const LOCK_PAGE = chrome.runtime.getURL('lock.html');
const MAX_TRIES = 5;          // এতবার ভুল হলে কিছুক্ষণ ব্লক
const LOCKOUT_MS = 60 * 1000; // ১ মিনিট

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
  const { hash } = await hashPassword(password, passSalt);
  return hash === passHash;
}

async function isLocked() {
  const { locked, passHash } = await chrome.storage.local.get(['locked', 'passHash']);
  return !passHash || locked !== false; // পাসওয়ার্ড সেট না থাকলেও ব্লক (সেটআপ পেজ দেখাবে)
}

const isLockPage = (url) => !!url && url.startsWith(LOCK_PAGE);

async function guardTab(tab) {
  if (!tab || tab.id === undefined || tab.id < 0) return;
  if (!(await isLocked())) return;
  const url = tab.pendingUrl || tab.url || '';
  if (isLockPage(url)) return;
  try {
    await chrome.tabs.update(tab.id, { url: LOCK_PAGE + '?r=' + encodeURIComponent(url) });
  } catch (e) { /* tab may be gone */ }
}

// ---------- other extensions ----------
// While locked, turn off other extensions so their toolbar buttons / popups can't be used.
// Only the ones we turned off are turned back on at unlock.
async function disableOthers() {
  const { blockOtherExt = true, passHash } = await chrome.storage.local.get(['blockOtherExt', 'passHash']);
  if (!blockOtherExt || !passHash) return;
  const all = await chrome.management.getAll();
  const targets = all.filter((e) => e.id !== chrome.runtime.id && e.enabled && e.mayDisable && e.type === 'extension');
  if (!targets.length) return;
  const { disabledByLock = [] } = await chrome.storage.local.get('disabledByLock');
  const list = [...new Set([...disabledByLock, ...targets.map((e) => e.id)])];
  await chrome.storage.local.set({ disabledByLock: list }); // save first, so we can always restore
  for (const e of targets) { try { await chrome.management.setEnabled(e.id, false); } catch (err) {} }
}

async function restoreOthers() {
  const { disabledByLock = [] } = await chrome.storage.local.get('disabledByLock');
  for (const id of disabledByLock) { try { await chrome.management.setEnabled(id, true); } catch (err) {} }
  await chrome.storage.local.set({ disabledByLock: [] });
}

async function lockAll() {
  await chrome.storage.local.set({ locked: true });
  disableOthers();
  const tabs = await chrome.tabs.query({});
  await Promise.all(tabs.map(guardTab));
}

async function unlockAll() {
  await chrome.storage.local.set({ locked: false, failCount: 0, lockoutUntil: 0 });
  restoreOthers();
  const tabs = await chrome.tabs.query({});
  for (const t of tabs) {
    const url = t.url || t.pendingUrl || '';
    if (!isLockPage(url)) continue;
    const r = new URL(url).searchParams.get('r');
    try {
      await chrome.tabs.update(t.id, { url: r || 'chrome://newtab/' });
    } catch (e) {
      chrome.tabs.update(t.id, { url: 'chrome://newtab/' }).catch(() => {});
    }
  }
}

// ---------- settings ----------
const DEFAULTS = { autoLockEnabled: true, autoLockMin: 10, lockOnScreenLock: true };

async function getSettings() {
  const s = await chrome.storage.local.get(Object.keys(DEFAULTS));
  return {
    autoLockEnabled: s.autoLockEnabled ?? DEFAULTS.autoLockEnabled,
    autoLockMin: s.autoLockMin > 0 ? s.autoLockMin : DEFAULTS.autoLockMin,
    lockOnScreenLock: s.lockOnScreenLock ?? DEFAULTS.lockOnScreenLock,
  };
}

async function applyIdleSetting() {
  const st = await getSettings();
  // অটো-লক বন্ধ থাকলে idle ইভেন্ট দরকার নেই, কিন্তু Windows লক ('locked') এমনিতেই ধরা পড়ে
  chrome.idle.setDetectionInterval(st.autoLockEnabled ? Math.max(60, st.autoLockMin * 60) : 14400);
}

// Windows লক হলে state = 'locked'; নিষ্ক্রিয় থাকলে state = 'idle'
async function onIdleState(state) {
  const { passHash } = await chrome.storage.local.get('passHash');
  if (!passHash) return;
  const st = await getSettings();
  if (state === 'locked' && st.lockOnScreenLock) return lockAll();
  if (state === 'idle' && st.autoLockEnabled) return lockAll();
}

// ---------- events ----------
chrome.runtime.onInstalled.addListener(async () => {
  await applyIdleSetting();
  await lockAll(); // প্রথমবার: সেটআপ পেজ খুলবে
  const tabs = await chrome.tabs.query({});
  if (!tabs.length) chrome.tabs.create({ url: LOCK_PAGE });
});

chrome.runtime.onStartup.addListener(async () => {
  await applyIdleSetting();
  await lockAll(); // ব্রাউজার খুললেই লক
});

chrome.tabs.onCreated.addListener(guardTab);
chrome.tabs.onUpdated.addListener((tabId, info, tab) => {
  if (info.url || info.status === 'loading') guardTab(tab);
});
chrome.tabs.onReplaced.addListener(async (addedId) => {
  try { guardTab(await chrome.tabs.get(addedId)); } catch (e) {}
});

// শেষ উইন্ডো বন্ধ হলেই লক — Chrome ব্যাকগ্রাউন্ডে চলতে থাকলেও পরের বার খুললে লক থাকবে
chrome.windows.onRemoved.addListener(async () => {
  const wins = await chrome.windows.getAll();
  const { passHash } = await chrome.storage.local.get('passHash');
  if (passHash && wins.length === 0) await chrome.storage.local.set({ locked: true });
});

// নতুন উইন্ডো খুললেও চেক
chrome.windows.onCreated.addListener(async (w) => {
  const tabs = await chrome.tabs.query({ windowId: w.id });
  tabs.forEach(guardTab);
});

chrome.idle.onStateChanged.addListener(onIdleState);
applyIdleSetting(); // সার্ভিস ওয়ার্কার রিস্টার্ট হলেও সেটিং বহাল থাকবে

chrome.commands.onCommand.addListener(async (cmd) => {
  const { passHash } = await chrome.storage.local.get('passHash');
  if (cmd === 'lock-now' && passHash) lockAll();
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  (async () => {
    const s = await chrome.storage.local.get(['passHash', 'locked', 'failCount', 'lockoutUntil']);
    switch (msg.type) {
      case 'status':
        return sendResponse({
          hasPassword: !!s.passHash,
          locked: await isLocked(),
          lockoutUntil: s.lockoutUntil || 0,
          ...(await getSettings()),
          ...(await chrome.storage.local.get(['lang', 'profileName', 'profilePhoto'])),
          blockOtherExt: (await chrome.storage.local.get('blockOtherExt')).blockOtherExt ?? true,
        });

      case 'setup': {
        if (s.passHash) return sendResponse({ ok: false, error: 'errAlreadySet' });
        if (!msg.password || msg.password.length < 4) return sendResponse({ ok: false, error: 'errTooShort' });
        const { hash, salt } = await hashPassword(msg.password);
        await chrome.storage.local.set({ passHash: hash, passSalt: salt });
        await unlockAll();
        return sendResponse({ ok: true });
      }

      case 'unlock': {
        const now = Date.now();
        if ((s.lockoutUntil || 0) > now) return sendResponse({ ok: false, lockoutUntil: s.lockoutUntil, error: 'errLockout' });
        if (await verify(msg.password || '')) {
          await unlockAll();
          return sendResponse({ ok: true });
        }
        const failCount = (s.failCount || 0) + 1;
        const lockoutUntil = failCount >= MAX_TRIES ? now + LOCKOUT_MS : 0;
        await chrome.storage.local.set({ failCount: lockoutUntil ? 0 : failCount, lockoutUntil });
        return sendResponse({ ok: false, lockoutUntil, error: 'errWrong' });
      }

      case 'lock':
        if (!s.passHash) return sendResponse({ ok: false });
        await lockAll();
        return sendResponse({ ok: true });

      case 'changePassword': {
        if (await isLocked()) return sendResponse({ ok: false, error: 'errUnlockFirst' });
        if (!(await verify(msg.oldPassword || ''))) return sendResponse({ ok: false, error: 'errOldWrong' });
        if (!msg.newPassword || msg.newPassword.length < 4) return sendResponse({ ok: false, error: 'errTooShort' });
        const { hash, salt } = await hashPassword(msg.newPassword);
        await chrome.storage.local.set({ passHash: hash, passSalt: salt });
        return sendResponse({ ok: true });
      }

      case 'setBlockOtherExt':
        if (await isLocked()) return sendResponse({ ok: false, error: 'errUnlockFirst' });
        await chrome.storage.local.set({ blockOtherExt: !!msg.value });
        return sendResponse({ ok: true });

      case 'setLang':
        await chrome.storage.local.set({ lang: msg.lang === 'bn' ? 'bn' : 'en' });
        return sendResponse({ ok: true });

      case 'saveProfile': {
        if (await isLocked()) return sendResponse({ ok: false, error: 'errUnlockFirst' });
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
        if (await isLocked()) return sendResponse({ ok: false, error: 'errUnlockFirst' });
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
  })();
  return true; // async response
});
