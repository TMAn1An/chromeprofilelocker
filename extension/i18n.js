// English is the default; Bangla is optional.
const STRINGS = {
  en: {
    tabTitle: 'Profile locked',
    lockedTitle: 'Profile locked',
    lockedSub: 'Enter your password to unlock',
    lockedSubNamed: 'This profile is locked',
    setupTitle: 'Set a password',
    setupSub: "This password unlocks your profile. It can't be recovered if you forget it!",
    password: 'Password',
    repeatPassword: 'Repeat password',
    unlock: 'Unlock',
    saveUnlock: 'Save & unlock',
    errMismatch: "Passwords don't match.",
    errTooShort: 'Password must be at least 4 characters.',
    errWrong: 'Wrong password.',
    errLockout: 'Too many wrong attempts. Try again later.',
    errLockoutSec: 'Too many wrong attempts. Try again in {s} seconds.',
    errAlreadySet: 'A password is already set.',
    errUnlockFirst: 'Unlock the profile first.',
    errOldWrong: 'Current password is wrong.',
    errRange: 'Enter a time between 1 and 1440 minutes.',
    errPhoto: 'That photo could not be used. Try a different image.',
    errSave: 'Could not save.',
    lockNow: 'Lock now',
    shortcut: 'Shortcut: Alt+Shift+L',
    lockedNow: 'This profile is currently locked.',
    autoLock: 'Auto-lock',
    screenLockOpt: 'Lock when Windows is locked',
    idleOpt: 'Lock after a period of inactivity',
    time: 'Time:',
    minutes: 'minutes',
    m1: '1 min', m5: '5 min', m10: '10 min', m30: '30 min', h1: '1 hr',
    saved: 'Saved',
    sumScreenOn: 'Windows lock ✓', sumScreenOff: 'Windows lock ✗',
    sumIdleOn: 'after {m} min idle ✓', sumIdleOff: 'idle lock ✗',
    changePassword: 'Change password',
    oldPw: 'Current password',
    newPw: 'New password',
    change: 'Change',
    pwChanged: 'Password changed.',
    language: 'Language',
    customize: 'Lock screen name & photo',
    optTitle: 'Lock screen profile',
    optSub: 'Your name and photo are shown on the lock screen. They stay on this computer only.',
    yourName: 'Your name',
    namePh: 'e.g. your name',
    choosePhoto: 'Choose photo',
    removePhoto: 'Remove photo',
    save: 'Save',
    preview: 'Preview',
    profileSaved: 'Saved. The lock screen will show your name and photo.',
  },
  bn: {
    tabTitle: 'প্রোফাইল লক করা',
    lockedTitle: 'প্রোফাইল লক করা আছে',
    lockedSub: 'আনলক করতে পাসওয়ার্ড দিন',
    lockedSubNamed: 'এই প্রোফাইল লক করা আছে',
    setupTitle: 'পাসওয়ার্ড সেট করুন',
    setupSub: 'এই পাসওয়ার্ড দিয়ে প্রোফাইল আনলক হবে। ভুলে গেলে রিকভার করা যাবে না!',
    password: 'পাসওয়ার্ড',
    repeatPassword: 'আবার পাসওয়ার্ড দিন',
    unlock: 'আনলক',
    saveUnlock: 'সেভ ও আনলক',
    errMismatch: 'দুটি পাসওয়ার্ড মিলছে না।',
    errTooShort: 'পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে।',
    errWrong: 'ভুল পাসওয়ার্ড।',
    errLockout: 'অনেকবার ভুল হয়েছে, একটু পরে চেষ্টা করুন।',
    errLockoutSec: 'অনেকবার ভুল হয়েছে। {s} সেকেন্ড পর চেষ্টা করুন।',
    errAlreadySet: 'পাসওয়ার্ড আগেই সেট করা আছে।',
    errUnlockFirst: 'আগে প্রোফাইল আনলক করুন।',
    errOldWrong: 'বর্তমান পাসওয়ার্ড ভুল।',
    errRange: 'সময় ১ থেকে ১৪৪০ মিনিটের মধ্যে দিন।',
    errPhoto: 'এই ছবিটা ব্যবহার করা যায়নি। অন্য ছবি দিন।',
    errSave: 'সেভ হয়নি।',
    lockNow: 'এখনই লক করুন',
    shortcut: 'শর্টকাট: Alt+Shift+L',
    lockedNow: 'প্রোফাইল এখন লক করা আছে।',
    autoLock: 'অটো-লক',
    screenLockOpt: 'Windows লক করলে প্রোফাইলও লক হবে',
    idleOpt: 'কিছুক্ষণ কিছু না করলে লক হবে',
    time: 'সময়:',
    minutes: 'মিনিট',
    m1: '১ মি.', m5: '৫ মি.', m10: '১০ মি.', m30: '৩০ মি.', h1: '১ ঘ.',
    saved: 'সেভ হয়েছে',
    sumScreenOn: 'Windows লক ✓', sumScreenOff: 'Windows লক ✗',
    sumIdleOn: '{m} মিনিট নিষ্ক্রিয় ✓', sumIdleOff: 'নিষ্ক্রিয় লক ✗',
    changePassword: 'পাসওয়ার্ড পরিবর্তন',
    oldPw: 'বর্তমান পাসওয়ার্ড',
    newPw: 'নতুন পাসওয়ার্ড',
    change: 'পরিবর্তন করুন',
    pwChanged: 'পাসওয়ার্ড পরিবর্তন হয়েছে।',
    language: 'ভাষা',
    customize: 'লক স্ক্রিনের নাম ও ছবি',
    optTitle: 'লক স্ক্রিন প্রোফাইল',
    optSub: 'আপনার নাম ও ছবি লক স্ক্রিনে দেখাবে। এগুলো শুধু এই কম্পিউটারেই থাকে।',
    yourName: 'আপনার নাম',
    namePh: 'যেমন: আপনার নাম',
    choosePhoto: 'ছবি বাছুন',
    removePhoto: 'ছবি সরান',
    save: 'সেভ করুন',
    preview: 'প্রিভিউ',
    profileSaved: 'সেভ হয়েছে। লক স্ক্রিনে আপনার নাম ও ছবি দেখাবে।',
  },
};

// v1.3 additions
Object.assign(STRINGS.en, {
  statusUnlocked: 'Unlocked',
  statusLocked: 'Locked',
  addName: 'Add your name & photo',
  settings: 'Settings',
  settingsTitle: 'Profile Lock settings',
  settingsSub: 'Everything here is saved on this computer only.',
  secProfile: 'Lock screen',
  secAutoLock: 'Auto-lock',
  secProtection: 'Protection',
  secPassword: 'Password',
  secLanguage: 'Language',
  screenLockHint: 'Win+L, sleep or screen lock',
  idleHint: "If you don't use the computer for this long",
  otherExtOpt: 'Turn off other extensions while locked',
  otherExtHint: "Their toolbar buttons can't be used while locked. They turn back on when you unlock.",
  extraTitle: 'Extra protection',
  extraBody: "Chrome's own buttons (DevTools, Gemini, Guest mode) can't be blocked by an extension. Run ChromeProtect.bat on Windows to turn them off with a Chrome policy.",
  incogTip: 'Also turn on "Allow in Incognito" for Profile Lock in chrome://extensions.',
  photoHint: 'JPG or PNG. It is cropped to a circle.',
  pwHint: 'At least 4 characters. It cannot be recovered if you forget it.',
  savedShort: 'Saved',
  english: 'English',
  bangla: 'বাংলা',
});
Object.assign(STRINGS.bn, {
  statusUnlocked: 'আনলক করা',
  statusLocked: 'লক করা',
  addName: 'নাম ও ছবি যোগ করুন',
  settings: 'সেটিংস',
  settingsTitle: 'Profile Lock সেটিংস',
  settingsSub: 'এখানকার সবকিছু শুধু এই কম্পিউটারেই সেভ থাকে।',
  secProfile: 'লক স্ক্রিন',
  secAutoLock: 'অটো-লক',
  secProtection: 'সুরক্ষা',
  secPassword: 'পাসওয়ার্ড',
  secLanguage: 'ভাষা',
  screenLockHint: 'Win+L, স্লিপ বা স্ক্রিন লক',
  idleHint: 'এতক্ষণ কম্পিউটার ব্যবহার না করলে',
  otherExtOpt: 'লক থাকলে অন্য এক্সটেনশন বন্ধ থাকবে',
  otherExtHint: 'লক থাকা অবস্থায় ওগুলোর টুলবার বোতাম কাজ করবে না। আনলক করলে আবার চালু হবে।',
  extraTitle: 'বাড়তি সুরক্ষা',
  extraBody: 'Chrome এর নিজের বোতাম (DevTools, Gemini, Guest মোড) কোনো এক্সটেনশন বন্ধ করতে পারে না। Windows এ ChromeProtect.bat চালিয়ে Chrome policy দিয়ে এগুলো বন্ধ করুন।',
  incogTip: 'chrome://extensions এ Profile Lock এর "Allow in Incognito" ও চালু করুন।',
  photoHint: 'JPG বা PNG। গোল করে কেটে নেওয়া হবে।',
  pwHint: 'কমপক্ষে ৪ অক্ষর। ভুলে গেলে ফেরত পাওয়া যাবে না।',
  savedShort: 'সেভ হয়েছে',
  english: 'English',
  bangla: 'বাংলা',
});

let LANG = 'en';

function t(key, vars = {}) {
  let s = STRINGS[LANG][key] ?? STRINGS.en[key] ?? key;
  for (const k in vars) s = s.replaceAll('{' + k + '}', vars[k]);
  return s;
}

function setLang(lang) {
  LANG = lang === 'bn' ? 'bn' : 'en';
  document.documentElement.lang = LANG;
  document.querySelectorAll('[data-i18n]').forEach((el) => (el.textContent = t(el.dataset.i18n)));
  document.querySelectorAll('[data-i18n-ph]').forEach((el) => (el.placeholder = t(el.dataset.i18nPh)));
  document.querySelectorAll('.lang-switch button').forEach((b) => b.classList.toggle('active', b.dataset.lang === LANG));
}

// Language buttons: <div class="lang-switch"><button data-lang="en">…</button><button data-lang="bn">…</button></div>
function initLangSwitch(onChange) {
  document.querySelectorAll('.lang-switch button').forEach((b) => {
    b.onclick = async (e) => {
      e.preventDefault();
      await chrome.runtime.sendMessage({ type: 'setLang', lang: b.dataset.lang });
      setLang(b.dataset.lang);
      onChange && onChange();
    };
  });
}

// Initials for the avatar when there is no photo
function initials(name) {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  return parts.slice(0, 2).map((p) => [...p][0]).join('').toUpperCase();
}
