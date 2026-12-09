import { useState, useEffect, useCallback, RefObject } from 'react';

export interface WorkspacePanelSizes {
  defaultLeftPct: number;
  defaultRightPct: number;
  verticalMediaRatio: number;
  verticalPlayerPct: number;
  timelineHeightPct: number;
}

export type ResizeHandleType =
  | 'default-left'
  | 'default-right'
  | 'vertical-media'
  | 'vertical-player'
  | 'timeline-height';

const STORAGE_KEY = 'obee_workspace_panel_sizes_v1';

export const DEFAULT_PANEL_SIZES: WorkspacePanelSizes = {
  defaultLeftPct: 28,
  defaultRightPct: 26,
  verticalMediaRatio: 0.55,
  verticalPlayerPct: 32.5,
  timelineHeightPct: 39,
};

const clamp = (val: number, min: number, max: number) => Math.max(min, Math.min(max, val));
const round1 = (val: number) => Number(val.toFixed(1));
const round3 = (val: number) => Number(val.toFixed(3));

function loadSavedPanelSizes(): WorkspacePanelSizes {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PANEL_SIZES;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return DEFAULT_PANEL_SIZES;

    let defaultLeftPct = Number.isFinite(parsed.defaultLeftPct)
      ? clamp(parsed.defaultLeftPct, 16, 46)
      : DEFAULT_PANEL_SIZES.defaultLeftPct;
    let defaultRightPct = Number.isFinite(parsed.defaultRightPct)
      ? clamp(parsed.defaultRightPct, 16, 46)
      : DEFAULT_PANEL_SIZES.defaultRightPct;

    // Ensure center video preview always has at least 26% width in default mode
    if (defaultLeftPct + defaultRightPct > 74) {
      const overflow = defaultLeftPct + defaultRightPct - 74;
      defaultLeftPct = round1(Math.max(16, defaultLeftPct - overflow / 2));
      defaultRightPct = round1(Math.max(16, defaultRightPct - overflow / 2));
    }

    const verticalMediaRatio = Number.isFinite(parsed.verticalMediaRatio)
      ? clamp(parsed.verticalMediaRatio, 0.25, 0.75)
      : DEFAULT_PANEL_SIZES.verticalMediaRatio;

    const verticalPlayerPct = Number.isFinite(parsed.verticalPlayerPct)
      ? clamp(parsed.verticalPlayerPct, 20, 56)
      : DEFAULT_PANEL_SIZES.verticalPlayerPct;

    const timelineHeightPct = Number.isFinite(parsed.timelineHeightPct)
      ? clamp(parsed.timelineHeightPct, 20, 62)
      : DEFAULT_PANEL_SIZES.timelineHeightPct;

    return {
      defaultLeftPct: round1(defaultLeftPct),
      defaultRightPct: round1(defaultRightPct),
      verticalMediaRatio: round3(verticalMediaRatio),
      verticalPlayerPct: round1(verticalPlayerPct),
      timelineHeightPct: round1(timelineHeightPct),
    };
  } catch {
    return DEFAULT_PANEL_SIZES;
  }
}

export function useWorkspacePanelSizes(
  workspaceRef: RefObject<HTMLDivElement | null>,
  onResetNotice?: (message: string) => void
) {
  const [panelSizes, setPanelSizes] = useState<WorkspacePanelSizes>(loadSavedPanelSizes);
  const [activeResizeHandle, setActiveResizeHandle] = useState<ResizeHandleType | null>(null);

  // Persist automatically whenever panel sizes change
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(panelSizes));
    } catch {
      // ignore storage quota errors
    }
  }, [panelSizes]);

  // Global pointer listeners while dragging any divider
  useEffect(() => {
    if (!activeResizeHandle) return;

    const isHorizontal = activeResizeHandle === 'timeline-height';
    const prevCursor = document.body.style.cursor;
    const prevUserSelect = document.body.style.userSelect;
    document.body.style.cursor = isHorizontal ? 'row-resize' : 'col-resize';
    document.body.style.userSelect = 'none';

    const handlePointerMove = (e: PointerEvent) => {
      const el = workspaceRef.current;
      if (!el) return;

      const rect = el.getBoundingClientRect();
      const computed = window.getComputedStyle(el);
      const padLeft = parseFloat(computed.paddingLeft) || 0;
      const padRight = parseFloat(computed.paddingRight) || 0;
      const padTop = parseFloat(computed.paddingTop) || 0;
      const padBottom = parseFloat(computed.paddingBottom) || 0;

      const innerLeft = rect.left + padLeft;
      const innerRight = rect.right - padRight;
      const innerTop = rect.top + padTop;
      const innerBottom = rect.bottom - padBottom;
      const innerW = Math.max(320, innerRight - innerLeft);
      const innerH = Math.max(260, innerBottom - innerTop);

      setPanelSizes((prev) => {
        switch (activeResizeHandle) {
          case 'default-left': {
            const rawPct = ((e.clientX - innerLeft) / innerW) * 100;
            const maxLeft = Math.min(46, 100 - prev.defaultRightPct - 26);
            return { ...prev, defaultLeftPct: round1(clamp(rawPct, 16, maxLeft)) };
          }
          case 'default-right': {
            const rawPct = ((innerRight - e.clientX) / innerW) * 100;
            const maxRight = Math.min(46, 100 - prev.defaultLeftPct - 26);
            return { ...prev, defaultRightPct: round1(clamp(rawPct, 16, maxRight)) };
          }
          case 'vertical-player': {
            const rawPct = ((innerRight - e.clientX) / innerW) * 100;
            return { ...prev, verticalPlayerPct: round1(clamp(rawPct, 20, 56)) };
          }
          case 'vertical-media': {
            const leftAreaW = Math.max(220, innerW * (1 - prev.verticalPlayerPct / 100) - 16);
            const rawRatio = (e.clientX - innerLeft - 4) / leftAreaW;
            return { ...prev, verticalMediaRatio: round3(clamp(rawRatio, 0.25, 0.75)) };
          }
          case 'timeline-height': {
            const rawPct = ((innerBottom - e.clientY) / innerH) * 100;
            return { ...prev, timelineHeightPct: round1(clamp(rawPct, 20, 62)) };
          }
          default:
            return prev;
        }
      });
    };

    const handlePointerUp = () => {
      setActiveResizeHandle(null);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);

    return () => {
      document.body.style.cursor = prevCursor;
      document.body.style.userSelect = prevUserSelect;
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [activeResizeHandle, workspaceRef]);

  const startResize = useCallback((handle: ResizeHandleType) => {
    setActiveResizeHandle(handle);
  }, []);

  const resetHandle = useCallback(
    (handle: ResizeHandleType) => {
      setPanelSizes((prev) => {
        switch (handle) {
          case 'default-left':
            return { ...prev, defaultLeftPct: DEFAULT_PANEL_SIZES.defaultLeftPct };
          case 'default-right':
            return { ...prev, defaultRightPct: DEFAULT_PANEL_SIZES.defaultRightPct };
          case 'vertical-media':
            return { ...prev, verticalMediaRatio: DEFAULT_PANEL_SIZES.verticalMediaRatio };
          case 'vertical-player':
            return { ...prev, verticalPlayerPct: DEFAULT_PANEL_SIZES.verticalPlayerPct };
          case 'timeline-height':
            return { ...prev, timelineHeightPct: DEFAULT_PANEL_SIZES.timelineHeightPct };
          default:
            return prev;
        }
      });

      if (onResetNotice) {
        const labels: Record<ResizeHandleType, string> = {
          'default-left': 'Lebar panel Media direset ke default',
          'default-right': 'Lebar panel Detail direset ke default',
          'vertical-media': 'Proporsi Media & Detail direset ke default',
          'vertical-player': 'Lebar Pratinjau Vertikal direset ke default',
          'timeline-height': 'Tinggi Timeline direset ke default',
        };
        onResetNotice(labels[handle]);
      }
    },
    [onResetNotice]
  );

  return {
    panelSizes,
    activeResizeHandle,
    startResize,
    resetHandle,
  };
}
