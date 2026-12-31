# Chrome Web Store — listing text (copy & paste)

## Package
Upload file: `profile-lock-1.7.0.zip` (manifest.json is at the root of the zip).

## Store listing tab
**Name:** Profile Lock

**Developer / publisher display name:** TMAn Apps

_The name "Alex Morgan" in the screenshots is demo data._

**Summary** (from manifest, max 132 chars):
Lock your Chrome profile with a password. Auto-locks when Windows locks or after inactivity. Shows your name and photo.

**Category:** Privacy & Security (or Tools)

**Language:** English

**Description:**
```
Profile Lock puts a password on your Chrome profile, so nobody else can open your tabs, history,
saved logins or settings when you step away.

HOW IT WORKS
• Set a password the first time you install it.
• While locked, only the lock window is shown and your other windows stay minimized until the correct password is entered.
• After unlocking, your tabs go back to where they were, normally with half-filled forms and the scroll position kept.
• Every feature is free. No PRO version, no license key, no account.

AUTO-LOCK — YOU DECIDE
• Locks automatically every time the profile is opened and when all windows are closed.
• Lock when Windows is locked (Win+L, sleep, screen lock) — on or off.
• Lock after a period of inactivity — on or off, with a time you choose (1 minute to 24 hours).
• Lock when Chrome is minimized, or when you switch to another app or Chrome profile (optional).
• Watching a video or in a call? Pause auto-lock for up to 2 hours, or let it wait until the sound stops.
• Lock instantly with the Alt+Shift+L shortcut or the "Lock now" button.

YOUR LOCK SCREEN
• Shows your name and photo, with the current time and date.
• Six themes, including light.
• See how long the profile has been locked, and close it without unlocking.
• Optional full screen, to cover the whole screen.
• English and Bangla (বাংলা) interface.

MORE WAYS TO UNLOCK (OPTIONAL)
• Fingerprint, face or PIN with Windows Hello or Touch ID.
• A password hint, a recovery question, or a reset after 1 to 7 days, in case you forget your password.

PANIC MODE
• Ctrl+Shift+X or the Panic button locks the profile, stops all sound, minimizes Chrome and shows only a clock with a neutral text and message you choose.

LOCKED SITES
• Choose sites that ask for your password even while the profile is unlocked.
• They can lock again as soon as you close their last tab.

SECURITY
• The toolbar is hidden while locked, so the extension can't be removed from its icon without your password.
• Wrong attempts made while you were away are shown with their times when you unlock.
• An activity log you can filter and download.
• Other extensions are turned off while the profile is locked (optional), so their buttons can't be used.
• Your password is never stored — only a salted PBKDF2 hash.
• After 5 wrong attempts, unlocking is paused for 1 minute, then 5, then 15.
• Everything stays on your computer. No accounts, no servers, no tracking.

NOTE
• Turn on "Allow in Incognito" for Profile Lock, otherwise an Incognito window is not locked.
• If you forget your password, it can only be reset with a recovery option you turned on earlier.
• Profile Lock protects against casual access. It is not a replacement for a Windows account password.
```

**Graphic assets** (in this folder):
| Field | File | Size |
|---|---|---|
| Store icon | `store-icon-128.png` | 128×128 |
| Screenshots (the store takes 5) | `v1.6/features/1-touch-unlock-en.png`, `v1.6/features/2-auto-lock-en.png`, `v1.6/features/3-locked-sites-en.png`, `v1.6/features/4-panic-mode-en.png`, `v1.6/features/5-activity-en.png` | 1280×800 |
| Promo video (optional) | https://www.youtube.com/watch?v=ndcqNIISiro | YouTube link |
| Marquee promo tile (optional) | `v1.6/promo-marquee-1400x560.png` | 1400×560 |
| Small promo tile | `promo-small-440x280.png` | 440×280 |

Spare screenshots, same size: `v1.6/features/6-themes-en.png` and `v1.6/screenshot-1-lock.png` to `v1.6/screenshot-5-free.png`.

**Posters for social media** (not for the store): `v1.6/poster-en.png`, `v1.6/poster-bn.png` (1080×1350).
Post them only after version 1.6.0 is live, because older versions don't have everything they show.

## Privacy practices tab
**Single purpose:**
Password-protect the user's Chrome profile: show a lock screen on all tabs until the user enters their password.

**Permission justifications:**
| Permission | Justification |
|---|---|
| `storage` | Stores the password hash (never the password), lock state, settings, language, the optional name and photo shown on the lock screen, the optional password hint, the optional recovery question with a hash of its answer, the public key for Windows Hello / Touch ID unlock, the list of sites the user chose to lock, and the times of recent locks, unlocks and wrong attempts. All data stays on the device. |
| `tabs` | Needed to send every open and newly opened tab to the lock screen while the profile is locked, and to return each tab to its original page after unlocking. Also used to show the lock screen on the sites the user chose to lock. |
| `management` | Optional feature (on by default, can be turned off in Settings): while the profile is locked, other extensions are temporarily turned off so their toolbar buttons and popups can't be used to see the user's data. Exactly the extensions that were turned off are turned back on when the user unlocks. |
| `alarms` | Runs a check once a minute: locks the profile after the computer was asleep, and applies the inactivity lock after a pause chosen by the user has ended. |
| `idle` | Detects when the computer is locked or inactive, so the profile can auto-lock if the user turned that option on. |

**Remote code:** No, I am not using remote code. (All code is inside the package.)

**Data usage:** The extension does not collect or transmit any user data. Everything the user enters
(see `storage` above) is stored only in Chrome's local extension storage on the user's
device and is never sent anywhere.
- Tick **none** of the data-type boxes (nothing is collected/transmitted).
- Tick all three certifications (not sold to third parties, not used for unrelated purposes, not used for creditworthiness/lending).

**Privacy policy URL:** host `PRIVACY_POLICY.md` publicly (e.g. a GitHub Gist, GitHub Pages or Google Sites page) and paste the link.

## Distribution tab
- **Visibility:** Public (anyone can find it), Unlisted (only people with the link), or Private (only testers you add).
- **Regions:** All regions.
- **Pricing:** Free.

## Note for the reviewer (optional "test instructions" field)
```
1. After install, a lock page opens. Set any password (e.g. test1234).
2. Click the toolbar icon → "Lock now" (or press Alt+Shift+L). The lock screen opens in its own window and the other windows are minimized.
3. Enter the password to unlock; the windows and tabs come back.
While locked, chrome://extensions is also redirected to the lock screen so the lock cannot be
bypassed, and other extensions are turned off until unlock (this can be turned off in Settings).
While unlocked, the extension can be removed normally at any time.
```
