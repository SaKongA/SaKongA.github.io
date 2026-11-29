import { createServer } from 'node:http';
import { watch } from 'node:fs';
import { cp, mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import MarkdownIt from 'markdown-it';
import hljs from 'highlight.js';

const root = path.dirname(fileURLToPath(import.meta.url));
const output = path.join(root, 'dist');
function highlight(code, language) {
  const aliases = { asm: 'x86asm', console: 'shell' };
  const name = aliases[language] || language;
  if (!name || name === 'text' || !hljs.getLanguage(name)) return '';
  return hljs.highlight(code, { language: name, ignoreIllegals: true }).value;
}

const markdown = new MarkdownIt({ highlight });
const bookMarkdown = new MarkdownIt({ html: true, highlight });
const renderImage = markdown.renderer.rules.image;
markdown.renderer.rules.image = (tokens, index, options, env, renderer) => {
  const token = tokens[index];
  const source = token.attrGet('src');
  if (source && /^(?:\.\/)?images\//.test(source)) {
    token.attrSet('src', `./posts/${source.replace(/^\.\//, '')}`);
  }
  return renderImage(tokens, index, options, env, renderer);
};

async function build() {
  const posts = [];
  for (const name of await readdir(path.join(root, 'posts'))) {
    if (!name.toLowerCase().endsWith('.md')) continue;
    const match = /^(\d{4}-\d{2}-\d{2})-(.+)\.md$/i.exec(name);
    if (!match) throw new Error(`文章文件名需要使用 YYYY-MM-DD-title.md：${name}`);
    let source = await readFile(path.join(root, 'posts', name), 'utf8');
    let title = match[2].replace(/-/g, ' ');
    const frontmatter = /^(?:\uFEFF)?---\s*\r?\n([\s\S]*?)\r?\n---\s*(?:\r?\n|$)/.exec(source);
    if (frontmatter) {
      const titleLine = /^title:\s*(.*?)\s*$/m.exec(frontmatter[1]);
      if (titleLine) title = titleLine[1].replace(/^(['"])(.*)\1$/, '$2');
      source = source.slice(frontmatter[0].length);
    }
    posts.push({ slug: name.slice(0, -3), title, date: match[1], html: markdown.render(source) });
  }
  posts.sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));

  try {
    await stat(output);
    await stat(path.join(output, '.kaysonlab-build'));
    await rm(output, { recursive: true });
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    try {
      await stat(output);
      throw new Error('dist 目录不是本项目生成的构建目录，请先处理该目录。');
    } catch (checkError) {
      if (checkError.code !== 'ENOENT') throw checkError;
    }
  }
  await mkdir(output, { recursive: true });
  await writeFile(path.join(output, '.kaysonlab-build'), '');
  await cp(path.join(root, 'index.html'), path.join(output, 'index.html'));
  await cp(path.join(root, 'assets'), path.join(output, 'assets'), { recursive: true });
  await cp(path.join(root, 'pages'), path.join(output, 'pages'), { recursive: true });
  const imagesExist = await stat(path.join(root, 'posts', 'images')).then(
    () => true,
    error => {
      if (error.code === 'ENOENT') return false;
      throw error;
    }
  );
  if (imagesExist) {
    await mkdir(path.join(output, 'posts'), { recursive: true });
    await cp(path.join(root, 'posts', 'images'), path.join(output, 'posts', 'images'), { recursive: true });
  }
  await writeFile(path.join(output, 'posts.json'), JSON.stringify(posts));

  const books = [];
  const bookRoot = path.join(root, 'books');
  await cp(bookRoot, path.join(output, 'books'), { recursive: true });
  for (const entry of await readdir(bookRoot, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const directory = path.join(bookRoot, entry.name);
    const chapters = (await readdir(directory)).filter(name => name.toLowerCase().endsWith('.md'));
    if (!chapters.includes('index.md')) continue;
    const index = await readFile(path.join(directory, 'index.md'), 'utf8');
    const heading = /^#\s+(.+)$/m.exec(index);
    const title = heading ? heading[1].replace(/<[^>]*>/g, '').trim() : entry.name;
    const author = /^###\s+(.+)$/m.exec(index)?.[1].trim() || '';
    const contents = [];
    const seen = new Set();
    const contentsStart = index.search(/^(?:\*\*目录\*\*|#{1,6}\s+目录)\s*$/m);
    const toc = contentsStart >= 0 ? index.slice(contentsStart) : index;
    for (const token of bookMarkdown.parse(toc, {})) {
      if (token.type !== 'inline' || !token.children) continue;
      const children = token.children;
      for (let i = 0; i < children.length; i++) {
        if (children[i].type !== 'link_open') continue;
        const href = children[i].attrGet('href') || '';
        const filename = href.split('#')[0];
        let label = '';
        while (++i < children.length && children[i].type !== 'link_close') {
          if (['text', 'code_inline'].includes(children[i].type)) label += children[i].content;
        }
        if (chapters.includes(filename) && !seen.has(filename)) {
          seen.add(filename);
          contents.push({ file: filename, title: label.trim() || filename });
        }
      }
    }
    let aliases;
    try {
      aliases = JSON.parse(await readFile(path.join(directory, 'aliases.json'), 'utf8'));
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    books.push({ id: entry.name, title, author, chapters, contents, aliases });
    const bookOutput = path.join(output, 'book-data', entry.name);
    await mkdir(bookOutput, { recursive: true });
    for (const chapter of chapters) {
      const source = await readFile(path.join(directory, chapter), 'utf8');
      await writeFile(path.join(bookOutput, `${chapter}.json`), JSON.stringify({ html: bookMarkdown.render(source) }));
    }
  }
  await writeFile(path.join(output, 'books.json'), JSON.stringify(books));
}

if (process.argv[2] === 'dev') {
  await build();
  const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' };
  const clients = new Set();
  let queue = Promise.resolve();
  let timer;

  function scheduleBuild() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      queue = queue.catch(() => { }).then(async () => {
        try {
          await build();
          console.log('文件已更新，正在刷新浏览器。');
          for (const client of clients) client.write('data: reload\n\n');
        } catch (error) {
          console.error('更新失败：', error.message);
        }
      });
    }, 200);
  }

  watch(root, (event, name) => {
    if (name && name.toString() === 'index.html') scheduleBuild();
  });
  for (const directory of ['pages', 'posts', 'assets', 'books']) {
    watch(path.join(root, directory), { recursive: true }, scheduleBuild);
  }

  createServer((request, response) => {
    if (request.url === '/__live_reload') {
      response.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive'
      });
      response.write(': connected\n\n');
      clients.add(response);
      response.on('close', () => clients.delete(response));
      return;
    }

    queue = queue.catch(() => { }).then(async () => {
      try {
        const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
        const file = path.resolve(output, `.${pathname === '/' ? '/index.html' : pathname}`);
        if (!file.startsWith(output + path.sep)) {
          response.writeHead(403).end();
          return;
        }
        const data = await readFile(file);
        response.writeHead(200, {
          'Content-Type': types[path.extname(file).toLowerCase()] || 'application/octet-stream',
          'Cache-Control': 'no-store'
        });
        if (pathname === '/' || pathname === '/index.html') {
          const liveReload = '<script>new EventSource("/__live_reload").onmessage = () => location.reload();</script>';
          response.end(data.toString('utf8').replace('</body>', liveReload + '</body>'));
        } else {
          response.end(data);
        }
      } catch (error) {
        response.writeHead(error.code === 'ENOENT' ? 404 : 500, { 'Content-Type': 'text/plain; charset=utf-8' });
        response.end(error.code === 'ENOENT' ? '页面不存在' : error.message);
      }
    });
  }).listen(4000, '127.0.0.1', () => console.log('本地预览：http://localhost:4000'));
} else {
  await build();
  console.log('网站已生成到 dist/');
}
