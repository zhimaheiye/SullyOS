import React, { useRef } from 'react';
import type { CardDraft } from '../../utils/cardCreation';
import HtmlCard from './HtmlCard';

export default function CardDraftPreview({ cards }: { cards: CardDraft }) {
    const rows = useRef<Array<HTMLDivElement | null>>([]);
    return <div className="flex min-w-0 flex-col items-center gap-3">
        {cards.length > 1 && <nav aria-label="跳到本轮卡片" className="flex w-full flex-wrap gap-2">
            {cards.map((card, index) => <button key={index} type="button"
                className="max-w-full truncate rounded-lg border border-slate-300 px-2 py-1 text-xs"
                onClick={() => rows.current[index]?.scrollIntoView({ block: 'start' })}>
                {index + 1} · {card.textPreview.split('\n')[0].slice(0, 18)}
            </button>)}
        </nav>}
        {cards.map((card, index) => <div key={index} ref={node => { rows.current[index] = node; }} className="max-w-full">
            <HtmlCard key={card.html} html={card.html} />
        </div>)}
    </div>;
}
