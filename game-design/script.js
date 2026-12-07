// Появление при прокрутке (С5): прячем только то, что ниже первого экрана, и только когда скрипт жив;
// первый экран — сразу, остальное — по наблюдателю, страховка — через 2 с показать всё
(() => {
  const vse = [...document.querySelectorAll('.reveal')];
  const pokazat = (el) => el.classList.add('in');
  vse.filter((el) => el.getBoundingClientRect().top < innerHeight).forEach(pokazat);
  if (!('IntersectionObserver' in window)) { vse.forEach(pokazat); return; }
  document.documentElement.classList.add('js');
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) if (entry.isIntersecting) { pokazat(entry.target); observer.unobserve(entry.target); }
  }, { threshold: 0.06, rootMargin: '0px 0px -12px 0px' });
  vse.filter((el) => !el.classList.contains('in')).forEach((el) => observer.observe(el));
  setTimeout(() => vse.forEach(pokazat), 2000);
})();
