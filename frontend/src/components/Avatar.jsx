const COLORS = ['bg-rose-500', 'bg-amber-500', 'bg-emerald-500', 'bg-sky-500', 'bg-violet-500', 'bg-pink-500', 'bg-teal-500'];

export default function Avatar({ name = '?', url, size = 40, online, ai }) {
  const initials = name.split(' ').filter(Boolean).slice(-2).map((w) => w[0]).join('').toUpperCase();
  const color = COLORS[(name.charCodeAt(0) || 0) % COLORS.length];
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      {url ? (
        <img src={url} alt={name} className="h-full w-full rounded-full object-cover" />
      ) : (
        <div className={`grid h-full w-full place-items-center rounded-full text-white font-semibold ${ai ? 'bg-gradient-to-br from-indigo-500 to-fuchsia-500' : color}`}
          style={{ fontSize: size * 0.38 }}>
          {ai ? '✨' : initials}
        </div>
      )}
      {online && <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-white bg-green-500" />}
    </div>
  );
}
