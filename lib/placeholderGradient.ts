// Stands in for a real cover photo when a post has none yet — a few fixed
// gradients so the feed/carousel don't look uniform while photos get added.
const GRADIENTS = [
  "from-[#e6ebf3] to-[#8fa3c2]",
  "from-[#e1eee4] to-[#9dbca6]",
  "from-[#f6ead0] to-[#d6b98a]",
  "from-[#f6e3d6] to-[#cf9a83]",
];

export function placeholderGradientFor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (hash + seed.charCodeAt(i)) % GRADIENTS.length;
  return GRADIENTS[hash];
}
