'use strict';
// Phone app shell: tab screens, swipeable days and the departure countdown.
// Wider windows keep one long page; style.css decides which layout applies.
const phone = matchMedia('(max-width: 760px)');
// Each day has its own address, #day-1 to #day-19.
const dayFromHash = hash => { const match = /^#day-(\d+)$/.exec(hash); return match ? Number(match[1]) - 1 : -1; };
const screenOf = { '': 'home', '#': 'home', '#route': 'home', '#itinerary': 'days', '#transport': 'move', '#budget': 'money', '#checklist': 'pack' };
const screens = [...document.querySelectorAll('[data-screen]')];
const tabs = [...document.querySelectorAll('header nav a')];
const strip = document.getElementById('day-strip');
const dayCards = [...days.querySelectorAll('.day')];
const scrollMemory = {};
const motion = () => matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';
const tripStart = new Date(2027, 8, 24);
const now = new Date();
const daysUntil = Math.round((tripStart - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 864e5);
const onTrip = daysUntil <= 0 && -daysUntil < dayCards.length;
const linkedDay = dayFromHash(location.hash);
let currentDay = dayCards[linkedDay] ? linkedDay : onTrip ? -daysUntil : 0;
const screenFor = hash => dayCards[dayFromHash(hash)] ? 'days' : screenOf[hash] || 'home';
let currentScreen;

const countdown = document.getElementById('countdown');
if (daysUntil > 0) countdown.textContent = `再 ${daysUntil} 天出發`;
else if (onTrip) countdown.textContent = `今天是第 ${currentDay + 1} 天`;
countdown.hidden = !countdown.textContent;

const dayButtons = dayCards.map((card, index) => {
  const date = new Date(2027, 8, 24 + index);
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.category = card.dataset.category;
  button.innerHTML = `<small>${'日一二三四五六'[date.getDay()]}</small>${date.getDate()}`;
  button.setAttribute('aria-label', `第 ${index + 1} 天，${date.getMonth() + 1} 月 ${date.getDate()} 日`);
  button.addEventListener('click', () => goToDay(index));
  strip.append(button);
  return button;
});

function markDay(index, behavior = motion()) {
  currentDay = index;
  dayButtons.forEach((button, i) => i === index ? button.setAttribute('aria-current', 'date') : button.removeAttribute('aria-current'));
  const button = dayButtons[index];
  strip.scrollTo({ left: button.offsetLeft - (strip.clientWidth - button.offsetWidth) / 2, behavior });
  // Keep the address on the day in view, without a history entry for every swipe.
  if (currentScreen === 'days' && location.hash !== `#day-${index + 1}`) history.replaceState(null, '', `#day-${index + 1}`);
}

function goToDay(index, behavior = motion()) {
  if (dayCards[index].hidden) document.querySelector('[data-filter=all]').click();
  if (!phone.matches) {
    dayCards[index].scrollIntoView({ behavior });
    return;
  }
  // Neighbours slide; longer jumps cut straight there instead of racing past every card.
  if (Math.abs(index - currentDay) > 1) behavior = 'instant';
  markDay(index, behavior);
  const card = dayCards[index];
  days.scrollTo({ left: card.offsetLeft - (days.clientWidth - card.offsetWidth) / 2, behavior });
}

// Wait until a swipe settles, so a long jump does not flicker through every date.
let settle;
days.addEventListener('scroll', () => {
  clearTimeout(settle);
  settle = setTimeout(() => {
    if (!phone.matches || !days.clientWidth) return;
    const middle = days.scrollLeft + days.clientWidth / 2;
    const distance = card => Math.abs(card.offsetLeft + card.offsetWidth / 2 - middle);
    const nearest = dayCards.filter(card => !card.hidden).reduce((a, b) => distance(b) < distance(a) ? b : a);
    const index = dayCards.indexOf(nearest);
    if (index !== currentDay) markDay(index);
  }, 90);
}, { passive: true });

document.querySelectorAll('[data-filter]').forEach(button => button.addEventListener('click', () => {
  dayButtons.forEach((dayButton, i) => { dayButton.hidden = dayCards[i].hidden; });
  if (!phone.matches) return;
  button.scrollIntoView({ inline: 'center', block: 'nearest', behavior: motion() });
  goToDay(dayCards.findIndex(card => !card.hidden), 'instant');
}));

function showScreen(name) {
  const changed = name !== currentScreen;
  if (changed && currentScreen) scrollMemory[currentScreen] = scrollY;
  currentScreen = name;
  screens.forEach(section => section.classList.toggle('is-current', section.dataset.screen === name));
  tabs.forEach(tab => {
    if (phone.matches && screenOf[tab.hash] === name) tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
  });
  if (!phone.matches) return;
  // Return to where each tab was left; tapping the open tab goes to its top.
  scrollTo({ top: changed ? scrollMemory[name] || 0 : 0, behavior: changed ? 'instant' : motion() });
  if (name === 'days' && changed) goToDay(currentDay, 'instant');
}

document.addEventListener('click', event => {
  const link = event.target.closest('a[href^="#"]');
  if (!link || event.metaKey || event.ctrlKey || event.shiftKey) return;
  const hash = link.getAttribute('href');
  const day = dayFromHash(hash);
  if (!phone.matches && !dayCards[day]) return;
  event.preventDefault();
  if (hash !== (location.hash || '#')) history.pushState(null, '', hash);
  if (dayCards[day]) currentDay = day;
  if (phone.matches) showScreen(screenFor(hash));
  if (dayCards[day]) goToDay(day, phone.matches ? 'instant' : motion());
});
addEventListener('popstate', () => {
  const day = dayFromHash(location.hash);
  if (dayCards[day]) currentDay = day;
  showScreen(screenFor(location.hash));
  if (dayCards[day]) goToDay(day, 'instant');
});
phone.addEventListener('change', () => { currentScreen = undefined; showScreen(screenFor(location.hash)); });
let dayWidth = days.clientWidth;
addEventListener('resize', () => {
  if (phone.matches && currentScreen === 'days' && days.clientWidth !== dayWidth) goToDay(currentDay, 'instant');
  dayWidth = days.clientWidth;
});

// Share a day by its address, in the language the reader is using.
days.addEventListener('click', async event => {
  const button = event.target.closest('.share-day');
  if (!button) return;
  const index = Number(button.dataset.day);
  const url = new URL(`#day-${index + 1}`, location.href);
  if (typeof language === 'string' && language !== 'zh-Hant') url.searchParams.set('lang', language);
  else url.searchParams.delete('lang');
  const title = `${dayCards[index].querySelector('.day-no').textContent}: ${dayCards[index].querySelector('h3').textContent}`;
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ title, url: url.href }); } catch {}
    return;
  }
  try {
    await navigator.clipboard.writeText(url.href);
    button.textContent = '已複製連結';
    setTimeout(() => { button.textContent = '分享這天'; }, 2000);
  } catch {
    history.pushState(null, '', `#day-${index + 1}`); // Leave the address in the bar to copy by hand.
  }
});

markDay(currentDay, 'instant');
showScreen(screenFor(location.hash));
if (!phone.matches && dayCards[linkedDay]) goToDay(linkedDay, 'instant');
