// Publish and its schedule caret read as one pill: a shared background on the
// wrapper, with each half a transparent button that darkens on hover. Same
// height and type size as <Button size="sm">.
export const splitWrapperClass =
  "inline-flex items-stretch rounded-full bg-brand text-white font-bold text-sm";
export const splitMainClass =
  "rounded-l-full pl-4 pr-3 py-2 whitespace-nowrap transition-colors hover:bg-brand-dark disabled:opacity-50 disabled:cursor-not-allowed";
export const splitCaretClass =
  "flex items-center rounded-r-full border-l border-white/30 px-2.5 transition-colors hover:bg-brand-dark disabled:opacity-50 disabled:cursor-not-allowed [&_svg]:size-4";
