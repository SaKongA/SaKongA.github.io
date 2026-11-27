export function renderPost(container, post) {
  const article = container.querySelector('.post');
  if (!post) {
    article.innerHTML = '<h1 class="page-title">文章不存在</h1>';
    document.title = '文章不存在 · KaysonLab';
    return;
  }

  article.querySelector('h1').textContent = post.title;
  const date = article.querySelector('time');
  date.dateTime = post.date;
  date.textContent = post.date;
  const content = article.querySelector('.post-content');
  content.innerHTML = post.html;
  enhanceTables(content);
  enhanceCodeBlocks(content);
  document.title = `${post.title} · KaysonLab`;
}

export function enhanceTables(content) {
  for (const table of content.querySelectorAll('table')) {
    if (table.parentElement.classList.contains('content-table')) continue;
    const wrapper = document.createElement('div');
    wrapper.className = 'content-table';
    table.before(wrapper);
    wrapper.append(table);
  }
}

export function enhanceCodeBlocks(content) {
  const updates = new Map();
  const observer = new ResizeObserver(entries => {
    for (const entry of entries) updates.get(entry.target)?.();
  });
  document.addEventListener('page:leave', () => observer.disconnect(), { once: true });

  for (const block of content.querySelectorAll('pre')) {
    const code = block.querySelector(':scope > code');
    block.tabIndex = 0;
    block.setAttribute('role', 'region');
    block.setAttribute('aria-label', '代码块，可横向滚动');
    const wrapper = document.createElement('div');
    wrapper.className = 'code-block';
    block.before(wrapper);
    wrapper.append(block);

    const track = document.createElement('div');
    track.className = 'code-scrollbar';
    track.setAttribute('aria-hidden', 'true');
    track.hidden = true;
    const thumb = document.createElement('div');
    thumb.className = 'code-scrollbar-thumb';
    track.append(thumb);
    wrapper.append(track);

    let range = 0;
    let thumbWidth = 0;
    let dragOffset = 0;
    let dragging = false;
    const update = () => {
      range = Math.max(0, block.scrollWidth - block.clientWidth);
      track.hidden = range === 0;
      if (track.hidden) return;
      const width = track.clientWidth;
      thumbWidth = Math.min(width, Math.max(32, width * block.clientWidth / block.scrollWidth));
      thumb.style.width = `${thumbWidth}px`;
      thumb.style.left = `${(width - thumbWidth) * Math.max(0, Math.min(block.scrollLeft, range)) / range}px`;
    };
    updates.set(wrapper, update);
    observer.observe(wrapper);
    block.addEventListener('scroll', update, { passive: true });
    block.classList.add('has-code-scrollbar');

    track.addEventListener('pointerdown', event => {
      if (event.button !== 0 || !range) return;
      dragOffset = event.target === thumb
        ? event.clientX - thumb.getBoundingClientRect().left
        : thumbWidth / 2;
      dragging = true;
      track.classList.add('is-dragging');
      track.setPointerCapture(event.pointerId);
      const available = track.clientWidth - thumbWidth;
      if (available > 0) {
        const position = (event.clientX - track.getBoundingClientRect().left - dragOffset) / available;
        block.scrollLeft = Math.max(0, Math.min(1, position)) * range;
      }
      event.preventDefault();
    });
    track.addEventListener('pointermove', event => {
      if (!dragging) return;
      const available = track.clientWidth - thumbWidth;
      if (available > 0) {
        const position = (event.clientX - track.getBoundingClientRect().left - dragOffset) / available;
        block.scrollLeft = Math.max(0, Math.min(1, position)) * range;
      }
    });
    const stopDragging = () => {
      dragging = false;
      track.classList.remove('is-dragging');
    };
    track.addEventListener('pointerup', stopDragging);
    track.addEventListener('pointercancel', stopDragging);
    track.addEventListener('lostpointercapture', stopDragging);

    const languageClass = code && Array.from(code.classList).find(name => name.startsWith('language-'));
    if (languageClass) {
      const language = document.createElement('span');
      language.className = 'code-language';
      language.textContent = languageClass.slice('language-'.length);
      wrapper.append(language);
    }

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'copy-code';
    button.setAttribute('aria-label', '复制代码');
    button.innerHTML = '<span class="copy-icon icon-copy" aria-hidden="true"></span><span class="copy-icon icon-check" aria-hidden="true"></span><span class="copy-icon icon-close" aria-hidden="true"></span><span class="copy-status" role="status"></span>';
    const status = button.querySelector('.copy-status');
    let resetTimer;
    button.addEventListener('click', async () => {
      clearTimeout(resetTimer);
      button.classList.remove('is-copied', 'is-failed');
      try {
        await navigator.clipboard.writeText((code || block).textContent);
        button.classList.add('is-copied');
        status.textContent = '已复制';
      } catch {
        button.classList.add('is-failed');
        status.textContent = '复制失败';
      }
      resetTimer = setTimeout(() => {
        button.classList.remove('is-copied', 'is-failed');
        status.textContent = '';
      }, 2000);
    });
    wrapper.append(button);
  }
  document.fonts.ready.then(() => {
    for (const [wrapper, update] of updates) {
      if (wrapper.isConnected) update();
    }
  });
}
