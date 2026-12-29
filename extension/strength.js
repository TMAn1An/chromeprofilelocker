// Password strength bar: <div class="strength" data-for="inputId"><i></i></div>, filled as the user types.
function passwordStrength(pw) {
  if (!pw) return 0;
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^a-zA-Z\d]/].filter((re) => re.test(pw)).length;
  const variety = new Set(pw).size;
  if (pw.length < 6 || variety < 4 || /^(.)\1+$|^(0?123456|abcdef|qwerty|password)/i.test(pw)) return 1;
  if (pw.length < 8 || (kinds < 2 && pw.length < 14)) return 2;
  return pw.length >= 12 || kinds >= 3 ? 4 : 3;
}

function initStrength() {
  document.querySelectorAll('.strength').forEach((bar) => {
    const input = document.getElementById(bar.dataset.for);
    const update = () => {
      const level = passwordStrength(input.value);
      bar.dataset.level = level;
      bar.title = level ? t('strength' + level) : '';
    };
    input.addEventListener('input', update);
    input.form?.addEventListener('reset', () => setTimeout(update));
    update();
  });
}
