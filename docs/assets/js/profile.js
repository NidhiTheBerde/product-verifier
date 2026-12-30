/* Skin profile form: load, validate, persist.
 *
 * The profile lives in localStorage only. There is no account and no server —
 * which also means a cleared browser loses it, so nothing here is treated as
 * durable storage.
 */

const STORAGE_KEY = 'skinmatch.profile.v1';

function readProfile() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (_) {
    return null; // private mode, blocked site data, or corrupt JSON
  }
}

function writeProfile(profile) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
    return true;
  } catch (_) {
    return false;
  }
}

function collect(form) {
  const fd = new FormData(form);
  return {
    skinType: fd.get('skinType') || '',
    concerns: fd.getAll('concerns'),
    sensitivities: fd.getAll('sensitivities'),
    currentActives: fd.getAll('currentActives'),
    usesSunscreen: fd.get('usesSunscreen') || '',
    acneProne: fd.get('acneProne') !== null,
    fungalAcne: fd.get('fungalAcne') !== null,
    eczema: fd.get('eczema') !== null,
    pregnant: fd.get('pregnant') !== null,
    savedAt: new Date().toISOString(),
  };
}

function restore(form, profile) {
  if (!profile) return;

  const setRadio = (name, value) => {
    const el = form.querySelector(`input[name="${name}"][value="${value}"]`);
    if (el) el.checked = true;
  };
  const setBoxes = (name, values) => {
    (values || []).forEach((v) => {
      const el = form.querySelector(`input[name="${name}"][value="${v}"]`);
      if (el) el.checked = true;
    });
  };
  const setFlag = (name, on) => {
    const el = form.querySelector(`input[name="${name}"]`);
    if (el) el.checked = !!on;
  };

  setRadio('skinType', profile.skinType);
  setRadio('usesSunscreen', profile.usesSunscreen);
  setBoxes('concerns', profile.concerns);
  setBoxes('sensitivities', profile.sensitivities);
  setBoxes('currentActives', profile.currentActives);
  ['acneProne', 'fungalAcne', 'eczema', 'pregnant'].forEach((k) => setFlag(k, profile[k]));
}

/* An eczema tick implies fragrance and allergen caution even when the user did
 * not tick those boxes, so fold it in rather than leaving it inert. */
function deriveSensitivities(profile) {
  const derived = new Set(profile.sensitivities);
  if (profile.eczema) {
    derived.add('fragrance');
    derived.add('essentialOils');
  }
  return { ...profile, sensitivities: [...derived] };
}

document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('profile-form');
  if (!form) return;

  const errorBox = document.getElementById('form-error');
  const savedNote = document.getElementById('saved-note');

  restore(form, readProfile());

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const profile = collect(form);

    const missing = [];
    if (!profile.skinType) missing.push('how your skin behaves (question 1)');
    if (!profile.usesSunscreen) missing.push('how often you wear sunscreen (question 6)');

    if (missing.length) {
      errorBox.textContent = `Still need ${missing.join(' and ')}.`;
      errorBox.hidden = false;
      const firstBad = form.querySelector(
        !profile.skinType ? 'input[name="skinType"]' : 'input[name="usesSunscreen"]'
      );
      firstBad?.closest('fieldset')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    errorBox.hidden = true;

    if (!writeProfile(deriveSensitivities(profile))) {
      errorBox.textContent =
        "Couldn't save to this browser's storage — it may be blocked or in private mode. " +
        'You can still run a check, but your answers will not be remembered.';
      errorBox.hidden = false;
      return;
    }

    window.location.href = 'verify.html';
  });

  document.getElementById('reset-btn')?.addEventListener('click', () => {
    form.reset();
    try { localStorage.removeItem(STORAGE_KEY); } catch (_) { /* nothing to clear */ }
    errorBox.hidden = true;
    savedNote.textContent = 'Cleared.';
    savedNote.hidden = false;
    setTimeout(() => { savedNote.hidden = true; }, 2500);
  });
});
