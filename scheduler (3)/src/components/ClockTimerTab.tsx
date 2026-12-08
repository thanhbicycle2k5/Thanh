import * as React from 'react';
import { Alarm } from '../types';
import { CLOCK_TIMER_ID, getNextAlarmDate } from '../lib/alarms';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { AlarmClock, Clock3, Maximize2, Minimize2, Play, Square } from 'lucide-react';

type ClockTimerMode = 'clock' | 'countdown';

type ClockTimerTabProps = {
  alarms: Alarm[];
  language: 'en' | 'vi';
  onChange: (alarms: Alarm[]) => void;
  onRequestNotification: () => void;
};

function padTime(value: number): string {
  return String(value).padStart(2, '0');
}

function getLocalTime(date: Date): string {
  return `${padTime(date.getHours())}:${padTime(date.getMinutes())}`;
}

function AnalogClock({ hours, minutes, seconds, className }: {
  hours: number;
  minutes: number;
  seconds: number;
  className?: string;
}) {
  const hourAngle = ((hours % 12) + minutes / 60) * 30;
  const minuteAngle = (minutes + seconds / 60) * 6;
  const secondAngle = seconds * 6;

  return (
    <svg viewBox="0 0 200 200" className={cn('h-44 w-44 drop-shadow-sm', className)} role="img" aria-label={`${padTime(hours)}:${padTime(minutes)}:${padTime(seconds)}`}>
      <circle cx="100" cy="100" r="94" className="fill-background stroke-border" strokeWidth="2" />
      {Array.from({ length: 60 }, (_, index) => (
        <line
          key={index}
          x1="100"
          y1={index % 5 === 0 ? 13 : 17}
          x2="100"
          y2={index % 5 === 0 ? 25 : 21}
          transform={`rotate(${index * 6} 100 100)`}
          className={index % 5 === 0 ? 'stroke-foreground/70' : 'stroke-muted-foreground/35'}
          strokeWidth={index % 5 === 0 ? 2 : 1}
          strokeLinecap="round"
        />
      ))}
      {Array.from({ length: 12 }, (_, index) => {
        const angle = ((index + 1) * 30 - 90) * Math.PI / 180;
        const x = 100 + Math.cos(angle) * 69;
        const y = 100 + Math.sin(angle) * 69;
        return (
          <text
            key={index}
            x={x}
            y={y}
            className="fill-foreground text-[11px] font-semibold"
            dominantBaseline="middle"
            textAnchor="middle"
          >
            {index + 1}
          </text>
        );
      })}
      <line
        x1="100" y1="100" x2="100" y2="57"
        transform={`rotate(${hourAngle} 100 100)`}
        className="stroke-foreground"
        strokeWidth="5"
        strokeLinecap="round"
      />
      <line
        x1="100" y1="100" x2="100" y2="37"
        transform={`rotate(${minuteAngle} 100 100)`}
        className="stroke-foreground/80"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <line
        x1="100" y1="111" x2="100" y2="29"
        transform={`rotate(${secondAngle} 100 100)`}
        className="stroke-red-500"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <circle cx="100" cy="100" r="4" className="fill-red-500" />
    </svg>
  );
}

export function ClockTimerTab({ alarms, language, onChange, onRequestNotification }: ClockTimerTabProps) {
  const isVietnamese = language === 'vi';
  const scheduledTimer = alarms.find((alarm) => alarm.id === CLOCK_TIMER_ID && alarm.enabled && alarm.oneTimeAt);
  const [now, setNow] = React.useState(() => new Date());
  const [mode, setMode] = React.useState<ClockTimerMode>(scheduledTimer?.timerMode ?? 'clock');
  const [clockTime, setClockTime] = React.useState(() => scheduledTimer?.time ?? getLocalTime(new Date(Date.now() + 60 * 60 * 1000)));
  const [hours, setHours] = React.useState('0');
  const [minutes, setMinutes] = React.useState('5');
  const [seconds, setSeconds] = React.useState('0');
  const [isFullscreen, setIsFullscreen] = React.useState(false);
  const durationHours = Math.min(99, Number(hours) || 0);
  const durationMinutes = Math.min(59, Number(minutes) || 0);
  const durationSeconds = Math.min(59, Number(seconds) || 0);

  React.useEffect(() => {
    const intervalId = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(intervalId);
  }, []);

  React.useEffect(() => {
    if (!scheduledTimer) return;
    setMode(scheduledTimer.timerMode ?? 'clock');
    setClockTime(scheduledTimer.time);
  }, [scheduledTimer?.id, scheduledTimer?.oneTimeAt, scheduledTimer?.time, scheduledTimer?.timerMode]);

  React.useEffect(() => {
    if (!isFullscreen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsFullscreen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isFullscreen]);

  const remainingSeconds = scheduledTimer?.oneTimeAt
    ? Math.max(0, Math.ceil((Date.parse(scheduledTimer.oneTimeAt) - now.getTime()) / 1000))
    : null;
  const isCountdownFace = scheduledTimer?.timerMode === 'countdown' || (!scheduledTimer && mode === 'countdown');
  const faceSeconds = isCountdownFace && remainingSeconds !== null
    ? remainingSeconds
    : isCountdownFace
      ? durationHours * 3600 + durationMinutes * 60 + durationSeconds
      : now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
  const faceHours = Math.floor(faceSeconds / 3600);
  const faceMinutes = Math.floor((faceSeconds % 3600) / 60);
  const faceRemainderSeconds = faceSeconds % 60;

  const startTimer = () => {
    if (mode === 'clock' && !/^([01]\d|2[0-3]):[0-5]\d$/.test(clockTime)) return;
    const target = mode === 'clock'
      ? getNextAlarmDate(clockTime)
      : new Date(Date.now() + (durationHours * 3600 + durationMinutes * 60 + durationSeconds) * 1000);
    const duration = durationHours * 3600 + durationMinutes * 60 + durationSeconds;
    if (mode === 'countdown' && duration <= 0) return;

    const timer: Alarm = {
      id: CLOCK_TIMER_ID,
      label: mode === 'clock'
        ? (isVietnamese ? 'Chuông đến giờ' : 'Time alarm')
        : (isVietnamese ? 'Đếm ngược hoàn tất' : 'Countdown complete'),
      time: getLocalTime(target),
      repeatDays: [],
      enabled: true,
      oneTimeAt: target.toISOString(),
      timerMode: mode,
    };
    onChange([timer]);
    onRequestNotification();
  };

  const cancelTimer = () => onChange(alarms.filter((alarm) => alarm.id !== CLOCK_TIMER_ID));
  const clockDateLabel = isCountdownFace
    ? (isVietnamese ? 'Thời lượng còn lại' : 'Time remaining')
    : now.toLocaleDateString(isVietnamese ? 'vi-VN' : 'en-US', { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <div className="space-y-3">
      <div className="group/clock-face relative flex flex-col items-center gap-2">
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="absolute right-0 top-0 z-10 hidden h-8 w-8 rounded-lg text-muted-foreground opacity-0 transition-opacity [@media(hover:hover)]:inline-flex group-hover/clock-face:opacity-100 group-focus-within/clock-face:opacity-100"
          onClick={() => setIsFullscreen(true)}
          aria-label={isVietnamese ? 'Phóng to đồng hồ toàn màn hình' : 'Expand clock to fullscreen'}
          title={isVietnamese ? 'Toàn màn hình' : 'Fullscreen'}
        >
          <Maximize2 className="h-4 w-4" />
        </Button>
        <button
          type="button"
          className="cursor-zoom-in rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          onClick={() => setIsFullscreen(true)}
          aria-label={isVietnamese ? 'Chạm để phóng to đồng hồ' : 'Open fullscreen clock'}
          title={isVietnamese ? 'Chạm để phóng to' : 'Open fullscreen clock'}
        >
          <AnalogClock hours={faceHours} minutes={faceMinutes} seconds={faceRemainderSeconds} />
        </button>
        <div className="font-mono text-2xl font-semibold tabular-nums tracking-widest">
          {padTime(faceHours)}:{padTime(faceMinutes)}:{padTime(faceRemainderSeconds)}
        </div>
        <p className="text-[11px] text-muted-foreground">{clockDateLabel}</p>
      </div>

      <div className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
        <Button
          type="button"
          size="sm"
          variant={mode === 'clock' ? 'secondary' : 'ghost'}
          className={cn('h-8 rounded-lg text-xs', mode === 'clock' && 'bg-background shadow-sm')}
          onClick={() => setMode('clock')}
        >
          <Clock3 className="mr-1.5 h-3.5 w-3.5" />
          {isVietnamese ? 'Giờ cụ thể' : 'Clock time'}
        </Button>
        <Button
          type="button"
          size="sm"
          variant={mode === 'countdown' ? 'secondary' : 'ghost'}
          className={cn('h-8 rounded-lg text-xs', mode === 'countdown' && 'bg-background shadow-sm')}
          onClick={() => setMode('countdown')}
        >
          <AlarmClock className="mr-1.5 h-3.5 w-3.5" />
          {isVietnamese ? 'Đếm ngược' : 'Countdown'}
        </Button>
      </div>

      {mode === 'clock' ? (
        <label className="flex items-center justify-between gap-3 rounded-xl border border-border bg-muted/30 px-3 py-2">
          <span className="text-xs font-medium">{isVietnamese ? 'Chuông lúc' : 'Ring at'}</span>
          <Input
            type="time"
            value={clockTime}
            onChange={(event) => setClockTime(event.target.value)}
            required
            className="w-32 bg-background"
            aria-label={isVietnamese ? 'Chọn giờ báo chuông' : 'Choose alarm time'}
          />
        </label>
      ) : (
        <div className="grid grid-cols-3 gap-2">
          {[
            { label: isVietnamese ? 'Giờ' : 'Hours', value: hours, set: setHours, max: 99 },
            { label: isVietnamese ? 'Phút' : 'Minutes', value: minutes, set: setMinutes, max: 59 },
            { label: isVietnamese ? 'Giây' : 'Seconds', value: seconds, set: setSeconds, max: 59 },
          ].map(({ label, value, set, max }) => (
            <label key={label} className="space-y-1 text-center">
              <span className="text-[10px] text-muted-foreground">{label}</span>
              <Input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={String(max).length}
                value={value}
                onChange={(event) => set(event.target.value.replace(/\D/g, '').slice(0, String(max).length))}
                onBlur={() => set(String(Math.min(max, Number(value) || 0)))}
                className="h-9 bg-background text-center font-mono"
                aria-label={label}
              />
            </label>
          ))}
        </div>
      )}

      {scheduledTimer && (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-[#107C41]/30 bg-[#107C41]/5 px-3 py-2 text-xs">
          <span className="font-medium">
            {scheduledTimer.timerMode === 'countdown'
              ? (isVietnamese ? `Còn ${padTime(Math.floor((remainingSeconds ?? 0) / 3600))}:${padTime(Math.floor(((remainingSeconds ?? 0) % 3600) / 60))}:${padTime((remainingSeconds ?? 0) % 60)}` : `Remaining ${padTime(Math.floor((remainingSeconds ?? 0) / 3600))}:${padTime(Math.floor(((remainingSeconds ?? 0) % 3600) / 60))}:${padTime((remainingSeconds ?? 0) % 60)}`)
              : (isVietnamese ? `Chuông lúc ${scheduledTimer.time}` : `Alarm set for ${scheduledTimer.time}`)}
          </span>
          <Button type="button" size="xs" variant="ghost" className="h-7 px-2 text-muted-foreground" onClick={cancelTimer}>
            <Square className="mr-1 h-3 w-3" />
            {isVietnamese ? 'Hủy' : 'Cancel'}
          </Button>
        </div>
      )}

      <Button
        type="button"
        className="h-10 w-full rounded-xl font-semibold"
        onClick={startTimer}
        disabled={mode === 'clock'
          ? !/^([01]\d|2[0-3]):[0-5]\d$/.test(clockTime)
          : durationHours + durationMinutes + durationSeconds === 0}
      >
        <Play className="mr-2 h-4 w-4" />
        {mode === 'clock'
          ? (isVietnamese ? 'Đặt giờ chuông' : 'Set alarm')
          : (isVietnamese ? 'Bắt đầu đếm ngược' : 'Start countdown')}
      </Button>

      {isFullscreen && (
        <div
          className="fixed inset-0 z-[10001] flex min-h-[100dvh] flex-col items-center justify-center gap-5 bg-background p-6 text-foreground"
          role="dialog"
          aria-modal="true"
          aria-label={isVietnamese ? 'Đồng hồ toàn màn hình' : 'Fullscreen clock'}
          onClick={(event) => {
            if (event.target === event.currentTarget) setIsFullscreen(false);
          }}
        >
          <Button
            type="button"
            size="icon"
            variant="outline"
            className="absolute right-4 top-4 h-11 w-11 rounded-full sm:right-8 sm:top-8"
            onClick={() => setIsFullscreen(false)}
            aria-label={isVietnamese ? 'Thu nhỏ đồng hồ' : 'Exit fullscreen clock'}
            title={isVietnamese ? 'Thu nhỏ' : 'Exit fullscreen'}
          >
            <Minimize2 className="h-5 w-5" />
          </Button>
          <AnalogClock
            hours={faceHours}
            minutes={faceMinutes}
            seconds={faceRemainderSeconds}
            className="h-[min(72vw,65vh)] w-[min(72vw,65vh)] sm:h-[min(65vh,38rem)] sm:w-[min(65vh,38rem)]"
          />
          <div className="text-center">
            <div className="font-mono text-5xl font-semibold tabular-nums tracking-widest sm:text-7xl">
              {padTime(faceHours)}:{padTime(faceMinutes)}:{padTime(faceRemainderSeconds)}
            </div>
            <p className="mt-3 text-sm text-muted-foreground">{clockDateLabel}</p>
            {scheduledTimer && (
              <p className="mt-2 text-sm font-medium text-[#107C41]">
                {scheduledTimer.timerMode === 'countdown'
                  ? (isVietnamese ? 'Đang đếm ngược' : 'Countdown running')
                  : (isVietnamese ? `Chuông lúc ${scheduledTimer.time}` : `Alarm set for ${scheduledTimer.time}`)}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
