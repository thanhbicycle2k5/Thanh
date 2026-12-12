import * as React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '@/lib/utils';
import { SpeechBubble } from './SpeechBubble';

interface SpeechBubbleOverlayProps {
  text: string;
  duration?: number;
  className?: string;
  onClose?: () => void;
  actionLabel?: string;
  onAction?: () => void;
}

export const SpeechBubbleOverlay: React.FC<SpeechBubbleOverlayProps> = ({
  text,
  duration = 5000,
  className,
  onClose,
  actionLabel,
  onAction,
}) => {
  const [visible, setVisible] = React.useState(true);

  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      setVisible(false);
      onClose?.();
    }, duration);

    return () => window.clearTimeout(timer);
  }, [duration, onClose]);

  if (!visible) {
    return null;
  }

  const handleAction = () => {
    onAction?.();
    setVisible(false);
    onClose?.();
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, y: 12, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -12, scale: 0.96 }}
        transition={{ duration: 0.22, ease: 'easeOut' }}
        className={cn(onAction ? 'pointer-events-auto' : 'pointer-events-none', 'relative z-50', className)}
      >
        <SpeechBubble text={text} className={actionLabel ? 'pb-11' : undefined} />
        {actionLabel && onAction && (
          <button
            type="button"
            className="pointer-events-auto absolute bottom-2 left-5 rounded-md bg-cyan-500 px-2.5 py-1 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-300"
            onClick={handleAction}
          >
            {actionLabel}
          </button>
        )}
      </motion.div>
    </AnimatePresence>
  );
};
