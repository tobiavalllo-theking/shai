const navToggle = document.querySelector('.nav-toggle');
const siteNav = document.querySelector('#site-nav');

function closeNavigation() {
  navToggle?.setAttribute('aria-expanded', 'false');
  navToggle?.setAttribute('aria-label', 'Apri il menu');
  siteNav?.classList.remove('is-open');
}

navToggle?.addEventListener('click', () => {
  const isOpen = navToggle.getAttribute('aria-expanded') === 'true';
  navToggle.setAttribute('aria-expanded', String(!isOpen));
  navToggle.setAttribute('aria-label', isOpen ? 'Apri il menu' : 'Chiudi il menu');
  siteNav?.classList.toggle('is-open', !isOpen);
});

siteNav?.querySelectorAll('a').forEach((link) => {
  link.addEventListener('click', closeNavigation);
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') closeNavigation();
});

const interestForm = document.querySelector('#interest-form');
const formStatus = document.querySelector('#form-status');

interestForm?.addEventListener('submit', (event) => {
  event.preventDefault();
  const data = new FormData(interestForm);
  const value = (name) => String(data.get(name) || '').trim();
  const subject = 'Interesse per l’anteprima S.H.A.I.';
  const body = [
    `Nome: ${value('nome')}`,
    `Cognome: ${value('cognome')}`,
    `Email: ${value('email')}`,
    `Dispositivo: ${value('dispositivo')}`,
    '',
    'Cosa migliorerei:',
    value('miglioramenti') || 'Nessun suggerimento.'
  ].join('\n');

  window.location.href = `mailto:shai_education@icloud.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  if (formStatus) {
    formStatus.textContent = 'Email preparata: controlla la tua app di posta per completarne l’invio.';
    formStatus.className = 'form-status success';
  }
});

const year = document.querySelector('#year');
if (year) year.textContent = new Date().getFullYear();
