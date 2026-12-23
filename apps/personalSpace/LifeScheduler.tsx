import { useEffect, useRef } from 'react';
import { useOS } from '../../context/OSContext';
import { isManualRelayEnabled } from '../../utils/manualModelRelay';

export default function LifeScheduler() {
  const { isDataLoaded, apiConfig, userProfile } = useOS();
  const current = useRef({ api: apiConfig, user: userProfile });
  current.current = { api: apiConfig, user: userProfile };
  useEffect(() => {
    if (!isDataLoaded) return;
    const controller = new AbortController();
    const { signal } = controller;
    let busy = false;
    const tick = async () => {
      if (busy || signal.aborted || document.visibilityState === 'hidden' || isManualRelayEnabled()) return;
      busy = true;
      try {
        const [{ claimPersonalSpaceActivity, settlePersonalSpaceActivity }, { listSpaces, hasSpaceClock }] = await Promise.all([
          import('../../utils/personalSpace/lifeClock'), import('../../utils/personalSpace/store'),
        ]);
        const spaces = await listSpaces();
        if (!spaces.some(space => !space.archived)) return;
        try {
          const { captureCurrentRoomImpressions, readLifeSituation } = await import('../../utils/personalSpace/lifeWhereabouts');
          await captureCurrentRoomImpressions(await readLifeSituation(new Date(), [], { spaces }), signal);
        } catch {
          // A missed room observation does not stop an already configured activity.
        }
        if (!await hasSpaceClock()) return;
        const claim = await claimPersonalSpaceActivity(signal);
        if (!claim) return;
        try {
          const { runPersonalSpaceActivity } = await import('../../utils/personalSpace/lifeActivity');
          await runPersonalSpaceActivity({ ...claim, ...current.current, signal, background: true });
          await settlePersonalSpaceActivity(claim.spaceId, claim.charId, false, signal);
        } catch {
          if (!signal.aborted) {
            await settlePersonalSpaceActivity(claim.spaceId, claim.charId, true, signal);
          }
        }
      } catch {
        // A restore or a closed page can invalidate this tick. Existing records remain untouched.
      } finally {
        busy = false;
      }
    };
    void tick();
    const interval = window.setInterval(tick, 60_000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      controller.abort();
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [isDataLoaded]);
  return null;
}
