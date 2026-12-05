import * as React from 'react';
import { cn } from '@/lib/utils';

interface SpeechBubbleProps {
  text: string;
  className?: string;
}

export const SpeechBubble: React.FC<SpeechBubbleProps> = ({ text, className }) => {
  return (
    <div className={cn(
      'relative min-w-[18rem] max-w-[26rem] rounded-[28px] border px-5 py-3 text-left text-sm font-medium shadow-2xl shadow-slate-900/10 backdrop-blur-sm',
      className
    )} style={{ color: 'var(--card-foreground)', backgroundColor: 'var(--card)', borderColor: 'var(--border)' }}>
      <div className="break-words whitespace-pre-wrap">{text}</div>
      <div
        className="absolute right-[-0.55rem] top-1/2 h-3 w-3 -translate-y-1/2 rotate-45 border"
        style={{ backgroundColor: 'var(--card)', borderColor: 'var(--border)' }}
      />
    </div>
  );
};
