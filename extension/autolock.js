// Shared auto-lock controls (used by popup.html and options.html).
// Needs: #screenLock, #idleOn, #autoMin, #idleBox, .chip[data-m]; calls onSaved(text, ok).
function initAutoLock(st, onSaved) {
  const $ = (id) => document.getElementById(id);
  function render(s) {
    $('screenLock').checked = s.lockOnScreenLock;
    $('idleOn').checked = s.autoLockEnabled;
    $('autoMin').value = s.autoLockMin;
    $('idleBox').classList.toggle('off', !s.autoLockEnabled);
    $('autoMin').disabled = !s.autoLockEnabled;
    document.querySelectorAll('.chip[data-m]').forEach((b) => b.classList.toggle('active', +b.dataset.m === s.autoLockMin));
  }
  async function save() {
    const r = await chrome.runtime.sendMessage({
      type: 'saveSettings',
      lockOnScreenLock: $('screenLock').checked,
      autoLockEnabled: $('idleOn').checked,
      autoLockMin: $('autoMin').value,
    });
    if (!r.ok) return onSaved(t(r.error || 'errSave'), false);
    render(r);
    onSaved(t('savedShort'), true);
  }
  $('screenLock').onchange = save;
  $('idleOn').onchange = save;
  $('autoMin').onchange = save;
  document.querySelectorAll('.chip[data-m]').forEach((b) => (b.onclick = () => { $('autoMin').value = b.dataset.m; save(); }));
  render(st);
}

function renderAvatarInto(el, name, photo) {
  el.innerHTML = '';
  el.classList.remove('initials');
  if (photo) { const img = document.createElement('img'); img.src = photo; img.alt = ''; el.appendChild(img); }
  else if ((name || '').trim()) { el.textContent = initials(name); el.classList.add('initials'); }
  else { const img = document.createElement('img'); img.src = 'icons/icon48.png'; img.alt = ''; img.className = 'fallback'; el.appendChild(img); }
}
