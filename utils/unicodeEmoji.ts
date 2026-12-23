// Keep flags, keycaps, skin tones and joined emoji together as one glyph.
const emojiAtom = String.raw`(?:(?![\p{Regional_Indicator}\p{Emoji_Modifier}])(?:\p{Emoji_Presentation}|\p{Extended_Pictographic})\uFE0F?\p{Emoji_Modifier}?)`;
const sequence = new RegExp(String.raw`[0-9#*]\uFE0F?\u20E3|\p{Regional_Indicator}{2}|\u{1F3F4}[\u{E0020}-\u{E007E}]+\u{E007F}|${emojiAtom}(?:\u200D${emojiAtom})*`, 'gu');

export function readEmojiGlyphs(value: unknown, limit: number): string[] | null {
  if (typeof value !== 'string' || value.length > limit * 64) return null;
  const glyphs = value.match(sequence);
  if (!glyphs || glyphs.length > limit || glyphs.join('') !== value.replace(/\s/gu, '')) return null;
  return glyphs;
}
