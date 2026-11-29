import { scrollBehavior } from '../../assets/js/scroll-motion.js';

export function createBookOutline(content, routeForAnchor) {
  const title = content.querySelector('h1, h2, h3, h4');
  const entries = [...content.querySelectorAll('h2, h3, h4')].flatMap((heading, index) => {
    const label = heading.textContent.trim();
    if (heading === title || !label || label === '目录') return [];
    let anchor = heading.id || heading.querySelector('a[id]')?.id;
    if (!anchor) {
      anchor = 'outline-heading-' + (index + 1);
      while (document.getElementById(anchor)) anchor += '-';
      heading.id = anchor;
    }
    heading.classList.add('book-outline-target');
    return [{ heading, label, anchor, level: Number(heading.tagName.slice(1)) }];
  });
  if (!entries.length) return null;

  const outline = document.createElement('aside');
  outline.className = 'book-outline';
  const details = document.createElement('details');
  const summary = document.createElement('summary');
  summary.textContent = '本页大纲';
  const caption = document.createElement('div');
  caption.className = 'book-outline-caption';
  caption.textContent = summary.textContent;
  caption.setAttribute('aria-hidden', 'true');
  const nav = document.createElement('nav');
  nav.setAttribute('aria-label', '本页大纲');
  const list = document.createElement('ul');
  nav.append(list);
  details.append(summary, caption, nav);
  outline.append(details);

  const wide = matchMedia('(min-width: 980px)');
  details.open = wide.matches;
  const firstLevel = Math.min(...entries.map(entry => entry.level));
  for (const entry of entries) {
    const item = document.createElement('li');
    item.style.setProperty('--outline-depth', entry.level - firstLevel);
    const link = document.createElement('a');
    link.href = routeForAnchor(entry.anchor);
    link.textContent = entry.label;
    link.addEventListener('click', event => {
      if (event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      if (!wide.matches) details.open = false;
      if (location.href !== link.href) history.pushState(null, '', link.href);
      entry.heading.tabIndex = -1;
      entry.heading.focus({ preventScroll: true });
      entry.heading.scrollIntoView({ behavior: scrollBehavior(true) });
    });
    entry.link = link;
    item.append(link);
    list.append(item);
  }

  let active;
  let frame = 0;
  function update() {
    frame = 0;
    let next = entries[0];
    for (const entry of entries) {
      if (entry.heading.getBoundingClientRect().top > 96) break;
      next = entry;
    }
    if (active === next) return;
    active?.link.removeAttribute('aria-current');
    next.link.setAttribute('aria-current', 'location');
    active = next;

    if (wide.matches) {
      const bounds = nav.getBoundingClientRect();
      const linkBounds = next.link.getBoundingClientRect();
      if (linkBounds.top < bounds.top) nav.scrollTop -= bounds.top - linkBounds.top;
      else if (linkBounds.bottom > bounds.bottom) nav.scrollTop += linkBounds.bottom - bounds.bottom;
    }
  }

  function queueUpdate() {
    if (!frame) frame = requestAnimationFrame(update);
  }

  const lifetime = new AbortController();
  const options = { signal: lifetime.signal };
  wide.addEventListener('change', () => {
    details.open = wide.matches;
    queueUpdate();
  }, options);
  window.addEventListener('scroll', queueUpdate, { ...options, passive: true });
  window.addEventListener('resize', queueUpdate, options);
  content.addEventListener('load', queueUpdate, { ...options, capture: true });
  document.addEventListener('page:leave', () => {
    lifetime.abort();
    cancelAnimationFrame(frame);
  }, { ...options, once: true });
  queueUpdate();
  return outline;
}
