import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X } from 'lucide-react';

export interface ToastMessage {
  id: string;
  message: string;
  type?: 'join' | 'leave' | 'presenting' | 'all_voted' | 'locked' | 'info';
}

interface ToastFeedProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export const ToastFeed: React.FC<ToastFeedProps> = ({ toasts, onDismiss }) => {
  return (
    <div
      aria-live="polite"
      className="fixed top-4 right-4 z-50 flex flex-col gap-2 max-w-xs w-full pointer-events-none"
    >
      <AnimatePresence>
        {toasts.map((t) => {
          return (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: -12, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.95 }}
              transition={{ duration: 0.2 }}
              className="pointer-events-auto bg-zinc-900/95 text-white backdrop-blur-md px-3.5 py-2.5 rounded-2xl shadow-xl border border-zinc-800 flex items-center justify-between gap-2.5"
            >
              <span className="text-xs font-semibold leading-snug break-words">
                {t.message}
              </span>
              <button
                type="button"
                onClick={() => onDismiss(t.id)}
                className="p-1 rounded-md text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
};
