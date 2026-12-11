import type { DecisionApiConfig } from '../types';
import { EMPTY_DECISION_PROFILE, normalizeApiCredential, normalizeDecision } from './apiConfigNormalize';
import { isDecisionApiReady, readSystemDecision, requestDecisionTable, type DecisionInputBlock, type DecisionQuestion } from './decisionApi';

// Keep the existing per-space backup entry, including its whole-value credential exclusion.
export const SPACE_DECISION_STORAGE = 'sully_gemini_decisions_key';
export interface SpaceDecisionSettings { followSystem: boolean; config: DecisionApiConfig }
export interface SpaceDecisionRoute { config: DecisionApiConfig; pool: 'space' | 'system' }

export function readSpaceDecisionSettings(): SpaceDecisionSettings {
    const stored = localStorage.getItem(SPACE_DECISION_STORAGE) ?? '';
    if (stored.trimStart().startsWith('{')) {
        try {
            const value = JSON.parse(stored);
            return { followSystem: value.followSystem === true, config: normalizeDecision(value.config) };
        } catch { /* A damaged profile cannot be used as a credential. */ }
    }
    const apiKey = stored.trimStart().startsWith('{') ? '' : normalizeApiCredential(stored);
    return { followSystem: false, config: { ...EMPTY_DECISION_PROFILE, format: 'gemini', apiKey } };
}

export function saveSpaceDecisionSettings(settings: SpaceDecisionSettings) {
    localStorage.setItem(SPACE_DECISION_STORAGE, JSON.stringify(settings));
    window.dispatchEvent(new Event(SPACE_DECISION_STORAGE));
}

export function readSpaceDecisionRoute(): SpaceDecisionRoute | undefined {
    const settings = readSpaceDecisionSettings();
    const system = readSystemDecision();
    const config = settings.followSystem ? system : settings.config;
    if (!isDecisionApiReady(config)) return undefined;
    return { config, pool: settings.followSystem ? 'system' : 'space' };
}

/** These hosts require a valid verdict for every question before applying any result. */
export async function requestSpaceDecisions(route: SpaceDecisionRoute, input: Record<string, unknown> | DecisionInputBlock[],
    questions: Record<string, DecisionQuestion>, signal?: AbortSignal) {
    const table = await requestDecisionTable(route.config, Array.isArray(input) ? input : JSON.stringify(input), questions,
        { signal, privateTransient: true, pool: route.pool });
    const result: Record<string, string | number> = {};
    for (const [name, question] of Object.entries(questions)) {
        const answer = table[name];
        if (question.type === 'choice' && answer?.type === 'choice' && typeof answer.choice === 'string' && Object.hasOwn(question.options, answer.choice)) {
            result[name] = answer.choice;
        } else if (question.type === 'yesno' && answer?.type === 'noul' && typeof answer.noul === 'number' && answer.noul >= 0 && answer.noul <= 1) {
            result[name] = answer.noul;
        } else throw new Error('决策 API 未返回有效裁决，请重试本轮');
    }
    return result;
}
