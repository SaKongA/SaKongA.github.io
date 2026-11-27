const hostname = location.hostname.toLowerCase();
const local = hostname === 'localhost' || hostname === '::1' || hostname === '[::1]' || hostname.startsWith('127.');

if (location.protocol === 'https:' && !local) {
  const script = document.createElement('script');
  script.src = 'https://cdn.busuanzi.cc/busuanzi/3.6.9/busuanzi.min.js';
  script.defer = true;
  document.head.append(script);
}
