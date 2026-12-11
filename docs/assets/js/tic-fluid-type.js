/*
 * TIC fluid type — injects the clamp() type-scale overrides from the
 * rebuild spec §1.3 as one <style> block. Optional; see the opt-in note below. No dependencies.
 *
 * MARKUP CONTRACT: none beyond normal headings and the classes
 * .display, .paragraph-lg, .paragraph-md, .verse, .verse-quran.
 * The site CSS owns the type scale by default, so this file is
 * OPT-IN: it does nothing unless <html data-fluid-type> is present.
 * That keeps the old clamp() scale available without fighting the CSS.
 * IF IT FAILS: there is no data source. Worst case the style is absent
 * and the stylesheet's sizes apply.
 */
(function () {
  'use strict';
  if (!document.documentElement.hasAttribute('data-fluid-type')) return;
  if (document.getElementById('tic-fluid-type')) return;
  var style = document.createElement('style');
  style.id = 'tic-fluid-type';
  style.textContent = [
    ':root{',
    '--tic-display:clamp(2.375rem,1.7679rem + 3.036vw,4.5rem);',
    '--tic-h1:clamp(1.875rem,1.625rem + 1.25vw,2.75rem);',
    '--tic-h2:clamp(1.5rem,1.3571rem + 0.714vw,2rem);',
    '--tic-h3:clamp(1.1875rem,1.1339rem + 0.268vw,1.375rem);',
    '--tic-h4:clamp(1.0625rem,1.0268rem + 0.179vw,1.1875rem);',
    '--tic-paragraph-lg:clamp(1.0625rem,1.0268rem + 0.179vw,1.1875rem);',
    '--tic-paragraph-md:clamp(1rem,0.9821rem + 0.089vw,1.0625rem);',
    '--tic-verse:clamp(1.125rem,1.0179rem + 0.536vw,1.5rem);',
    '--tic-verse-quran:clamp(1.25rem,1.1071rem + 0.714vw,1.75rem);',
    '--tic-lh-display:clamp(2.6563rem,2.1295rem + 2.634vw,4.5rem);',
    '--tic-lh-h1:clamp(2.1563rem,1.9241rem + 1.161vw,2.9688rem);',
    '--tic-lh-h2:clamp(1.8125rem,1.6563rem + 0.781vw,2.3594rem)}',
    '.display,h1.display{font-size:var(--tic-display);line-height:var(--tic-lh-display)}',
    'h1{font-size:var(--tic-h1);line-height:var(--tic-lh-h1)}',
    'h2{font-size:var(--tic-h2);line-height:var(--tic-lh-h2)}',
    'h3{font-size:var(--tic-h3)}h4{font-size:var(--tic-h4)}',
    '.paragraph-lg{font-size:var(--tic-paragraph-lg);text-wrap:pretty}',
    '.paragraph-md{font-size:var(--tic-paragraph-md)}',
    '.verse{font-size:var(--tic-verse)}.verse-quran{font-size:var(--tic-verse-quran)}',
    'h1,h2,h3,h4,h5,h6{text-wrap:balance;overflow-wrap:break-word}'
  ].join('');
  (document.head || document.documentElement).appendChild(style);
})();
