const track = document.createElement('div');
track.className = 'overlay-scrollbar';
track.setAttribute('aria-hidden', 'true');
track.hidden = true;

const thumb = document.createElement('div');
thumb.className = 'overlay-scrollbar-thumb';
track.append(thumb);
document.body.append(track);

let thumbHeight = 0;
let scrollRange = 0;
let dragOffset = 0;
let dragging = false;

function updateScrollbar() {
  const viewportHeight = document.documentElement.clientHeight;
  const documentHeight = document.documentElement.scrollHeight;
  scrollRange = Math.max(0, documentHeight - viewportHeight);
  track.hidden = scrollRange === 0;
  if (track.hidden) return;

  const trackHeight = track.clientHeight;
  thumbHeight = Math.min(trackHeight, Math.max(32, trackHeight * viewportHeight / documentHeight));
  const available = trackHeight - thumbHeight;
  thumb.style.height = `${thumbHeight}px`;
  thumb.style.top = `${available * Math.max(0, Math.min(window.scrollY, scrollRange)) / scrollRange}px`;
}

track.addEventListener('pointerdown', event => {
  if (event.button !== 0 || !scrollRange) return;
  const rect = track.getBoundingClientRect();
  dragOffset = event.target === thumb
    ? event.clientY - thumb.getBoundingClientRect().top
    : thumbHeight / 2;
  dragging = true;
  track.classList.add('is-dragging');
  track.setPointerCapture(event.pointerId);
  const available = track.clientHeight - thumbHeight;
  if (available > 0) {
    window.scrollTo(0, Math.max(0, Math.min(1, (event.clientY - rect.top - dragOffset) / available)) * scrollRange);
  }
  event.preventDefault();
});

track.addEventListener('pointermove', event => {
  if (!dragging) return;
  const available = track.clientHeight - thumbHeight;
  if (available > 0) {
    const position = (event.clientY - track.getBoundingClientRect().top - dragOffset) / available;
    window.scrollTo(0, Math.max(0, Math.min(1, position)) * scrollRange);
  }
});

function stopDragging() {
  dragging = false;
  track.classList.remove('is-dragging');
}

track.addEventListener('pointerup', stopDragging);
track.addEventListener('pointercancel', stopDragging);
track.addEventListener('lostpointercapture', stopDragging);
window.addEventListener('scroll', updateScrollbar, { passive: true });
window.addEventListener('resize', updateScrollbar);
document.addEventListener('page:enter', updateScrollbar);
new ResizeObserver(updateScrollbar).observe(document.querySelector('.site'));
document.documentElement.classList.add('has-overlay-scrollbar');
updateScrollbar();
