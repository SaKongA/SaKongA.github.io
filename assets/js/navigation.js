import { scrollBehavior } from './scroll-motion.js';

const content = document.querySelector('#content');
let pageStyle = document.querySelector('#page-style');
const navigation = document.querySelectorAll('.site-nav a');
const visitorStats = document.querySelector('#visitor-stats');
const site = document.querySelector('.site');
const pages = new Set(['articles', 'books', 'about']);
let currentRequest;
let directoryScrollURL;

function scrollToAnchor(anchor, animate) {
  const behavior = scrollBehavior(animate);
  const target = anchor && document.getElementById(anchor);
  if (target) target.scrollIntoView({ behavior });
  else window.scrollTo({ top: 0, left: 0, behavior });
}

function escape(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
}

async function load(url, signal) {
  const response = await fetch(url, { signal });
  if (!response.ok) {
    if (url === './books.json' && response.status === 404) {
      throw new Error('书籍数据尚未生成，请重新启动本地预览服务。');
    }
    throw new Error('加载失败');
  }
  return response;
}

function prepareStylesheet(page, signal) {
  const url = new URL(`./pages/${page}/style.css`, document.baseURI).href;
  if (pageStyle.href === url && pageStyle.sheet) return Promise.resolve(null);

  return new Promise((resolve, reject) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = url;
    link.media = 'not all';

    const abort = () => {
      link.remove();
      reject(new DOMException('加载已取消', 'AbortError'));
    };
    signal.addEventListener('abort', abort, { once: true });
    link.onload = () => resolve({ link, abort });
    link.onerror = () => {
      signal.removeEventListener('abort', abort);
      link.remove();
      reject(new Error('页面样式加载失败'));
    };
    document.head.append(link);
  });
}

async function render() {
  if (currentRequest) currentRequest.abort();
  const controller = new AbortController();
  currentRequest = controller;
  const animateDirectoryJump = location.href === directoryScrollURL;
  directoryScrollURL = undefined;

  const [routePath, query = ''] = location.hash.slice(2).split('?');
  const route = routePath.split('/');
  const section = pages.has(route[0]) ? route[0] : 'articles';
  const page = route[1] && (section === 'articles' || section === 'books') ? 'reading' : section;

  try {
    const [html, posts, stylesheet, pageModule, books, bookModule] = await Promise.all([
      load(`./pages/${page}/index.html`, controller.signal).then(response => response.text()),
      section === 'articles'
        ? load('./posts.json', controller.signal).then(response => response.json())
        : Promise.resolve([]),
      prepareStylesheet(page, controller.signal),
      import(new URL(`../../pages/${page}/script.js`, import.meta.url)),
      section === 'books'
        ? load('./books.json', controller.signal).then(response => response.json())
        : Promise.resolve([]),
      section === 'books' && page === 'reading'
        ? import(new URL('../../pages/books/script.js', import.meta.url))
        : Promise.resolve(null)
    ]);

    let book;
    let filename;
    let chapter;
    let anchor = new URLSearchParams(query).get('anchor');
    if (section === 'books' && route[1]) {
      book = books.find(item => item.id === decodeURIComponent(route[1]));
      filename = route[2] ? decodeURIComponent(route[2]) : 'index.md';
      if (book?.aliases && Object.hasOwn(book.aliases, filename)) {
        const alias = book.aliases[filename];
        filename = alias.file;
        anchor ||= alias.anchor;
      }
      if (book && book.chapters.includes(filename)) {
        chapter = await load(`./book-data/${encodeURIComponent(book.id)}/${encodeURIComponent(filename)}.json`, controller.signal)
          .then(response => response.json());
      }
    }

    if (controller.signal.aborted) return;
    document.dispatchEvent(new Event('page:leave'));
    visitorStats.hidden = true;
    site.append(visitorStats);
    if (stylesheet) {
      controller.signal.removeEventListener('abort', stylesheet.abort);
      pageStyle.remove();
      pageStyle = stylesheet.link;
      pageStyle.id = 'page-style';
      pageStyle.media = 'all';
    }
    content.innerHTML = html;
    document.title = `${{ articles: '文章', books: '书籍', about: '关于' }[section]} · KaysonLab`;
    navigation.forEach(link => {
      if (link.dataset.page === section) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });

    if (page === 'articles') {
      const list = document.querySelector('#article-list');
      if (posts.length) {
        list.innerHTML = `<ul class="article-list">${posts.map(item => `<li><a href="#/articles/${encodeURIComponent(item.slug)}"><time datetime="${escape(item.date)}">${escape(item.date)}</time><span class="article-title">${escape(item.title)}</span></a></li>`).join('')}</ul>`;
      }
      list.append(visitorStats);
      visitorStats.hidden = false;
    }

    if (!controller.signal.aborted) {
      if (page === 'reading' && section === 'articles') {
        const post = posts.find(item => item.slug === decodeURIComponent(route[1]));
        pageModule.renderPost(content, post);
      }
      if (page === 'books') {
        pageModule.renderBooks(content, books, route, chapter);
      }
      if (page === 'reading' && section === 'books') {
        bookModule.renderBookReading(content, book, filename, chapter);
      }
      document.dispatchEvent(new CustomEvent('page:enter', { detail: { page, route } }));
      scrollToAnchor(anchor, animateDirectoryJump);
    }
  } catch (error) {
    if (error.name !== 'AbortError' && !controller.signal.aborted) {
      controller.abort();
      visitorStats.hidden = true;
      site.append(visitorStats);
      content.textContent = error.message === '书籍数据尚未生成，请重新启动本地预览服务。'
        ? error.message
        : '页面加载失败，请刷新重试。';
      console.error(error);
    }
  }
}

content.addEventListener('click', event => {
  if (event.defaultPrevented || event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const link = event.target.closest('a[data-scroll="directory"]');
  if (!link) return;
  if (link.href === location.href) {
    event.preventDefault();
    const query = link.hash.split('?')[1];
    scrollToAnchor(new URLSearchParams(query).get('anchor'), true);
  } else {
    directoryScrollURL = link.href;
  }
});

window.addEventListener('hashchange', render);
render();
