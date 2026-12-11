export type ReadingFormat = 'pdf' | 'md' | 'txt' | 'docx' | 'doc' | 'epub' | 'kanata';

export const readingSessionPrefix = (bookId: string) => 'readingRoom:session:' + encodeURIComponent(bookId) + ':';
export const readingSessionKey = (bookId: string, scope: string, charId: string) =>
  readingSessionPrefix(bookId) + encodeURIComponent(scope) + ':' + encodeURIComponent(charId);

export interface ReadingSection {
  text: string;
  title?: string;
  page?: number;
  image?: string;
}

export interface ReadingRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ReadingAnchor {
  section: number;
  endSection?: number;
  quote: string;
  start?: number;
  end?: number;
  rect?: ReadingRect;
  rects?: ReadingRect[];
  image?: string;
}

export interface ReadingNote {
  id: string;
  anchor: ReadingAnchor;
  authorId: string;
  authorName: string;
  text: string;
  createdAt: number;
  replyTo?: string;
  position?: number;
  allowFuture?: boolean;
}

export interface ReadingBook {
  id: string;
  title: string;
  author?: string;
  format: ReadingFormat;
  sections: ReadingSection[];
  notes: ReadingNote[];
  createdAt: number;
  sourceNovelId?: string;
  pdfAssetId?: string;
}

export type ReadingBookSummary = Omit<ReadingBook, 'sections' | 'notes'> & {
  sectionCount: number;
  noteCount: number;
};

export interface ReadingMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  anchor?: ReadingAnchor;
  citations?: number[];
  createdAt: number;
  allowFuture?: boolean;
  replyTo?: string;
  kind?: 'question' | 'review' | 'auto';
  position?: number;
}

export interface ReadingSession {
  id: string;
  bookId: string;
  charId: string;
  scope?: string;
  position: number;
  frequency: 'off' | 'low' | 'normal' | 'high';
  notes: ReadingNote[];
  messages: ReadingMessage[];
  updatedAt: number;
}
