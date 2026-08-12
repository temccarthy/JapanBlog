// Stands in for a real cover photo when a post has none yet — a few fixed
// gradients so the feed/carousel don't look uniform while photos get added.
const GRADIENTS = [
  "from-[#cfe4fb] to-[#6fa8dc]",
  "from-[#c7f0e4] to-[#8fd9c4]",
  "from-[#ffe9ae] to-[#ffd873]",
  "from-[#ffd2c2] to-[#ff9f80]",
];

export function placeholderGradientFor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (hash + seed.charCodeAt(i)) % GRADIENTS.length;
  return GRADIENTS[hash];
}
