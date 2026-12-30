import React from 'react';
import { splitStoryMaskedText, type StoryMaskRule } from '../../utils/sideStoryMask';

export function SideStoryChatCard({ text, incomplete }: { text: string; incomplete: boolean }) {
    const [open, setOpen] = React.useState(false);
    const firstLine = text.trimStart().slice(0, 100).split('\n', 1)[0].replace(/^#{1,6}\s+/, '').trim();
    return <details className="w-64 max-w-full overflow-hidden rounded-2xl border border-fuchsia-200 bg-white text-slate-800 shadow-sm"
        onToggle={event => setOpen(event.currentTarget.open)}>
        <summary className="cursor-pointer bg-fuchsia-50 px-4 py-3 text-xs font-bold text-fuchsia-800">
            虚构番外{incomplete && ' · 未完'}
            <span className="mt-1 block truncate font-serif text-sm text-slate-800">{firstLine || '番外正文'}</span>
        </summary>
        {open && <div className="max-h-[50vh] overflow-y-auto overscroll-contain border-t border-fuchsia-100 p-4">
            {text ? <StoryText text={text} words={[]} streaming={false} /> : '正文不可用'}
        </div>}
    </details>;
}

/** Small React-only Markdown reader. All model text is escaped by React; no raw HTML or links execute. */
export const MaskedText: React.FC<{ text: string; words: StoryMaskRule[]; streaming?: boolean }> = ({ text, words, streaming = false }) => <>{splitStoryMaskedText(text, words, streaming).map((part, index) => part.kind === 'text'
    ? <React.Fragment key={index}>{part.text}</React.Fragment>
    : part.kind === 'replacement' ? <span key={index} data-story-replacement="" className="break-words whitespace-pre-wrap">{part.text}</span>
    : <span key={index} aria-hidden="true" data-story-blank="" style={{ display: 'inline-block', width: `${part.widthEm}em`, maxWidth: '100%', height: '1em', verticalAlign: '-0.08em', userSelect: 'none' }} />)}</>;
const inline = (line: string, words: StoryMaskRule[], streaming = false) => line.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g).map((part, index, parts) => {
    const last = streaming && index === parts.length - 1;
    if (part.startsWith('**') && part.endsWith('**')) return <strong key={index}><MaskedText text={part.slice(2, -2)} words={words} streaming={last} /></strong>;
    if (part.startsWith('*') && part.endsWith('*')) return <em key={index}><MaskedText text={part.slice(1, -1)} words={words} streaming={last} /></em>;
    if (part.startsWith('`') && part.endsWith('`')) return <code key={index} className="rounded bg-slate-100 px-1"><MaskedText text={part.slice(1, -1)} words={words} streaming={last} /></code>;
    const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part);
    if (link) return <span key={index}><MaskedText text={`${link[1]}（${link[2]}）`} words={words} streaming={last} /></span>;
    return <React.Fragment key={index}><MaskedText text={part} words={words} streaming={last} /></React.Fragment>;
});
export const StoryText: React.FC<{ text: string; words: StoryMaskRule[]; streaming: boolean }> = ({ text, words, streaming }) => {
    let fenced = false;
    const lines = text.split('\n');
    return <div className="space-y-2 break-words text-sm leading-7 text-slate-800">
        {lines.map((line, index) => {
            const last = streaming && index === lines.length - 1;
            if (/^\s*```/.test(line)) { fenced = !fenced; return <div key={index} className="h-1" />; }
            if (fenced) return <pre key={index} className="overflow-x-auto whitespace-pre-wrap rounded bg-slate-100 px-2 font-mono text-xs"><MaskedText text={line || ' '} words={words} streaming={last} /></pre>;
            if (!line.trim()) return <div key={index} className="h-2" />;
            const heading = /^(#{1,3})\s+(.+)$/.exec(line);
            if (heading) return <h4 key={index} className={`font-bold ${heading[1].length === 1 ? 'text-lg' : 'text-base'}`}>{inline(heading[2], words, last)}</h4>;
            if (/^\s*>\s?/.test(line)) return <blockquote key={index} className="border-l-2 border-fuchsia-300 pl-3 text-slate-600">{inline(line.replace(/^\s*>\s?/, ''), words, last)}</blockquote>;
            if (/^\s*[-*]\s+/.test(line)) return <p key={index} className="pl-3">• {inline(line.replace(/^\s*[-*]\s+/, ''), words, last)}</p>;
            return <p key={index} className="whitespace-pre-wrap">{inline(line, words, last)}</p>;
        })}
    </div>;
};
