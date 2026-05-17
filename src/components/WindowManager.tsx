import { useState, useEffect } from 'react';
import { AppWindow } from './Desktop';
import { WindowContent } from './WindowContent';
import { Minus, Square, X, Maximize2 } from 'lucide-react';

interface WindowManagerProps {
  windows: AppWindow[];
  onClose: (windowId: string) => void;
  onMinimize: (windowId: string) => void;
  onMaximize: (windowId: string) => void;
  onFocus: (windowId: string) => void;
  onUpdatePosition: (windowId: string, position: { x: number; y: number }) => void;
  onUpdateSize: (windowId: string, size: { width: number; height: number }) => void;
}

export const WindowManager = ({
  windows,
  onClose,
  onMinimize,
  onMaximize,
  onFocus,
  onUpdatePosition,
  onUpdateSize,
}: WindowManagerProps) => {
  const [isMobileViewport, setIsMobileViewport] = useState(false);
  const [dragData, setDragData] = useState<{
    windowId: string;
    isDragging: boolean;
    startPos: { x: number; y: number };
    startWindowPos: { x: number; y: number };
  } | null>(null);

  const [resizeData, setResizeData] = useState<{
    windowId: string;
    isResizing: boolean;
    startPos: { x: number; y: number };
    startSize: { width: number; height: number };
  } | null>(null);

  useEffect(() => {
    const updateViewport = () => setIsMobileViewport(globalThis.window.innerWidth < 640);
    updateViewport();
    globalThis.window.addEventListener('resize', updateViewport);
    return () => globalThis.window.removeEventListener('resize', updateViewport);
  }, []);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (dragData?.isDragging) {
        const deltaX = e.clientX - dragData.startPos.x;
        const deltaY = e.clientY - dragData.startPos.y;
        onUpdatePosition(dragData.windowId, {
          x: dragData.startWindowPos.x + deltaX,
          y: dragData.startWindowPos.y + deltaY,
        });
      }

      if (resizeData?.isResizing) {
        const deltaX = e.clientX - resizeData.startPos.x;
        const deltaY = e.clientY - resizeData.startPos.y;
        onUpdateSize(resizeData.windowId, {
          width: Math.max(320, resizeData.startSize.width + deltaX),
          height: Math.max(260, resizeData.startSize.height + deltaY),
        });
      }
    };

    const handleMouseUp = () => {
      setDragData(null);
      setResizeData(null);
    };

    if (dragData?.isDragging || resizeData?.isResizing) {
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
    }

    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
  }, [dragData, resizeData, onUpdatePosition, onUpdateSize]);

  const handleDragStart = (windowId: string, e: React.MouseEvent) => {
    const window = windows.find(w => w.id === windowId);
    if (!window) return;

    setDragData({
      windowId,
      isDragging: true,
      startPos: { x: e.clientX, y: e.clientY },
      startWindowPos: window.position,
    });
    onFocus(windowId);
  };

  const handleResizeStart = (windowId: string, e: React.MouseEvent) => {
    const window = windows.find(w => w.id === windowId);
    if (!window) return;

    e.stopPropagation();
    setResizeData({
      windowId,
      isResizing: true,
      startPos: { x: e.clientX, y: e.clientY },
      startSize: window.size,
    });
  };

  return (
    <>
      {windows.map((window) => (
        <div
          key={window.id}
          className={`absolute flex flex-col bg-white/10 backdrop-blur-xl rounded-xl border border-white/20 shadow-2xl overflow-hidden transition-all duration-200 ${
            window.isMinimized ? 'hidden' : ''
          }`}
          style={{
            left: window.isMaximized || isMobileViewport ? 0 : window.position.x,
            top: window.isMaximized || isMobileViewport ? (isMobileViewport ? 25 : 0) : window.position.y,
            width: window.isMaximized || isMobileViewport ? '100vw' : window.size.width,
            height: window.isMaximized || isMobileViewport ? (isMobileViewport ? 'calc(100dvh - 96px)' : '100vh') : window.size.height,
            maxWidth: '100vw',
            maxHeight: isMobileViewport ? 'calc(100dvh - 96px)' : '100vh',
            zIndex: window.zIndex,
          }}
          onClick={() => onFocus(window.id)}
        >
          {/* Window Header */}
          <div
            className="h-11 shrink-0 bg-black/60 border-b border-white/10 px-3 cursor-move flex items-center justify-between relative z-20"
            onMouseDown={(e) => !window.isMaximized && handleDragStart(window.id, e)}
          >
            <h3 className="text-white font-medium text-sm truncate pr-3">{window.title}</h3>
            <div className="flex shrink-0 items-center space-x-2">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onMinimize(window.id);
                }}
                className="h-7 w-7 inline-flex items-center justify-center hover:bg-white/20 rounded transition-colors cursor-pointer"
                aria-label={`Minimize ${window.title}`}
              >
                <Minus className="h-3 w-3 text-white" />
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onMaximize(window.id);
                }}
                className="h-7 w-7 inline-flex items-center justify-center hover:bg-white/20 rounded transition-colors cursor-pointer"
                aria-label={`${window.isMaximized ? 'Restore' : 'Maximize'} ${window.title}`}
              >
                {window.isMaximized ? <Square className="h-3 w-3 text-white" /> : <Maximize2 className="h-3 w-3 text-white" />}
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onClose(window.id);
                }}
                className="h-7 w-7 inline-flex items-center justify-center hover:bg-red-500/50 rounded transition-colors cursor-pointer"
                aria-label={`Close ${window.title}`}
              >
                <X className="h-3 w-3 text-white" />
              </button>
            </div>
          </div>

          {/* Window Content */}
          <div className="flex-1 min-h-0 overflow-hidden">
            <WindowContent window={window} />
          </div>

          {/* Resize Handle */}
          {!window.isMaximized && (
            <div
              className="absolute bottom-0 right-0 w-4 h-4 cursor-se-resize bg-white/20 hover:bg-white/30 transition-colors"
              onMouseDown={(e) => handleResizeStart(window.id, e)}
            />
          )}
        </div>
      ))}
    </>
  );
};
