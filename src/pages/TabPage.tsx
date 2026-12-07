import { useParams } from 'react-router-dom';
import type { Tab } from '../data/tabs';
import Placeholder from './Placeholder';

type Props = { tabs: Tab[] };

export default function TabPage({ tabs }: Props) {
  const { tabId } = useParams();
  const tab = tabs.find((t) => t.id === tabId);
  if (!tab) return <Placeholder title="Not found" note="This tab doesn't exist (it may have been deleted)." />;

  const note =
    tab.view === 'cards'
      ? 'Card grid of saved sites — screenshot, link and description. Comes in step 2.'
      : 'Sub-category chips → scrapbook shelf → masonry library. Comes in step 2.';
  return <Placeholder title={tab.name} note={note} />;
}
