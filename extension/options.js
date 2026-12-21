const $ = (id) => document.getElementById(id);
const send = (m) => chrome.runtime.sendMessage(m);
let photo = '';
let toastTimer;

function toast(text, ok) {
  if (!text) return;
  const el = $('toast');
  el.textContent = text; el.className = 'toast show ' + (ok ? 'ok' : 'err');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => (el.className = 'toast'), 2600);
}

function renderAvatar() {
  renderAvatarInto($('avatar'), $('name').value, photo);
  $('removePhoto').hidden = !photo;
}

// Crop to a square and shrink to 256×256 so it stays small
function loadPhoto(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const size = 256, side = Math.min(img.width, img.height);
      const c = document.createElement('canvas'); c.width = c.height = size;
      c.getContext('2d').drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
      URL.revokeObjectURL(img.src);
      resolve(c.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}

(async () => {
  const st = await send({ type: 'status' });
  setLang(st.lang);
  $('name').value = st.profileName || '';
  photo = st.profilePhoto || '';
  $('otherExt').checked = st.blockOtherExt;
  renderAvatar();
  initAutoLock(st, toast);
})();

initLangSwitch();
$('name').oninput = renderAvatar;
$('file').onchange = async () => {
  const f = $('file').files[0];
  if (!f) return;
  try { photo = await loadPhoto(f); renderAvatar(); }
  catch { toast(t('errPhoto'), false); }
  $('file').value = '';
};
$('removePhoto').onclick = () => { photo = ''; renderAvatar(); };
$('saveProfile').onclick = async () => {
  const r = await send({ type: 'saveProfile', name: $('name').value, photo: photo || null });
  toast(r.ok ? t('profileSaved') : t(r.error || 'errSave'), r.ok);
};
$('otherExt').onchange = async () => {
  const r = await send({ type: 'setBlockOtherExt', value: $('otherExt').checked });
  toast(r.ok ? t('savedShort') : t(r.error || 'errSave'), r.ok);
};
$('changePw').onclick = async () => {
  const r = await send({ type: 'changePassword', oldPassword: $('oldPw').value, newPassword: $('newPw').value });
  toast(r.ok ? t('pwChanged') : t(r.error), r.ok);
  if (r.ok) { $('oldPw').value = ''; $('newPw').value = ''; }
};
