import { Component, lazy, Suspense, useEffect, useState } from 'react';
import type { ErrorInfo, ReactNode } from 'react';
import { AmbientBackdrop } from '../components/AmbientBackdrop';
import {
  detectQualityProfile,
  isWebGLAvailable,
  QualityProfile,
  QUALITY_SETTINGS,
} from './quality';

const SanctuaryScene = lazy(() => import('./SanctuaryScene'));

interface BoundaryProps {
  fallback: ReactNode;
  children: ReactNode;
}

interface BoundaryState {
  failed: boolean;
}

/**
 * A WebGL crash must never take the page down: it swaps back to the 2D backdrop.
 */
class SceneBoundary extends Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { failed: false };

  static getDerivedStateFromError(): BoundaryState {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    if (import.meta.env.DEV) {
      console.warn('[sanctuary] 3D scene failed, using the 2D backdrop.', error, info.componentStack);
    }
  }

  render(): ReactNode {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

interface ImmersiveSanctuaryProps {
  breathing?: boolean;
  breathingElapsed?: number;
  className?: string;
}

/**
 * The 3D sanctuary background. It renders nothing but the existing 2D backdrop
 * when WebGL is missing, when the user asked for reduced motion, or when the
 * 3D chunk fails to load.
 */
export function ImmersiveSanctuary({
  breathing = false,
  breathingElapsed = 0,
  className,
}: ImmersiveSanctuaryProps) {
  const [profile, setProfile] = useState<QualityProfile>('accessible');
  const [webgl, setWebgl] = useState(false);

  // Detection happens after mount so the server-rendered/static markup stays cheap.
  useEffect(() => {
    setWebgl(isWebGLAvailable());
    setProfile(detectQualityProfile());
  }, []);

  if (!webgl || profile === 'accessible') {
    return <AmbientBackdrop />;
  }

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[radial-gradient(120%_120%_at_50%_0%,#101b2c_0%,#070b14_62%)] ${className ?? ''}`}
    >
      <SceneBoundary fallback={<AmbientBackdrop />}>
        <Suspense fallback={<AmbientBackdrop />}>
          <SanctuaryScene
            profile={profile}
            breathing={breathing}
            breathingElapsed={breathingElapsed}
            onQualityChange={setProfile}
          />
        </Suspense>
      </SceneBoundary>
    </div>
  );
}

export { QUALITY_SETTINGS };
