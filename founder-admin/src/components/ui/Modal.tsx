import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useDialog } from '../../hooks/useDialog.ts';

export function Modal({
  open,
  title,
  onClose,
  children,
  labelledBy = 'dialog-title',
  presentation = 'center',
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  labelledBy?: string;
  presentation?: 'center' | 'sheet';
}) {
  const ref = useDialog(open, onClose);
  const reduced = useReducedMotion();
  return createPortal(
    <AnimatePresence>
      {open ? (
        <motion.div
          className={presentation === 'sheet' ? 'modal-backdrop is-sheet' : 'modal-backdrop'}
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) onClose();
          }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <motion.div
            ref={ref}
            className={presentation === 'sheet' ? 'modal-card is-sheet' : 'modal-card'}
            role="dialog"
            aria-modal="true"
            aria-labelledby={labelledBy}
            initial={reduced ? false : { y: 28, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={reduced ? undefined : { y: 16, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 420, damping: 34 }}
          >
            <button type="button" className="modal-close" onClick={onClose}>Close</button>
            <h2 id={labelledBy}>{title}</h2>
            {children}
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}
