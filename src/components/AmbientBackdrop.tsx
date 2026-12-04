export function AmbientBackdrop() {
  const motes = [
    { top: '12%', left: '14%', size: 6, delay: '0s', duration: '11s' },
    { top: '24%', left: '78%', size: 8, delay: '1.5s', duration: '13s' },
    { top: '56%', left: '22%', size: 5, delay: '3s', duration: '10s' },
    { top: '68%', left: '84%', size: 7, delay: '0.8s', duration: '14s' },
    { top: '38%', left: '48%', size: 4, delay: '2.2s', duration: '12s' },
    { top: '82%', left: '36%', size: 6, delay: '4s', duration: '15s' },
  ];

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      {motes.map((mote, index) => (
        <span
          key={index}
          className="animate-float-mote absolute rounded-full bg-sky-200/45 blur-[1px]"
          style={{
            top: mote.top,
            left: mote.left,
            width: `${mote.size}px`,
            height: `${mote.size}px`,
            animationDelay: mote.delay,
            animationDuration: mote.duration,
          }}
        />
      ))}
    </div>
  );
}
