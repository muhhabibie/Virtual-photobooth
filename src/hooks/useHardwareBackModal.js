import { useEffect, useRef } from 'react';

/**
 * Integrates modal open/close state with the browser history stack so
 * pressing the mobile hardware/system Back button closes the modal
 * instead of navigating away from the current page.
 */
export function useHardwareBackModal(isOpen, onClose, modalId = 'modal') {
  const closedByPopstateRef = useRef(false);
  const pushedHistoryRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen) return;

    closedByPopstateRef.current = false;
    pushedHistoryRef.current = false;

    try {
      window.history.pushState({ __sirklen__: true, type: 'admin_modal', modalId }, '');
      pushedHistoryRef.current = true;
    } catch (_) {}

    const handlePopState = () => {
      if (pushedHistoryRef.current) {
        closedByPopstateRef.current = true;
        pushedHistoryRef.current = false;
        onCloseRef.current?.();
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      if (
        pushedHistoryRef.current &&
        !closedByPopstateRef.current &&
        window.history.state?.type === 'admin_modal' &&
        window.history.state?.modalId === modalId
      ) {
        try {
          window.history.back();
        } catch (_) {}
      }
      pushedHistoryRef.current = false;
    };
  }, [isOpen, modalId]);
}
