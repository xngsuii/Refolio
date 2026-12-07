import { signOut } from 'firebase/auth';
import { useEffect, useState, type MouseEvent } from 'react';
import { Link, NavLink, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { auth } from '../lib/firebase';
import { DELETE, useDialog } from './Dialog';
import type { Tab } from '../lib/types';
import { useData } from '../state/data';
import './Header.css';

export function slugify(name: string) {
  return name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'x';
}

export default function Header() {
  const { tabs, items, scrapbooks, saveTabs, deleteScrapbook } = useData();
  const dialog = useDialog();
  const navigate = useNavigate();
  const location = useLocation();
  const currentTab = location.pathname.match(/^\/t\/([^/]+)/)?.[1];
  const onSearch = location.pathname.startsWith('/search');
  const [searchParams] = useSearchParams();
  const urlQ = onSearch ? (searchParams.get('q') ?? '') : '';
  // search and upload carry the tab they belong to in ?tab= → keep that tab lit
  const litTab = currentTab ?? (onSearch || location.pathname === '/upload' ? searchParams.get('tab') : null);
  const [query, setQuery] = useState(urlQ);

  // narrow screens: the tab row scrolls sideways, so bring the lit tab into view
  useEffect(() => {
    document.querySelector('.header__tabs .tab--active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [litTab, location.pathname]);

  // keep the box in sync with the URL (tag chips, back button, leaving the search page)
  useEffect(() => {
    setQuery(urlQ);
  }, [urlQ]);

  function goSearch(q: string, replace: boolean) {
    const next = onSearch ? new URLSearchParams(searchParams) : new URLSearchParams();
    if (q.trim()) next.set('q', q);
    else next.delete('q');
    if (!onSearch && currentTab) next.set('tab', currentTab); // searching from a tab starts inside that tab
    const s = next.toString();
    navigate(`/search${s ? `?${s}` : ''}`, { replace });
  }

  // Tab editing: + adds, right-click renames or deletes. (Drag reordering comes later.)
  async function addTab() {
    const name = await dialog.ask({ title: 'New tab', label: 'TAB NAME', placeholder: 'Packaging', confirmText: 'CREATE' });
    if (!name) return;
    let id = slugify(name);
    while (tabs.some((t) => t.id === id)) id += '-2';
    saveTabs([...tabs, { id, name, view: 'scrapbook', subs: [] }]);
    navigate(`/t/${id}`);
  }

  async function editTab(e: MouseEvent, tab: Tab) {
    e.preventDefault();
    const name = await dialog.ask({ title: 'Edit tab', label: 'TAB NAME', initial: tab.name, deleteLabel: 'DELETE TAB' });
    if (name === null) return;
    if (name === DELETE) {
      const count = items.filter((i) => i.tabId === tab.id).length;
      if (count) {
        await dialog.notify({ title: "Can't delete yet", message: `“${tab.name}” still has ${count} item${count === 1 ? '' : 's'}. Move or delete them first.` });
        return;
      }
      const ok = await dialog.confirm({ title: `Delete “${tab.name}”?`, message: 'The tab is removed. Its scrapbooks are removed too.', confirmText: 'DELETE', danger: true });
      if (!ok) return;
      saveTabs(tabs.filter((t) => t.id !== tab.id));
      scrapbooks.filter((b) => b.tabId === tab.id).forEach((b) => deleteScrapbook(b.id));
      if (currentTab === tab.id) navigate('/');
      return;
    }
    saveTabs(tabs.map((t) => (t.id === tab.id ? { ...t, name } : t)));
  }

  return (
    <header className="header">
      <Link to="/" className="header__logo mono">
        DESIGN ARCHIVE<span>®</span>
      </Link>

      <nav className="header__tabs" aria-label="Tabs">
        <NavLink to="/" end className={({ isActive }) => `tab${isActive ? ' tab--active' : ''}`}>
          MAIN
        </NavLink>
        {tabs.map((tab) => (
          <NavLink
            key={tab.id}
            to={`/t/${tab.id}`}
            className={() => `tab${litTab === tab.id ? ' tab--active' : ''}`}
            onContextMenu={(e) => editTab(e, tab)}
            aria-label={tab.name}
            title="Right-click to rename or delete"
          >
            {tab.name.toUpperCase()}
          </NavLink>
        ))}
        <button type="button" className="tab tab--add mono" onClick={addTab} aria-label="Add tab">
          +
        </button>
      </nav>

      <div className="header__tools">
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            goSearch(query, false);
          }}
        >
          <input
            className="header__search mono"
            type="search"
            placeholder="search · #tag"
            aria-label="Search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              if (onSearch) goSearch(e.target.value, true); // live while on the search page
            }}
          />
        </form>
        {/* phones: the search box is hidden, this opens the search page instead */}
        <Link to={currentTab ? `/search?tab=${currentTab}` : '/search'} className="header__searchlink mono">
          SEARCH
        </Link>
        <Link to={currentTab ? `/upload?tab=${currentTab}` : '/upload'} className="btn btn--accent mono header__upload" aria-label="Upload">
          +<span className="header__upload-word"> UPLOAD</span>
        </Link>
        <button type="button" className="header__logout mono" onClick={() => signOut(auth)}>
          LOG OUT
        </button>
      </div>
    </header>
  );
}
