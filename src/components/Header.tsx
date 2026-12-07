import { signOut } from 'firebase/auth';
import type { MouseEvent } from 'react';
import { Link, NavLink } from 'react-router-dom';
import type { Tab } from '../data/tabs';
import { auth } from '../lib/firebase';
import './Header.css';

type Props = {
  tabs: Tab[];
  onTabsChange: (tabs: Tab[]) => void;
};

function slugify(name: string) {
  return name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'tab';
}

export default function Header({ tabs, onTabsChange }: Props) {
  // Simple first version of tab editing; a proper menu + drag reordering comes later.
  function addTab() {
    const name = window.prompt('New tab name');
    if (!name?.trim()) return;
    let id = slugify(name);
    while (tabs.some((t) => t.id === id)) id += '-2';
    onTabsChange([...tabs, { id, name: name.trim(), view: 'scrapbook' }]);
  }

  function editTab(e: MouseEvent, tab: Tab) {
    e.preventDefault();
    const name = window.prompt(`Rename "${tab.name}" (leave empty to delete)`, tab.name);
    if (name === null) return;
    if (!name.trim()) {
      if (window.confirm(`Delete the "${tab.name}" tab?`)) onTabsChange(tabs.filter((t) => t.id !== tab.id));
      return;
    }
    onTabsChange(tabs.map((t) => (t.id === tab.id ? { ...t, name: name.trim() } : t)));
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
            className={({ isActive }) => `tab${isActive ? ' tab--active' : ''}`}
            onContextMenu={(e) => editTab(e, tab)}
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
        <input className="header__search mono" type="search" placeholder="search · #tag · color" aria-label="Search" />
        <Link to="/upload" className="btn btn--accent mono header__upload">
          + UPLOAD
        </Link>
        <button type="button" className="header__logout mono" onClick={() => signOut(auth)}>
          LOG OUT
        </button>
      </div>
    </header>
  );
}
