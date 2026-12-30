import { useEffect, useMemo, useReducer } from 'react';
import type { APIConfig } from '../types';
import { currentApiRotation, subscribeRotation } from '../utils/apiChannelRotation';
import { describeDialogueApi } from '../utils/characterApi';
import { getCheckPhoneApi, getRawCheckPhoneApiSlot, resolveCheckPhoneApi, subscribeCheckPhoneApi } from '../utils/checkPhoneApi';
import { subscribeLocalChatProvider } from '../utils/localChatProvider';
import { resolveTextTaskRoute } from '../utils/textTaskRoutes';

export function useCheckPhoneApi(mainApi: APIConfig) {
    const [slotRevision, refreshSlot] = useReducer((n: number) => n + 1, 0);
    const [routeRevision, refreshRoute] = useReducer((n: number) => n + 1, 0);
    useEffect(() => {
        const stopSlot = subscribeCheckPhoneApi(refreshSlot);
        const stopRotation = subscribeRotation(refreshRoute);
        const stopProvider = subscribeLocalChatProvider(refreshRoute);
        refreshSlot();
        return () => { stopSlot(); stopRotation(); stopProvider(); };
    }, []);

    const selection = useMemo(() => {
        const slot = getRawCheckPhoneApiSlot();
        const independent = getCheckPhoneApi(slot);
        return { slot, api: resolveCheckPhoneApi(independent, mainApi), label: independent ? '独立 API' : '主 API' };
    }, [mainApi, slotRevision]);

    return useMemo(() => {
        const route = resolveTextTaskRoute('checkPhone', selection.api);
        let summary = describeDialogueApi(selection.api);
        if (route.mainRotation) {
            const rotation = currentApiRotation();
            summary = ['轮询', rotation.unifiedName, rotation.problem].filter(Boolean).join(' · ');
        } else if (route.kind === 'chatgpt-local' || route.kind === 'chatgpt-cloud') {
            summary = [route.source, route.model, route.unavailableReason].filter(Boolean).join(' · ');
        }
        return { ...selection, route, summary };
    }, [selection, routeRevision]);
}
