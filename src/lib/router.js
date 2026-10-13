// A tiny router built on the part of the URL after "#", e.g.
//   #/                        home
//   #/?sort=new&pass=Ikon     home, with filters
//   #/resort/stowe            a resort page
//   #/going, #/how            the other pages
// Using "#" addresses means the site works on any static host (like GitHub Pages)
// without server setup, and filters can be shared as a link.

import { useEffect, useState } from 'react';

function parse(hash) {
  const raw = hash.replace(/^#/, '') || '/';
  const [path, query = ''] = raw.split('?');
  return { parts: path.split('/').filter(Boolean), params: new URLSearchParams(query) };
}

export function href(path, params) {
  const query = params ? new URLSearchParams(params).toString() : '';
  return `#${path}${query ? `?${query}` : ''}`;
}

// replace: true changes the address without adding a Back-button step (used for filters).
export function navigate(path, params, { replace = false } = {}) {
  const target = href(path, params);
  if (replace) {
    history.replaceState(null, '', target);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else {
    window.location.hash = target;
  }
}

// The current route; re-renders the component whenever the address changes.
export function useRoute() {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const update = () => setHash(window.location.hash);
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  return parse(hash);
}
