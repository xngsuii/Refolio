import type { MouseEvent } from 'react';
import { Link } from 'react-router-dom';
import type { Item } from '../lib/types';
import Thumb from './Thumb';

type Props = {
  item: Item;
  to: string;
  label?: string;
  /** select mode: the tile toggles instead of opening */
  selecting?: boolean;
  selected?: boolean;
  onToggle?: (e: MouseEvent) => void;
};

/** One masonry tile: thumbnail at its real aspect ratio, links to the detail view. */
export default function Tile({ item, to, label, selecting, selected, onToggle }: Props) {
  const body = (
    <>
      <Thumb imageId={item.thumbId} alt={item.title} ratio={item.width && item.height ? item.width / item.height : 1} />
      {item.type === 'gif' && <span className="tile__badge mono">GIF</span>}
      {label && <span className="tile__label mono">{label}</span>}
      {selecting && <span className={`tile__check ${selected ? 'is-on' : ''}`} aria-hidden="true" />}
    </>
  );

  if (selecting) {
    return (
      <button type="button" className={`tile tile--selecting ${selected ? 'is-selected' : ''}`} onClick={onToggle} aria-pressed={selected} aria-label={`${selected ? 'Deselect' : 'Select'} ${item.title || 'image'}`}>
        {body}
      </button>
    );
  }
  return (
    <Link to={to} className="tile" aria-label={item.title || 'Open item'}>
      {body}
    </Link>
  );
}
