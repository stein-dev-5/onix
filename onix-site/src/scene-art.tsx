import type { ReactNode } from 'react';
type Props = {
  kind: string;
  step: number;
};
function Frame({ fill, children }: { fill: string; children: ReactNode }) {
  return (
    <svg className="scene-art" viewBox="0 0 360 220" role="img" aria-hidden>
      <rect width="360" height="220" rx="28" fill={fill} />
      {children}
    </svg>
  );
}
export function SceneArt({ kind, step }: Props) {
  const done = step > 0;
  if (kind === 'door') {
    return (
      <Frame fill="#f6ddcf">
        <rect x="40" y="36" width="150" height="160" rx="6" fill="#3a2a24" />
        <rect x={done ? 52 : 58} y={done ? 48 : 28} width="126" height="148" rx="4" fill="#fbf7f1" />
        <circle cx={done ? 158 : 164} cy="120" r="7" fill="#c4623e" />
        {!done && <path d="M196 24h28l-8 36h-28z" fill="#c4623e" />}
        {done && <rect x="196" y="70" width="18" height="70" rx="4" fill="#6a8f72" />}
        <text x="230" y="118" fill="#3a2b24" fontSize="15" fontWeight="700">
          {done ? 'петля' : 'зазор'}
        </text>
      </Frame>
    );
  }
  if (kind === 'furniture') {
    return (
      <Frame fill="#e7e1f4">
        <rect
          x={done ? 78 : 96}
          y="40"
          width="120"
          height="150"
          rx="8"
          fill="#fbf7f1"
          transform={done ? undefined : 'rotate(-8 156 115)'}
        />
        <rect x="92" y="58" width="36" height="110" rx="4" fill="#e7e1f4" />
        <rect x="136" y="58" width="36" height="110" rx="4" fill="#f6ddcf" />
        {done && <path d="M198 52h46v14H198z" fill="#c4623e" />}
        <text x="214" y="150" fill="#3a2b24" fontSize="15" fontWeight="700">
          {done ? 'к стене' : 'качается'}
        </text>
      </Frame>
    );
  }
  if (kind === 'washer') {
    return (
      <Frame fill="#e3efe2">
        <rect x="70" y="28" width="160" height="164" rx="16" fill="#fbf7f1" />
        <circle cx="150" cy="108" r="48" fill="#3a2a24" />
        <circle cx="150" cy="108" r="28" fill={done ? '#e3efe2' : '#8a7166'} />
        {done && <rect x="232" y="120" width="46" height="28" rx="6" fill="#c4623e" />}
        <text x="228" y="64" fill="#3a2b24" fontSize="15" fontWeight="700">
          {done ? 'фильтр' : 'не сливает'}
        </text>
      </Frame>
    );
  }
  if (kind === 'leak') {
    return (
      <Frame fill="#e7f3ef">
        <rect x="70" y="70" width="150" height="22" rx="11" fill="#3a2a24" />
        <rect x="168" y="70" width="22" height="70" rx="8" fill="#3a2a24" />
        {!done && <ellipse cx="179" cy="160" rx="8" ry="12" fill="#7ea0c4" />}
        {!done && <ellipse cx="179" cy="186" rx="6" ry="9" fill="#7ea0c4" />}
        {done && (
          <path d="M210 96l28 28M238 96l-28 28" stroke="#6a8f72" strokeWidth="6" strokeLinecap="round" />
        )}
        <text x="214" y="64" fill="#3a2b24" fontSize="15" fontWeight="700">
          {done ? 'сухо' : 'капает'}
        </text>
      </Frame>
    );
  }
  if (kind === 'clog') {
    return (
      <Frame fill="#e7f3ef">
        <path d="M70 70h160v80H70z" fill="#fbf7f1" />
        <path d={done ? 'M78 130h144v8H78z' : 'M78 100h144v40H78z'} fill="#b9d0e4" />
        <text x="78" y="56" fill="#3a2b24" fontSize="15" fontWeight="700">
          {done ? 'сифон' : 'вода стоит'}
        </text>
      </Frame>
    );
  }
  if (kind === 'tap') {
    return (
      <Frame fill="#f6ddcf">
        <rect x="150" y="28" width="28" height="70" rx="8" fill="#3a2a24" />
        <rect x="130" y="86" width="90" height="28" rx="14" fill="#c4623e" />
        {!done && (
          <path
            d="M168 120c20 24 8 48-6 64"
            stroke="#7ea0c4"
            strokeWidth="6"
            fill="none"
            strokeLinecap="round"
          />
        )}
        {done && <path d="M175 120v52" stroke="#7ea0c4" strokeWidth="6" fill="none" strokeLinecap="round" />}
        <text x="40" y="120" fill="#3a2b24" fontSize="15" fontWeight="700">
          {done ? 'ровно' : 'брызжет'}
        </text>
      </Frame>
    );
  }
  if (kind === 'breaker') {
    return (
      <Frame fill="#f3e6c8">
        <rect x="70" y="36" width="90" height="150" rx="10" fill="#fbf7f1" />
        <rect x="96" y={done ? 70 : 100} width="38" height="48" rx="6" fill={done ? '#6a8f72' : '#c4623e'} />
        <rect x="190" y="80" width="70" height="50" rx="10" fill="#fff" />
        <path d="M210 96h30M225 84v24" stroke="#3a2a24" strokeWidth="4" strokeLinecap="round" />
        <text x="190" y="64" fill="#3a2b24" fontSize="15" fontWeight="700">
          {done ? 'выключен' : 'выбило'}
        </text>
      </Frame>
    );
  }
  if (kind === 'socket') {
    return (
      <Frame fill="#f3e6c8">
        <rect x="120" y="50" width="90" height="110" rx="16" fill="#fbf7f1" />
        <circle cx="150" cy="96" r="8" fill="#3a2a24" />
        <circle cx="180" cy="96" r="8" fill="#3a2a24" />
        {!done && <circle cx="165" cy="70" r="16" fill="#c4623e" opacity="0.85" />}
        {done && (
          <path d="M230 90l24 24M254 90l-24 24" stroke="#6a8f72" strokeWidth="6" strokeLinecap="round" />
        )}
        <text x="40" y="110" fill="#3a2b24" fontSize="15" fontWeight="700">
          {done ? 'вынута' : 'греется'}
        </text>
      </Frame>
    );
  }
  if (kind === 'light') {
    return (
      <Frame fill={done ? '#fbf7f1' : '#3a2a24'}>
        <circle cx="170" cy="78" r="28" fill={done ? '#f3e6c8' : '#5a463d'} />
        <rect x="162" y="108" width="16" height="36" fill={done ? '#c4623e' : '#5a463d'} />
        <text x="40" y="170" fill={done ? '#3a2b24' : '#f6ddcf'} fontSize="15" fontWeight="700">
          {done ? 'лампа' : 'темно'}
        </text>
      </Frame>
    );
  }
  if (kind === 'anxiety') {
    return (
      <Frame fill="#f6ddcf">
        <circle cx="150" cy="110" r={done ? 54 : 36} fill="#fff" />
        <path
          d="M132 112h12l6-16 8 32 6-16h12"
          fill="none"
          stroke="#c4623e"
          strokeWidth="4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <text x="214" y="116" fill="#3a2b24" fontSize="15" fontWeight="700">
          {done ? 'выдох' : 'пульс'}
        </text>
      </Frame>
    );
  }
  if (kind === 'burn') {
    return (
      <Frame fill="#f3e6c8">
        <rect x="70" y="40" width="180" height="140" rx="16" fill="#fff" />
        <rect x="88" y="62" width="120" height="12" rx="6" fill={done ? '#e3efe2' : '#f6ddcf'} />
        <rect x="88" y="86" width="90" height="12" rx="6" fill="#f6ddcf" />
        <rect x="88" y="110" width="70" height="12" rx="6" fill={done ? '#fff' : '#f6ddcf'} />
        <text x="88" y="156" fill="#3a2b24" fontSize="15" fontWeight="700">
          {done ? 'одна задача' : 'почта'}
        </text>
      </Frame>
    );
  }
  if (kind === 'rel') {
    return (
      <Frame fill="#e7e1f4">
        <circle cx={done ? 150 : 120} cy="110" r="42" fill="#fff" />
        {!done && <circle cx="190" cy="110" r="42" fill="#f6ddcf" />}
        <text x="214" y="116" fill="#3a2b24" fontSize="15" fontWeight="700">
          {done ? 'одна фраза' : 'ссора'}
        </text>
      </Frame>
    );
  }
  if (kind === 'job') {
    return (
      <Frame fill="#f3e6c8">
        <path
          d="M60 160 C140 160 140 60 250 60"
          fill="none"
          stroke="#3a2a24"
          strokeWidth="6"
          strokeLinecap="round"
        />
        {!done && (
          <path
            d="M150 150 C170 90 230 140 280 100"
            fill="none"
            stroke="#c4623e"
            strokeWidth="6"
            strokeLinecap="round"
          />
        )}
        {done && <circle cx="250" cy="60" r="14" fill="#c4623e" />}
        <text x="60" y="48" fill="#3a2b24" fontSize="15" fontWeight="700">
          {done ? 'один шаг' : 'развилка'}
        </text>
      </Frame>
    );
  }
  if (kind === 'goal') {
    return (
      <Frame fill="#e3efe2">
        <rect x="70" y="40" width="180" height="140" rx="16" fill="#fff" />
        {[0, 1, 2].map((row) =>
          [0, 1, 2, 3].map((col) => (
            <rect
              key={`${row}-${col}`}
              x={88 + col * 38}
              y={62 + row * 32}
              width="28"
              height="22"
              rx="6"
              fill={done && row === 1 && col === 1 ? '#c4623e' : '#e3efe2'}
            />
          )),
        )}
      </Frame>
    );
  }
  if (kind === 'mot') {
    return (
      <Frame fill="#f6ddcf">
        {[0, 1, 2].map((i) => (
          <circle
            key={i}
            cx={90 + i * 70}
            cy="110"
            r="28"
            fill={done && i === 2 ? '#c4623e' : i === 2 || done ? '#fff' : '#e7d3c6'}
          />
        ))}
        <text x="70" y="180" fill="#3a2b24" fontSize="15" fontWeight="700">
          {done ? 'есть кому сказать' : 'третий день'}
        </text>
      </Frame>
    );
  }
  if (kind === 'flat') {
    return (
      <Frame fill="#e3efe2">
        <rect x="80" y="48" width="140" height="120" rx="8" fill="#fff" />
        <rect x="128" y="108" width="44" height="60" fill="#f6ddcf" />
        {done && <rect x="230" y="70" width="70" height="90" rx="8" fill="#fff" />}
        <text x="80" y="40" fill="#3a2b24" fontSize="15" fontWeight="700">
          {done ? 'претензия' : 'залог'}
        </text>
      </Frame>
    );
  }
  if (kind === 'family') {
    return (
      <Frame fill="#f6ddcf">
        <rect x="70" y="50" width="160" height="120" rx="8" fill="#fff" />
        <path d={done ? 'M150 50v120' : 'M110 50l80 120'} stroke="#c4623e" strokeWidth="4" />
        <text x="240" y="120" fill="#3a2b24" fontSize="15" fontWeight="700">
          {done ? 'в браке' : 'чья'}
        </text>
      </Frame>
    );
  }
  return (
    <Frame fill="#f3e6c8">
      <rect x="90" y="40" width="120" height="150" rx="8" fill="#fff" />
      <rect x="108" y="62" width="84" height="10" rx="5" fill="#3a2a24" />
      <rect x="108" y="84" width="60" height="8" rx="4" fill="#8a7166" />
      {done && (
        <path d="M230 90l16 16 28-32" fill="none" stroke="#6a8f72" strokeWidth="6" strokeLinecap="round" />
      )}
      <text x="108" y="160" fill="#3a2b24" fontSize="15" fontWeight="700">
        {done ? 'претензия' : 'чек'}
      </text>
    </Frame>
  );
}
