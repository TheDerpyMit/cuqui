import { useEffect } from 'react';
import { Search } from 'lucide-react';
import { ShaderBackdrop } from './ShaderBackdrop';
import './private-start.css';

const graphite: [string, string, string, string] = ['#09090c', '#19191f', '#393941', '#111115'];

export function PrivateStart() {
  useEffect(() => {
    document.title = 'Private Browsing';
    const root = document.getElementById('root')!;
    root.dataset.cuquiReady = 'true';
    root.dataset.cuquiPage = 'private';
  }, []);

  return (
    <main className="private-start">
      <ShaderBackdrop themeId="midnight-atlas" mood="fluid-warp" colors={graphite} paused={false} />
      <form
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          const query = new FormData(event.currentTarget).get('query')?.toString().trim();
          if (query) window.cuquiGecko?.navigate(query);
        }}
      >
        <Search aria-hidden="true" size={19} />
        <input
          type="text"
          name="query"
          aria-label="Search or enter an address"
          placeholder="Search or enter an address"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          enterKeyHint="search"
        />
      </form>
      <footer>
        <strong>Private browsing</strong>
        <p>
          Cuqui clears private cookies and site data when you close all private windows. Pages you visit stay
          out of your browsing history. Bookmarks and downloaded files remain.
        </p>
        <p>
          Websites can still recognize you, especially when you sign in. Your network or internet provider can
          still see and log connection details. A VPN can hide destinations from your provider, but the VPN
          operator may see them instead.
        </p>
      </footer>
    </main>
  );
}
