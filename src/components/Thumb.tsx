import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { loadImage } from '../lib/images';

type Props = {
  imageId: string;
  alt: string;
  /** aspect ratio box so the layout doesn't jump while loading */
  ratio?: number;
  className?: string;
  style?: CSSProperties;
  /** load only when scrolled near (saves Firestore reads) */
  lazy?: boolean;
  fit?: 'cover' | 'contain';
};

export default function Thumb({ imageId, alt, ratio, className, style, lazy = true, fit = 'cover' }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(!lazy);
  const [src, setSrc] = useState('');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (visible || !box.current) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          io.disconnect();
        }
      },
      { rootMargin: '600px' },
    );
    io.observe(box.current);
    return () => io.disconnect();
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    let alive = true;
    setFailed(false);
    loadImage(imageId)
      .then((url) => alive && (url ? setSrc(url) : setFailed(true)))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [visible, imageId]);

  return (
    <div
      ref={box}
      className={`thumb ${src ? 'is-loaded' : ''} ${className ?? ''}`}
      style={{ aspectRatio: ratio ? String(ratio) : undefined, ...style }}
    >
      {src && <img src={src} alt={alt} style={{ objectFit: fit }} draggable={false} />}
      {failed && <span className="thumb__fail mono">IMAGE MISSING</span>}
    </div>
  );
}
