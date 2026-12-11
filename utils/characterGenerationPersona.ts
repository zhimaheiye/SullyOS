import type { CharacterProfile } from '../types';

type PersonaSource = Pick<CharacterProfile, 'name'> & Partial<Pick<CharacterProfile, 'systemPrompt' | 'relationImpressions'>>;

export const RELATION_IMPRESSIONS_HEADING = '熟人印象 (Relationship Impressions)';

export function characterRelationImpressionText(char: PersonaSource): string {
    const relations = char.relationImpressions;
    if (relations?.enabled !== true || !Array.isArray(relations.entries)) return '';
    return relations.entries
        .filter(entry => typeof entry?.name === 'string' && typeof entry.impression === 'string' && entry.impression.trim())
        .map(entry => entry.name + '：' + entry.impression)
        .join('\n');
}

/** Compose a request only. The caller may supply its usual fallback or shortened base persona. */
export function getCharacterGenerationPersona(char: PersonaSource, basePersona = char.systemPrompt || ''): string {
    const impressions = characterRelationImpressionText(char);
    if (!impressions) return basePersona;
    return [basePersona, '### ' + RELATION_IMPRESSIONS_HEADING + '\n以下是' + char.name
        + '本人已形成的看法。按情境自然体现，只归这名角色知晓。\n' + impressions].filter(Boolean).join('\n\n');
}
