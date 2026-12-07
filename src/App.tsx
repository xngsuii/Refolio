import { useEffect } from 'react';
import { Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import Header from './components/Header';
import { DialogProvider } from './components/Dialog';
import MainPage from './pages/MainPage';
import TabPage from './pages/TabPage';
import UploadPage from './pages/UploadPage';
import SearchPage from './pages/SearchPage';
import { LegacyBookRedirect } from './pages/ScrapbookPage';
import Placeholder from './pages/Placeholder';
import { DataProvider, useData } from './state/data';
import { imageFilesFrom, queueFiles } from './state/uploadQueue';
import './App.css';

/** Ctrl+V with an image anywhere on the site → open the upload screen with it. */
function GlobalPaste() {
  const navigate = useNavigate();
  const location = useLocation();
  const { tabs } = useData();

  useEffect(() => {
    function onPaste(e: ClipboardEvent) {
      if (location.pathname === '/upload') return; // the upload screen handles its own paste
      const t = e.target;
      if (t instanceof Element && t.closest('input, textarea, [contenteditable]')) return;
      const tab = location.pathname.match(/^\/t\/([^/]+)/)?.[1];
      const files = imageFilesFrom(e.clipboardData);
      if (!files.length) {
        // a pasted link on a Sites (card) tab → add it as a site and auto-fill
        const text = e.clipboardData?.getData('text/plain').trim() ?? '';
        const isCards = tabs.find((x) => x.id === tab)?.view === 'cards';
        if (isCards && /^https?:\/\/\S+$/i.test(text)) {
          e.preventDefault();
          navigate(`/upload?tab=${tab}&url=${encodeURIComponent(text)}`);
        }
        return;
      }
      e.preventDefault();
      queueFiles(files);
      navigate(tab ? `/upload?tab=${tab}` : '/upload');
    }
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [location.pathname, navigate, tabs]);

  return null;
}

function Body() {
  const { error } = useData();
  return (
    <main className="app__body">
      {error && (
        <p className="app__error" role="alert">
          Couldn't load data: {error}
        </p>
      )}
      <Routes>
        <Route path="/" element={<MainPage />} />
        <Route path="/t/:tabId" element={<TabPage />} />
        <Route path="/t/:tabId/i/:itemId" element={<TabPage />} />
        {/* a scrapbook opens as a modal over its tab */}
        <Route path="/t/:tabId/s/:bookId" element={<TabPage />} />
        <Route path="/t/:tabId/s/:bookId/i/:itemId" element={<TabPage />} />
        <Route path="/s/:bookId" element={<LegacyBookRedirect />} />
        <Route path="/search" element={<SearchPage />} />
        <Route path="/search/i/:itemId" element={<SearchPage />} />
        <Route path="/upload" element={<UploadPage />} />
        <Route path="*" element={<Placeholder title="Not found" note="This page doesn't exist." />} />
      </Routes>
    </main>
  );
}

export default function App() {
  return (
    <DataProvider>
      <DialogProvider>
        <div className="app">
          <GlobalPaste />
          <Header />
          <Body />
        </div>
      </DialogProvider>
    </DataProvider>
  );
}
