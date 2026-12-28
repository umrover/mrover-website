// Millimetres, measured from the hinge. Key widths are in units of one letter key.
const KEY = 19;
const LEFT = 16.25;
const TOP = 18;
const ONES = (count: number): number[] => Array<number>(count).fill(1);
const ROWS = [
  Array<number>(17).fill(15 / 17),
  [...ONES(13), 2],
  [1.5, ...ONES(12), 1.5],
  [1.75, ...ONES(11), 2.25],
  [2.25, ...ONES(10), 2.75],
  [1.1, 1.1, 0.95, 0.95, 5, 0.95, 0.95, 1],
];

const rect = (x: number, y: number, width: number, height: number): string =>
  `M${x.toFixed(1)} ${y.toFixed(1)}h${width.toFixed(1)}v${height}h${(-width).toFixed(1)}z`;
const rowTop = (row: number): number => TOP + (row === 0 ? 0 : 14 + (row - 1) * KEY);

const KEYS = [
  ...ROWS.flatMap((widths, row) => {
    let x = LEFT;
    return widths.map((width) => {
      const key = rect(x + 1.2, rowTop(row), width * KEY - 2.4, row === 0 ? 11.6 : 16.6);
      x += width * KEY;
      return key;
    });
  }),
  ...[0, 1, 2].flatMap((column) =>
    [0, 1].map((half) => rect(LEFT + (12 + column) * KEY + 1.2, rowTop(5) + half * 8.8, KEY - 2.4, 7.8)),
  ),
].join("");

export function LaptopDeck() {
  return (
    <div className="laptop-deck">
      <svg viewBox="0 0 317.5 227">
        <path d="M10 13h297.5v117H10z" fill="#121214" />
        <path d={KEYS} fill="#2c2c30" stroke="#3b3b40" strokeWidth="0.8" strokeLinejoin="round" />
        <circle cx={LEFT + 6.75 * KEY} cy={rowTop(4) - 1.2} r="4" fill="#e2231a" />
        <path d="M98 134h36v11H98zM136 134h25v11h-25zM163 134h36v11h-36z" fill="#29292d" stroke="#3b3b40" />
        <path d="M98 135.5h36M163 135.5h36" stroke="#e2231a" strokeWidth="1.6" />
        <path d="M91 148h115v68H91z" fill="#19191c" stroke="#3b3b40" />
      </svg>
    </div>
  );
}
