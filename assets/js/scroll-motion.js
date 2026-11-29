export function scrollBehavior(animate) {
  return animate && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto';
}
