import { useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface HomeSwipeShellProps {
  activePage: 0 | 1;
  onChangePage: (page: 0 | 1) => void;
  firstPage: ReactNode;
  secondPage: ReactNode;
}

const INTERACTIVE_SELECTOR =
  'button, a, input, textarea, select, label, video, iframe, [role="menu"], [role="dialog"]';

export function HomeSwipeShell({
  activePage,
  onChangePage,
  firstPage,
  secondPage,
}: HomeSwipeShellProps) {
  const [dragOffsetPx, setDragOffsetPx] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const gestureRef = useRef<{
    startX: number;
    startY: number;
    lockedAxis: 'horizontal' | 'vertical' | null;
    active: boolean;
  }>({
    startX: 0,
    startY: 0,
    lockedAxis: null,
    active: false,
  });

  function shouldIgnoreTarget(target: EventTarget | null): boolean {
    if (!(target instanceof Element)) return false;
    return Boolean(target.closest(INTERACTIVE_SELECTOR));
  }

  function startGesture(clientX: number, clientY: number, target: EventTarget | null) {
    if (shouldIgnoreTarget(target)) return;
    gestureRef.current = {
      startX: clientX,
      startY: clientY,
      lockedAxis: null,
      active: true,
    };
  }

  function moveGesture(clientX: number, clientY: number) {
    const g = gestureRef.current;
    if (!g.active) return;

    const dx = clientX - g.startX;
    const dy = clientY - g.startY;

    if (!g.lockedAxis) {
      if (Math.abs(dx) < 12 && Math.abs(dy) < 12) return;
      if (Math.abs(dx) > Math.abs(dy) * 1.3) {
        g.lockedAxis = 'horizontal';
        setIsDragging(true);
      } else {
        g.lockedAxis = 'vertical';
        return;
      }
    }

    if (g.lockedAxis === 'horizontal') {
      // Soft resistance at outer edges so the swipe feels natural.
      if ((activePage === 0 && dx > 0) || (activePage === 1 && dx < 0)) {
        setDragOffsetPx(dx * 0.25);
      } else {
        setDragOffsetPx(Math.max(-220, Math.min(220, dx)));
      }
    }
  }

  function endGesture(clientX: number) {
    const g = gestureRef.current;
    if (!g.active) return;

    const dx = clientX - g.startX;
    const wasHorizontal = g.lockedAxis === 'horizontal';
    g.active = false;
    g.lockedAxis = null;
    setIsDragging(false);
    setDragOffsetPx(0);

    if (!wasHorizontal) return;
    if (dx <= -60 && activePage === 0) {
      onChangePage(1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (dx >= 60 && activePage === 1) {
      onChangePage(0);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  function cancelGesture() {
    gestureRef.current.active = false;
    gestureRef.current.lockedAxis = null;
    setIsDragging(false);
    setDragOffsetPx(0);
  }

  const translateStyle = {
    transform: `translate3d(calc(${activePage === 0 ? '0%' : '-50%'} + ${dragOffsetPx}px), 0, 0)`,
    transition: isDragging
      ? 'none'
      : 'transform 340ms cubic-bezier(0.22, 1, 0.36, 1)',
  };

  return (
    <div
      className="relative w-full overflow-x-hidden select-auto"
      onTouchStart={(e) => {
        if (e.touches.length === 1) {
          startGesture(e.touches[0].clientX, e.touches[0].clientY, e.target);
        }
      }}
      onTouchMove={(e) => {
        if (e.touches.length === 1) {
          moveGesture(e.touches[0].clientX, e.touches[0].clientY);
        }
      }}
      onTouchEnd={(e) => {
        const touch = e.changedTouches[0];
        if (touch) {
          endGesture(touch.clientX);
        } else {
          cancelGesture();
        }
      }}
      onTouchCancel={cancelGesture}
      onPointerDown={(e) => {
        if (e.pointerType === 'mouse' && e.button === 0) {
          startGesture(e.clientX, e.clientY, e.target);
        }
      }}
      onPointerMove={(e) => {
        if (e.pointerType === 'mouse') {
          moveGesture(e.clientX, e.clientY);
        }
      }}
      onPointerUp={(e) => {
        if (e.pointerType === 'mouse') {
          endGesture(e.clientX);
        }
      }}
      onPointerCancel={cancelGesture}
    >
      <div className="flex w-[200%]" style={translateStyle}>
        <div className="w-1/2 shrink-0 min-w-0" aria-hidden={activePage !== 0}>
          {firstPage}
        </div>
        <div className="w-1/2 shrink-0 min-w-0" aria-hidden={activePage !== 1}>
          {secondPage}
        </div>
      </div>

      {/* Discrete floating swipe indicator so users can swipe or tap */}
      <nav
        aria-label="Alternar entre páginas iniciais"
        className="fixed bottom-5 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1 bg-surface/95 backdrop-blur-sm border border-brand/35 rounded-full px-2 py-1.5 shadow-card"
      >
        <button
          type="button"
          onClick={() => {
            onChangePage(0);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          aria-current={activePage === 0 ? 'page' : undefined}
          className={`min-h-[34px] px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap ${
            activePage === 0
              ? 'bg-brand-strong text-surface'
              : 'text-text-secondary hover:text-brand-strong hover:bg-brand-soft'
          }`}
        >
          {activePage === 1 && <ChevronLeft className="w-3.5 h-3.5" />}
          <span>Início</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onChangePage(1);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          aria-current={activePage === 1 ? 'page' : undefined}
          className={`min-h-[34px] px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap ${
            activePage === 1
              ? 'bg-brand-strong text-surface'
              : 'text-text-secondary hover:text-brand-strong hover:bg-brand-soft'
          }`}
        >
          <span>MAIS CÍLIOS</span>
          {activePage === 0 && <ChevronRight className="w-3.5 h-3.5" />}
        </button>
      </nav>
    </div>
  );
}
