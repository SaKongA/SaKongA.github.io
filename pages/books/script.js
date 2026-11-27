import { enhanceCodeBlocks, enhanceTables } from '../reading/script.js';

function bookRoute(book, file, anchor = '') {
  const route = `#/books/${encodeURIComponent(book.id)}/${encodeURIComponent(file)}`;
  return anchor ? `${route}?anchor=${encodeURIComponent(anchor)}` : route;
}

export function renderBooks(container, books) {
  const area = container.querySelector('#books-content');
  const list = document.createElement('ul');
  list.className = 'book-list';
  for (const book of books) {
    const item = document.createElement('li');
    const link = document.createElement('a');
    link.href = bookRoute(book, 'index.md');
    link.textContent = book.title;
    item.append(link);
    if (book.author) {
      const author = document.createElement('span');
      author.className = 'book-author';
      author.textContent = book.author;
      item.append(author);
    }
    list.append(item);
  }
  if (books.length) area.append(list);
  else area.textContent = '暂无书籍。';
}

export function renderBookReading(container, books, route, chapter) {
  const book = books.find(item => item.id === decodeURIComponent(route[1]));
  const file = route[2] ? decodeURIComponent(route[2]) : 'index.md';
  const area = container.querySelector('.reading-page');
  const article = area.querySelector('.post');
  const back = area.querySelector('.back-link');
  back.href = '#/books';
  back.lastChild.textContent = '返回书籍';

  if (!book || !chapter) {
    const message = document.createElement('h1');
    message.className = 'page-title';
    message.textContent = '书籍或章节不存在';
    article.replaceChildren(message);
    document.title = '书籍或章节不存在 · KaysonLab';
    return;
  }

  document.title = `${book.title} · KaysonLab`;
  const toolbar = document.createElement('nav');
  toolbar.className = 'book-toolbar';
  toolbar.setAttribute('aria-label', '书籍导航');
  const directory = document.createElement('a');
  directory.href = bookRoute(book, 'index.md');
  directory.textContent = book.title;
  directory.className = 'book-directory';
  toolbar.append(directory);

  const contents = book.contents || [];
  article.before(toolbar);
  article.querySelector('.post-header').hidden = true;
  const content = article.querySelector('.post-content');
  content.innerHTML = chapter.html;
  const bookBase = new URL(`./books/${encodeURIComponent(book.id)}/`, document.baseURI);
  const pageUrl = new URL(encodeURIComponent(file), bookBase);

  for (const link of content.querySelectorAll('a[href]')) {
    const target = new URL(link.getAttribute('href'), pageUrl);
    if (target.origin !== bookBase.origin || !target.pathname.startsWith(bookBase.pathname)) continue;
    const name = decodeURIComponent(target.pathname.slice(bookBase.pathname.length));
    if (!book.chapters.includes(name)) continue;
    const anchor = target.hash ? decodeURIComponent(target.hash.slice(1)) : '';
    link.href = bookRoute(book, name, anchor);
  }

  for (const image of content.querySelectorAll('img[src]')) {
    image.src = new URL(image.getAttribute('src'), pageUrl).href;
  }

  enhanceTables(content);
  enhanceCodeBlocks(content);

  const current = contents.findIndex(item => item.file === file);
  const previous = current > 0 ? contents[current - 1] : null;
  const next = file === 'index.md' ? contents[0] : current >= 0 ? contents[current + 1] : null;
  if (previous || next) {
    const pagination = document.createElement('nav');
    pagination.className = 'book-pagination';
    pagination.setAttribute('aria-label', '章节切换');
    for (const [item, label, className] of [[previous, '上一节', 'previous'], [next, file === 'index.md' ? '开始阅读' : '下一节', 'next']]) {
      if (!item) continue;
      const link = document.createElement('a');
      link.href = bookRoute(book, item.file);
      link.className = className;
      const caption = document.createElement('span');
      caption.textContent = label;
      const title = document.createElement('span');
      title.textContent = item.title;
      link.append(caption, title);
      pagination.append(link);
    }
    area.append(pagination);
  }
}
