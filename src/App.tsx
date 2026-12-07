import { useState } from 'react';
import { Route, Routes } from 'react-router-dom';
import Header from './components/Header';
import MainPage from './pages/MainPage';
import TabPage from './pages/TabPage';
import Placeholder from './pages/Placeholder';
import { DEFAULT_TABS, type Tab } from './data/tabs';
import './App.css';

export default function App() {
  // Kept in memory for now; moves to Firestore when Firebase is connected.
  const [tabs, setTabs] = useState<Tab[]>(DEFAULT_TABS);

  return (
    <div className="app">
      <Header tabs={tabs} onTabsChange={setTabs} />
      <main className="app__body">
        <Routes>
          <Route path="/" element={<MainPage />} />
          <Route path="/t/:tabId" element={<TabPage tabs={tabs} />} />
          <Route path="/upload" element={<Placeholder title="Upload" note="Comes in step 2 — drop, paste (Ctrl+V) or browse." />} />
          <Route path="*" element={<Placeholder title="Not found" note="This page doesn't exist." />} />
        </Routes>
      </main>
    </div>
  );
}
