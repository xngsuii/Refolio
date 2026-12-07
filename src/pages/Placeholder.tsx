type Props = { title: string; note: string };

export default function Placeholder({ title, note }: Props) {
  return (
    <section style={{ padding: '48px 32px' }}>
      <h1 className="outline-title" style={{ fontSize: 'clamp(72px, 14vw, 180px)' }}>
        {title.toUpperCase()}
      </h1>
      <p className="mono" style={{ marginTop: 24 }}>{note}</p>
    </section>
  );
}
