import React, { lazy, Suspense, useEffect, useState } from 'react';
import type { CharacterProfile } from '../../types';
import type { AvatarPerformanceDirection } from '../../utils/avatarPerformance';
import type { Live2DActionTrigger } from '../call/Live2DAvatarCanvas';

const AvatarStage = lazy(() => import('../call/VRMVideoCallStage'));
const IDLE_PERFORMANCE: AvatarPerformanceDirection = { emotion: 'neutral', gesture: 'idle', camera: 'medium', gaze: 'viewer', intensity: 0 };

class ReplayPortraitBoundary extends React.Component<{
  children: React.ReactNode;
  onError: (error: Error) => void;
}, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() { return { failed: true }; }

  componentDidCatch(error: Error) { this.props.onError(error); }

  render() { return this.state.failed ? null : this.props.children; }
}

export function ReplayVideoPortrait({ char, onError, fallback }: {
  char: CharacterProfile;
  onError: () => void;
  fallback: React.ReactNode;
}) {
  const model = char.videoAvatar;
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [wardrobe, setWardrobe] = useState<Live2DActionTrigger | null>(null);

  useEffect(() => {
    if (!model) onError();
  }, [model, onError]);

  const failModel = (error: unknown) => {
    console.warn('[LifeReplay] 视频模型渲染失败', model?.assetId, error);
    setFailed(true);
    onError();
  };

  const handleReady = () => {
    if (model?.format === 'live2d') {
      const outfit = model.actions.find(action => action.wardrobe && action.id === model.activeWardrobeActionId && action.permission !== 'blocked');
      if (outfit) setWardrobe(previous => ({ id: outfit.id, nonce: (previous?.nonce ?? 0) + 1, onError: failModel }));
    }
    setReady(true);
  };

  return <div className="relative h-full w-full overflow-hidden pointer-events-none" aria-hidden="true">
    {(!ready || failed || !model) && fallback}
    {model && !failed && <div className="absolute inset-0" style={{ opacity: ready ? 1 : 0 }}>
      <ReplayPortraitBoundary onError={failModel}>
        <Suspense fallback={null}>
          <AvatarStage characterName={char.name} model={model} motionState="idle"
            performance={IDLE_PERFORMANCE} companionMode framingEditable={false} maxFps={30} accentColor="#000000"
            externalManualAction={wardrobe} onModelReady={handleReady} onModelError={failModel} />
        </Suspense>
      </ReplayPortraitBoundary>
    </div>}
  </div>;
}
