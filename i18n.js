'use strict';
// The page is written in Chinese. This swaps its text for English or Greek in place and
// keeps each Chinese original, so switching never loses budget figures or ticked items.
const languages = {
  'zh-Hant': { code: '中文' },
  en: { code: 'EN', column: 1, locale: 'en-GB' },
  el: { code: 'ΕΛ', column: 2, locale: 'el-GR' }
};
const phrases = new Map(translations.map(row => [row[0], row]));
const translatedAttributes = ['aria-label', 'alt'];
const langButton = document.getElementById('lang-button');
const langMenu = document.getElementById('lang-menu');
const langOptions = [...langMenu.children];
let language = 'zh-Hant';

const formatDate = (month, day, options) =>
  new Intl.DateTimeFormat(languages[language].locale, { ...options, timeZone: 'UTC' }).format(Date.UTC(2027, month - 1, day));
const shortDate = { weekday: 'short', day: 'numeric', month: 'short' };
const pick = (en, el) => language === 'en' ? en : el;

// Sentences assembled by the scripts, with numbers or names inside them.
const patterns = [
  [/^再 (\d+) 天出發$/, n => pick(`${n} ${n === '1' ? 'day' : 'days'} to go`, n === '1' ? 'Μένει 1 ημέρα' : `Μένουν ${n} ημέρες`)],
  [/^今天是第 (\d+) 天$/, n => pick(`Today is day ${n}`, `Σήμερα: ημέρα ${n}`)],
  [/^第 (\d+) 天$/, n => pick(`Day ${n}`, `Ημέρα ${n}`)],
  [/^第 (\d+) 天，(\d+) 月 (\d+) 日$/, (n, month, day) => `${pick('Day', 'Ημέρα')} ${n}, ${formatDate(month, day, { day: 'numeric', month: 'long' })}`],
  [/^(\d+)\/(\d+)（.）$/, (month, day) => formatDate(month, day, shortDate)],
  // 26 September 2027 is a Sunday.
  [/^([日一二三四五六])$/, name => formatDate(9, 26 + '日一二三四五六'.indexOf(name), { weekday: 'short' })],
  [/^顯示 (\d+) 天行程$/, n => pick(`Showing ${n} days`, `Εμφανίζονται ${n} ημέρες`)],
  [/^已準備好 (\d+) \/ (\d+) 項(（.+）)?$/, (done, total, unsaved) => pick(`${done} of ${total} ready`, `Έτοιμα ${done} από ${total}`) +
    (unsaved ? pick(' (this browser cannot save them)', ' (δεν αποθηκεύονται σε αυτόν τον browser)') : '')],
  [/^看(.+)的行程$/, place => `${pick('See the days in', 'Δείτε τις ημέρες:')} ${translate(place)}`],
  [/^放大照片：(.+)$/, title => `${pick('Enlarge photo:', 'Μεγέθυνση φωτογραφίας:')} ${translate(title)}`],
  [/^(.+)的照片來源與授權$/, title => `${pick('Photo source and licence:', 'Πηγή και άδεια φωτογραφίας:')} ${translate(title)}`]
];

function translate(text) {
  const { column } = languages[language];
  const source = text.trim();
  if (!column || !source) return text;
  let result = phrases.get(source)?.[column];
  if (!result) {
    for (const [pattern, build] of patterns) {
      const match = source.match(pattern);
      if (match) { result = build(...match.slice(1)); break; }
    }
  }
  return result ? text.replace(source, () => result) : text;
}

// Remember the Chinese behind each translated value. A value we did not write is new Chinese.
const memory = new WeakMap();
function localized(owner, key, value) {
  if (!memory.has(owner)) memory.set(owner, {});
  const slots = memory.get(owner);
  if (slots[key]?.shown !== value) slots[key] = { source: value };
  return slots[key].shown = translate(slots[key].source);
}

function localizeText(node) {
  let shown = localized(node, 'text', node.data);
  if (language !== 'zh-Hant' && node.nextSibling?.nodeName === 'BR' && !/\s$/.test(shown)) {
    shown += ' '; // Phones hide some line breaks, which would join two words.
    memory.get(node).text.shown = shown;
  }
  if (node.data !== shown) node.data = shown;
}

function localizeAttributes(element) {
  translatedAttributes.forEach(name => {
    const value = element.getAttribute(name);
    if (!value) return;
    const shown = localized(element, name, value);
    if (shown !== value) element.setAttribute(name, shown);
  });
}

const skipped = 'script, style, .lang';
function localize(root) {
  if (root.nodeType === Node.TEXT_NODE) {
    if (!root.parentElement?.closest(skipped)) localizeText(root);
    return;
  }
  if (root.nodeType !== Node.ELEMENT_NODE || root.closest(skipped)) return;
  localizeAttributes(root);
  root.childNodes.forEach(localize);
}

function setLanguage(next) {
  language = next;
  document.documentElement.lang = next;
  langOptions.forEach(option => option.setAttribute('aria-checked', String(option.dataset.lang === next)));
  document.getElementById('lang-code').textContent = languages[next].code;
  localize(document.documentElement);
  const description = document.querySelector('meta[name=description]');
  description.content = localized(description, 'content', description.content);
}

// Text changes length between languages, which reflows the page. Keep what the reader
// was looking at in the same spot, including after the Greek font arrives.
function keepInPlace(change) {
  const header = document.querySelector('header').getBoundingClientRect().bottom;
  // The highest block that starts on screen, in whichever column or card is in view.
  let anchor, best = Infinity;
  for (const element of document.querySelectorAll('main :is(h1, h2, h3, p, li, figure, article, .day, label)')) {
    const box = element.getBoundingClientRect();
    if (box.height && box.top >= header - 1 && box.top < best && box.left < innerWidth && box.right > 0) {
      anchor = element;
      best = box.top;
    }
  }
  const before = anchor?.getBoundingClientRect().top;
  change();
  if (!anchor || scrollY === 0) return;
  const restore = () => scrollBy({ top: anchor.getBoundingClientRect().top - before, behavior: 'instant' });
  restore();
  document.fonts.ready.then(restore);
}

function chooseLanguage(next) {
  keepInPlace(() => setLanguage(next));
  try { localStorage.setItem('greece-lang', language); } catch {}
  // A ?lang= link only sets the starting language; the reader's own choice replaces it.
  const url = new URL(location.href);
  if (url.searchParams.has('lang')) {
    url.searchParams.delete('lang');
    history.replaceState(null, '', url);
  }
}

function toggleLangMenu(open) {
  langMenu.hidden = !open;
  langButton.setAttribute('aria-expanded', String(open));
  if (open) langOptions.find(option => option.dataset.lang === language).focus({ preventScroll: true });
}

langButton.addEventListener('click', () => toggleLangMenu(langMenu.hidden));
langButton.addEventListener('keydown', event => {
  if (event.key !== 'ArrowDown') return;
  event.preventDefault();
  toggleLangMenu(true);
});
langMenu.addEventListener('click', event => {
  const option = event.target.closest('[data-lang]');
  if (!option) return;
  chooseLanguage(option.dataset.lang);
  toggleLangMenu(false);
  langButton.focus({ preventScroll: true });
});
langMenu.addEventListener('keydown', event => {
  const at = langOptions.indexOf(document.activeElement);
  const target = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: -1 }[event.key];
  if (target !== undefined) {
    event.preventDefault();
    langOptions.at(target % langOptions.length).focus();
  } else if (event.key === 'Escape') {
    toggleLangMenu(false);
    langButton.focus({ preventScroll: true });
  } else if (event.key === 'Tab') toggleLangMenu(false);
});
document.addEventListener('pointerdown', event => {
  if (!langMenu.hidden && !event.target.closest('.lang')) toggleLangMenu(false);
});

new MutationObserver(records => records.forEach(record => {
  if (record.type === 'attributes') {
    if (!record.target.closest(skipped)) localizeAttributes(record.target);
  } else record.addedNodes.forEach(localize);
})).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: translatedAttributes });

let preferred = new URLSearchParams(location.search).get('lang');
try { preferred ||= localStorage.getItem('greece-lang'); } catch {}
setLanguage(Object.hasOwn(languages, preferred ?? '') ? preferred : 'zh-Hant');
