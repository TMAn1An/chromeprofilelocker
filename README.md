# 🔒 Profile Lock — Password lock for your Chrome profile

## What's in the folder
```
ProfileLock\
 ├─ extension\      ← load this folder in Chrome
 ├─ FolderLock.bat  ← run this to lock / unlock the folder
 ├─ FolderLock.ps1  ← the script FolderLock.bat runs
 ├─ ChromeProtect.bat ← turns off DevTools, Gemini, Guest mode (Chrome policy)
 ├─ ChromeProtect.ps1 ← the script ChromeProtect.bat runs
 ├─ store\          ← files for the Chrome Web Store
 └─ README.md
```

There are **two separate passwords**:
| Password | What it does | Where you set it |
|---|---|---|
| **Profile password** | Unlocks your Chrome profile | Lock page, the first time the extension starts |
| **Folder password** | Unlocks the `C:\ProfileLock` folder so you can edit or delete it | `FolderLock.bat`, the first time you lock the folder |

You may use the same password for both, but write them down somewhere safe. The folder password **cannot be recovered**;
the profile password can be reset only if you turned on a recovery option (Settings → *Unlocking*).

## Building the Web Store package
Zip the **contents** of `extension\` (so `manifest.json` is at the top of the zip), for example in PowerShell:
```powershell
Compress-Archive -Path extension\* -DestinationPath profile-lock.zip
```

## Setup (one time)
1. Extract the zip and move the whole `ProfileLock` folder to **`C:\ProfileLock`**.
   Keeping it at the root of `C:` means nobody can move or rename the folder that contains it.
2. Open Chrome **in the profile you want to lock**.
3. Go to `chrome://extensions` and turn on **Developer mode** (top right).
4. Click **Load unpacked** and select `C:\ProfileLock\extension`.
5. A lock page opens. Set your **profile password** and click **Save & unlock**.
6. On `chrome://extensions`, click **Details** under *Profile Lock* and turn on **Allow in Incognito**.
   Without this, someone could open an Incognito window to get around the lock. Chrome can't show the lock page in
   Incognito, so locked Incognito tabs show a blocked page instead; unlock from a normal window.
7. *(Optional)* Pin the extension: click the puzzle-piece icon in the toolbar → pin *Profile Lock*.
8. Click the extension icon → **⚙ Settings** → choose your photo, type your name → **Save**,
   and pick your auto-lock settings.
9. Run **`ChromeProtect.bat`** → **Yes** → **1** (see *Chrome's own buttons* below).
10. Finally, lock the folder: open `C:\ProfileLock`, double-click **`FolderLock.bat`**, click **Yes** on the
    Windows prompt, press **1** (Lock), then set your **folder password**. The folder is now locked and hidden.

## Everyday use
| Task | How |
|---|---|
| Lock now | Extension icon → **Lock now**, or press `Alt+Shift+L` |
| Unlock | Type your profile password on any lock page. Tabs go back to where they were, normally with half-filled forms and the scroll position kept |
| Always locks | When the profile opens, and when all Chrome windows are closed |
| Lock when Windows is locked | Toggle in the extension popup (on by default). Also locks after the computer slept for more than 3 minutes |
| Lock after inactivity | Toggle in the popup, and set the time: 1–1440 minutes (default 10) |
| Pause auto-lock | Popup → *Pause auto-lock*: 30 minutes, 1 or 2 hours. Holds the inactivity, minimize and leave locks; a Windows lock still locks |
| Don't lock during a video or call | ⚙ Settings → *Auto-lock* (off by default): waits until no tab is playing sound |
| Lock when Chrome is minimized | ⚙ Settings → *Auto-lock* (off by default) |
| Lock when you leave Chrome | ⚙ Settings → *Auto-lock* (off by default): locks 10 seconds after you switch to another app or Chrome profile |
| **Panic mode** | `Ctrl+Shift+X` or the red **Panic** button in the popup: locks, stops all sound, minimizes Chrome and shows only a clock with a neutral text (*Session paused*, *System maintenance*, *Meeting notes* or your own) and an optional message. Click **Resume session** or press any key to get the password box |
| Unlock with fingerprint, face or PIN | ⚙ Settings → *Unlocking* (needs Windows Hello or Touch ID). The prompt opens by itself when you come back to the lock page |
| Change profile password | ⚙ Settings → *Unlocking* (only while unlocked) |
| Recovery question | ⚙ Settings → *Unlocking*. Then **Forgot password?** appears on the lock page |
| Password hint | ⚙ Settings → *Unlocking*: shown on the lock page after 3 wrong attempts |
| Reset after a wait | ⚙ Settings → *Unlocking* (off by default): ask for a reset on the lock page, then set a new password after 1, 2, 3 or 7 days. Any unlock cancels it |
| Cover the whole screen while locked | ⚙ Settings → *Protection* → *Full screen while locked* (off by default) |
| Close a locked profile | **Close this profile** on the lock page closes its windows without unlocking |
| Lock single sites | **+ Lock this site** in the popup, or ⚙ Settings → *Locked sites*: they ask for the password even while the profile is unlocked, and stay open until the next lock, or until the last tab of the site is closed if you turn that on |
| Change the shortcuts | `chrome://extensions/shortcuts` |
| See wrong attempts | Shown with their times right after you unlock (one or two typing mistakes of your own are not). A red number also appears on the toolbar icon; details and a CSV download in ⚙ Settings → *Activity* |
| Name, photo & theme of the lock page | ⚙ Settings → *Lock screen* |
| Language | **English / বাংলা** switch at the top of the popup or lock page (default English) |

While the profile is locked, the lock screen opens in **its own window without a toolbar**, and every other Chrome window
is minimized; one that is brought back goes behind the lock again within about a second. So the toolbar icon, and
*Remove from Chrome* in its right-click menu, can't be used until the password is entered. Every tab, `chrome://extensions`
and `chrome://settings` also show the lock page. While the profile is **unlocked**, Chrome lets anyone remove an extension;
see the next section. After 5 wrong passwords, unlocking is blocked for 1 minute,
then 5, then 15 minutes if the wrong passwords go on.

## Stop anyone from removing Profile Lock, even while unlocked
No extension can block its own removal, or ask for a password after someone clicks *Remove*. Only a Chrome policy can, and on a normal Windows PC Chrome accepts that policy
only for extensions from the Chrome Web Store, not for a folder loaded with *Load unpacked*. So:

1. Run `ChromeProtect.bat` → **Yes** → **2** → **Enter**, and choose a password for removing it. This uses
   [Profile Lock from the Chrome Web Store](https://chromewebstore.google.com/detail/profile-lock/ccedpgfncbiifdledkbmpnnomjjpoekj).
2. If you loaded Profile Lock from a folder, remove that copy from `chrome://extensions`.
3. Restart Chrome. If you used the folder copy before, set your password again (the store version has its own settings).

*Remove* and the on/off switch are then blocked, and ⚙ Settings → *Protection* → *Block removal completely* shows **On**.
To remove Profile Lock later, run `ChromeProtect.bat` → **3** and enter that password (or the folder password, if you had
one first).
The policy installs Profile Lock in every Chrome profile on the computer, so each one asks for its own password.

## Chrome's own buttons (DevTools, Gemini, Guest mode)
An extension cannot control Chrome's own buttons. **DevTools is the biggest risk**: on the lock page it runs
with the extension's own rights, so someone could unlock the profile or remove the extension from it.
`ChromeProtect.bat` turns these off with official Chrome policies (needs admin):

| Option | What it does |
|---|---|
| **1** | DevTools off everywhere, Gemini in Chrome off, Guest mode off, adding new profiles off, optionally Incognito off |
| **2** | Force-installs Profile Lock from the Chrome Web Store (it can no longer be removed or turned off from Chrome) and turns DevTools back on for websites — it stays blocked only on Profile Lock's own pages |
| **3** | Removes everything this script set (asks for the password chosen with option 2, or the folder password) |

Notes: these policies apply to **all Chrome profiles on this computer**, and Chrome will show
*"Managed by your organization"*. Restart Chrome or click *Reload policies* in `chrome://policy` after changing them.
Other extensions' toolbar buttons are handled by the extension itself: Settings → *Turn off other extensions while locked*.

## Updating or removing the extension
The folder is hidden. Type `C:\ProfileLock` into the File Explorer address bar to open it.

1. Double-click `FolderLock.bat` → **Yes** → **1 (Unlock)** → enter your folder password.
2. Replace the files in `extension\` (to update) or delete the folder (to remove).
3. To update: go to `chrome://extensions` and click **Reload** on *Profile Lock*. Your passwords and settings are kept.
4. Run `FolderLock.bat` again and press **1** to lock the folder again.

While locked, the folder is owned by Administrators and normal users can only read it. Nobody — not even an
admin — can delete, rename, move or edit it until it is unlocked. Unlocking needs **admin permission + the folder password**.

## Forgot your profile password?
If you set a recovery question, click **Forgot password?** on the lock page, answer it and choose a new password.

Otherwise: unlock the folder (see above), then rename or delete `C:\ProfileLock\extension` and restart Chrome.
Chrome can no longer load the extension, so the profile opens unlocked. Remove *Profile Lock* from
`chrome://extensions`, then install it again and set a new password. If your other extensions are still turned off,
turn them back on there too.

## ⚠️ Limits — please read
- Anyone who knows the answer to your recovery question, or can use Windows Hello / Touch ID on your computer account,
  can unlock the profile. With *Reset after a wait*, so can anyone who keeps the computer that long or changes its clock.
  All three are off until you turn them on.
- This stops family members, coworkers and other casual users. It is **not** unbreakable: someone experienced can
  get around it with a Windows admin account, another Chrome profile / Guest mode, or by editing Chrome's data folder.
- Even when it can't be removed, starting Chrome with the `--disable-extensions` option can run it without Profile Lock.
  Against someone who knows that, only a password on your Windows account really helps, together with Windows device
  encryption or BitLocker, which protects the files on the disk.
- When a minimized window is brought back while locked, its bookmarks bar and address bar can be seen for up to about a
  second. Its tabs only show the lock page.
- For the folder: anyone with Windows **admin** rights who knows the `icacls` / `takeown` commands can unlock it
  without the password.
- For the strongest protection: give other people their own **Standard (non-admin) Windows account**, and put a
  password on your own Windows account.
- Chrome may sometimes show a *"Disable developer mode extensions"* message. Close it or click **Cancel** — do **not**
  click *Disable*.
