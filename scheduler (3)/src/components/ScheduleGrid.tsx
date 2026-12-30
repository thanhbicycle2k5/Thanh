import * as React from 'react';
import { 
  format, 
  addDays, 
  isSameDay,
  getISOWeek,
} from 'date-fns';
import { Plan, PlanColor, Language, Theme, TaskApplyMode } from '../types';
import { cn } from '@/lib/utils';
import { Plus, Edit2, Trash2, Clock3, Share2, ExternalLink, Clipboard, Copy, Maximize2 } from 'lucide-react';
import { Solar } from 'lunar-javascript';
import { translations } from '../lib/i18n';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { toJpeg, toPng } from 'html-to-image';
import { toast } from 'sonner';
import { jsPDF } from 'jspdf';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { START_MINUTE_OPTIONS, doPlanTimesOverlap, formatPlanTime, getPlanDurationMinutes, getPlanEndMinutes, getProfessionalTaskLayouts, getTopmostNonOverlappingPlans } from '../lib/taskTime';
import { getColorForClickCount } from '../lib/taskColor';
import { createAppliedOccurrencePlan, getAppliedOccurrenceDateKeys } from '../lib/taskRecurrence';
import { getTaskClipboardText, parsePlainTask, type CopiedTask } from '../lib/taskClipboard';
import type { SharedScheduleLink } from '../lib/firebase';
import { getLocalDateKey, getPlanLocalDateKey } from '../lib/streak';

const WEEK_DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
export type WeekDay = (typeof WEEK_DAYS)[number];
type ScheduleViewMode = 'hourly' | 'professional';
const SCHEDULE_VIEW_MODE_KEY = 'task2goal_schedule_view_mode_v1';
const PROFESSIONAL_HOUR_HEIGHT = 64;
type ExportPreview = {
  dataUrl: string;
  objectUrl: string;
  blob: Blob;
  filename: string;
  kind: 'image' | 'pdf';
};
type SharedScheduleResult = { id: string; url: string };
type PendingMove = {
  plan: Plan;
  conflictingPlan: Plan;
  targetDay: string;
  targetHour: number;
};

const COLOR_MAP: Record<PlanColor, string> = {
  default: 'grayscale',
  green: 'text-[#000]',
  yellow: 'text-[#000]',
  gray: 'text-[#fff]',
  red: 'text-[#fff]',
  blue: 'text-[#fff]',
  pink: 'text-[#000]',
  purple: 'text-[#fff]',
  orange: 'text-[#000]',
};

const PLAN_BACKGROUND_COLORS: Record<PlanColor, string> = {
  default: '#FFFFFF',
  green: '#92D050',
  yellow: '#FFFF00',
  gray: '#7F7F7F',
  red: '#FF0000',
  blue: '#0070C0',
  pink: '#FF69B4',
  purple: '#A855F7',
  orange: '#F97316',
};

const TASK_COLOR_OPTIONS: PlanColor[] = ['default', 'yellow', 'orange', 'red', 'pink', 'purple', 'blue'];

const isMobileViewport = () => typeof window !== 'undefined'
  && window.matchMedia('(max-width: 768px)').matches;

const hexToRgba = (hex: string, alpha: number) => {
  const safeHex = hex.replace('#', '');
  const normalized = safeHex.length === 3
    ? safeHex.split('').map((char) => char + char).join('')
    : safeHex;

  const bigint = Number.parseInt(normalized, 16);
  const r = (bigint >> 16) & 255;
  const g = (bigint >> 8) & 255;
  const b = bigint & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

async function shareOrOpenFile(blob: Blob, filename: string, objectUrl: string) {
  const file = new File([blob], filename, { type: blob.type });
  if (navigator.share && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename });
      return;
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
    }
  }
  window.open(objectUrl, '_blank', 'noopener,noreferrer');
}

async function copyText(text: string) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch {
    }
  }

  const input = document.createElement('textarea');
  input.value = text;
  input.setAttribute('readonly', '');
  input.style.position = 'fixed';
  input.style.opacity = '0';
  document.body.appendChild(input);
  input.select();
  const copied = document.execCommand('copy');
  input.remove();
  if (!copied) throw new Error('Clipboard is unavailable');
}

const TASK_CLIPBOARD_TYPE = 'application/x-task2goal-task';
let recentlyCopiedTask: CopiedTask | null = null;

async function copyPlan(plan: Plan) {
  const text = getTaskClipboardText(plan);
  const payload: CopiedTask = {
    title: plan.title,
    startMinute: plan.startMinute ?? 0,
    endMinute: plan.endMinute ?? 0,
    duration: plan.duration,
    color: plan.color,
    notes: plan.notes,
  };

  if (navigator.clipboard?.write && typeof ClipboardItem !== 'undefined') {
    try {
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/plain': new Blob([text], { type: 'text/plain' }),
          [TASK_CLIPBOARD_TYPE]: new Blob([JSON.stringify(payload)], { type: TASK_CLIPBOARD_TYPE }),
        }),
      ]);
      recentlyCopiedTask = payload;
      return;
    } catch {
    }
  }

  await copyText(text);
  recentlyCopiedTask = payload;
}

async function readCopiedTask() {
  if (navigator.clipboard?.read) {
    try {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        if (item.types.includes(TASK_CLIPBOARD_TYPE)) {
          const blob = await item.getType(TASK_CLIPBOARD_TYPE);
          return JSON.parse(await blob.text()) as CopiedTask;
        }
      }
    } catch {
    }
  }

  if (navigator.clipboard?.readText) {
    try {
      const task = parsePlainTask(await navigator.clipboard.readText());
      if (task) return task;
    } catch {
    }
  }

  return recentlyCopiedTask;
}

async function shareLinkOrCopy(url: string) {
  if (navigator.share) {
    await navigator.share({ title: 'Task2Goal', text: 'Lịch Task2Goal được chia sẻ', url });
    return;
  }
  await copyText(url);
}

interface ScheduleCellProps {
  dayKey: string;
  dayIndex: number;
  hour: number;
  plan?: Plan;
  isPartOfPreviousPlan: boolean;
  day: Date;
  handleUnifiedClick: (date: Date, hour: number, existingPlan?: Plan | null) => void;
  handlePasteTask: (date: Date, hour: number) => void;
  showPasteAction: boolean;
  handleShowPasteAction: (cellKey: string) => void;
  handleOpenEdit: (plan: Plan, e: React.MouseEvent) => void;
  handlePlanClick: (e: React.MouseEvent<HTMLDivElement>) => void;
  handlePlanPointerDown: (plan: Plan, e: React.PointerEvent<HTMLDivElement>) => void;
  handlePlanPointerMove: (e: React.PointerEvent<HTMLDivElement>) => void;
  handlePlanPointerUp: (e: React.PointerEvent<HTMLDivElement>) => void;
  handlePlanTouchStart: (plan: Plan, e: React.TouchEvent<HTMLDivElement>) => void;
  handlePlanTouchMove: (e: React.TouchEvent<HTMLDivElement>) => void;
  handlePlanTouchEnd: (e: React.TouchEvent<HTMLDivElement>) => void;
  isDragging: boolean;
  isDropTarget: boolean;
  dropTargetHour: number | null;
  t: (key: keyof typeof translations.en) => string;
  boardOpacity: number;
  quickEditEnabled?: boolean;
}

const ScheduleCell = React.memo(function ScheduleCell({
  dayKey,
  dayIndex,
  hour,
  plan,
  isPartOfPreviousPlan,
  day,
  handleUnifiedClick,
  handlePasteTask,
  showPasteAction,
  handleShowPasteAction,
  handleOpenEdit,
  handlePlanClick,
  handlePlanPointerDown,
  handlePlanPointerMove,
  handlePlanPointerUp,
  handlePlanTouchStart,
  handlePlanTouchMove,
  handlePlanTouchEnd,
  isDragging,
  isDropTarget,
  dropTargetHour,
  t,
  boardOpacity,
  quickEditEnabled = false,
}: ScheduleCellProps) {
  const longPressTimer = React.useRef<number | null>(null);

  if (isPartOfPreviousPlan) return null;

  const effectiveBoardOpacity = boardOpacity === 0 ? 0.12 : Math.min(1, Math.max(0, boardOpacity));
  const cellBackground = plan
    ? PLAN_BACKGROUND_COLORS[plan.color]
    : `color-mix(in srgb, var(--card) ${effectiveBoardOpacity * 100}%, transparent)`;
  const showTaskTimes = Boolean((plan?.startMinute ?? 0) > 0 || (plan?.endMinute ?? 0) > 0);
  const rowSpan = plan ? plan.duration + ((plan.endMinute ?? 0) > 0 ? 1 : 0) : 1;

  return (
    <td
      data-schedule-cell="true"
      data-day={dayKey}
      data-hour={hour}
      rowSpan={rowSpan}
      className={cn(
        "border p-0 relative group cursor-pointer transition-colors duration-150 border-border",
        plan ? COLOR_MAP[plan.color] : "hover:bg-transparent",
        plan?.color === 'gray' && !plan.isSkipped && "ring-2 ring-inset ring-slate-300 dark:ring-white/80",
        isDropTarget && "ring-2 ring-inset ring-primary"
      )}
      style={{
        backgroundColor: cellBackground,
        background: cellBackground,
        backgroundImage: 'none',
        borderColor: 'var(--border)',
      }}
      onClick={() => handleUnifiedClick(day, hour, plan ?? null)}
      onContextMenu={(e) => {
        if (plan) return;
        if (isMobileViewport() && !quickEditEnabled) {
          e.preventDefault();
          return;
        }
        e.preventDefault();
        handleShowPasteAction(`${dayKey}#${hour}`);
      }}
      onTouchStart={() => {
        if (plan || (isMobileViewport() && !quickEditEnabled)) return;
        longPressTimer.current = window.setTimeout(() => handleShowPasteAction(`${dayKey}#${hour}`), 600);
      }}
      onTouchEnd={() => {
        if (longPressTimer.current !== null) window.clearTimeout(longPressTimer.current);
      }}
      onTouchCancel={() => {
        if (longPressTimer.current !== null) window.clearTimeout(longPressTimer.current);
      }}
    >
      {plan ? (
        <div
          data-schedule-plan
          className={cn("w-full h-full p-1.5 text-[10px] md:text-xs font-bold flex flex-col items-center justify-center text-center relative leading-tight gap-0.5 cursor-grab touch-pan-x touch-pan-y select-none", showTaskTimes && "pt-4 pb-4", isDragging && "cursor-grabbing opacity-60")}
          onPointerDown={(e) => handlePlanPointerDown(plan, e)}
          onPointerMove={handlePlanPointerMove}
          onPointerUp={handlePlanPointerUp}
          onPointerCancel={handlePlanPointerUp}
          onTouchStart={(e) => handlePlanTouchStart(plan, e)}
          onTouchMove={handlePlanTouchMove}
          onTouchEnd={handlePlanTouchEnd}
          onTouchCancel={handlePlanTouchEnd}
          onContextMenu={(e) => e.preventDefault()}
          onClick={handlePlanClick}
        >
          {showTaskTimes && (
            <span className="absolute left-1 top-0.5 text-[8px] md:text-[9px] font-black tracking-wide opacity-80">
              {formatPlanTime(plan.startHour, plan.startMinute ?? 0)}
            </span>
          )}
          {showTaskTimes && (
            <span className="absolute bottom-0.5 left-1 text-[8px] md:text-[9px] font-black tracking-wide opacity-80">
              {formatPlanTime(plan.startHour + plan.duration, plan.endMinute ?? 0)}
            </span>
          )}
          <span className={cn(plan.title === '' && "italic opacity-30", plan.isSkipped && "line-through")}>
            {plan.title || t('enterTask')}
          </span>
          {getPlanDurationMinutes(plan) > 60 && (
            <span className="text-[9px] opacity-50">{Number((getPlanDurationMinutes(plan) / 60).toFixed(2))}{t('hours_suffix')}</span>
          )}
          {plan.notes && (
            <span className="absolute top-0.5 left-0.5 w-1.5 h-1.5 rounded-full bg-current opacity-40" title={plan.notes} />
          )}
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              if (isMobileViewport() && !quickEditEnabled) {
                e.stopPropagation();
                return;
              }
              handleOpenEdit(plan, e);
            }}
            className="absolute bottom-0.5 right-0.5 opacity-0 group-hover:opacity-100 transition-opacity duration-150 bg-muted/40 p-1 rounded hover:bg-muted/60"
            aria-label="Chỉnh sửa task"
          >
            <Edit2 className="w-2 md:w-3 h-2 md:h-3" />
          </button>
        </div>
      ) : (
        <div className="w-full h-full flex items-center justify-center opacity-10 group-hover:opacity-20 transition-opacity">
          <Plus className="w-4 md:w-5 h-4 md:h-5 text-muted-foreground" />
          {showPasteAction && (
            <button
              type="button"
              className="absolute inset-1 z-10 flex items-center justify-center gap-1 rounded-md bg-primary px-1 text-[10px] font-bold text-primary-foreground opacity-100 shadow"
              onClick={(e) => {
                e.stopPropagation();
                handlePasteTask(day, hour);
              }}
            >
              <Clipboard className="h-3 w-3" />
              <span>Dán task</span>
            </button>
          )}
        </div>
      )}
      {isDropTarget && dropTargetHour !== null && (
        <div
          className="pointer-events-none absolute left-0 right-0 z-10 h-1 -translate-y-1/2 rounded-full bg-primary shadow-[0_0_0_2px_color-mix(in_srgb,var(--primary)_25%,transparent)]"
          style={{
            top: plan
                ? `${Math.min(100, Math.max(0, ((dropTargetHour - hour) / rowSpan) * 100))}%`
              : '0%',
          }}
        />
      )}
    </td>
  );
});

interface ScheduleGridProps {
  currentWeekStart: Date;
  plans: Plan[];
  onAddPlan: (plan: Plan) => void;
  onUpdatePlan: (plan: Partial<Plan> & Pick<Plan, 'id'>, options?: { suppressCompletionToast?: boolean }) => void | Promise<void>;
  onDeletePlan: (id: string) => Promise<void>;
  onPlanTurnGreen?: (plan: Plan) => void;
  language: Language;
  theme: Theme;
  startHour: number;
  endHour: number;
  boardOpacity?: number;
  showLunarCalendar: boolean;
  allPlans?: Plan[];
  quickEditEnabled?: boolean;
  sharedLinks?: SharedScheduleLink[];
  onCreateShare?: (
    startWeek: Date,
    endWeek: Date,
    plans: Plan[],
    scheduleViewMode: ScheduleViewMode,
  ) => Promise<SharedScheduleResult>;
  onCancelShare?: (shareId: string) => Promise<void>;
}

function ScheduleGridComponent({ 
  currentWeekStart, 
  plans, 
  onAddPlan, 
  onUpdatePlan, 
  onDeletePlan,
  onPlanTurnGreen,
  language,
  theme,
  startHour,
  endHour,
  boardOpacity = 1,
  showLunarCalendar,
  allPlans = plans,
  quickEditEnabled = false,
  sharedLinks = [],
  onCreateShare,
  onCancelShare,
}: ScheduleGridProps) {

  const t = React.useCallback((key: keyof typeof translations.en) => translations[language][key], [language]);
  const dayLabels = React.useMemo(() => [t('monday'), t('tuesday'), t('wednesday'), t('thursday'), t('friday'), t('saturday'), t('sunday')], [t]);
  const dayShortLabels = React.useMemo(() => [t('mon'), t('tue'), t('wed'), t('thu'), t('fri'), t('sat'), t('sun')], [t]);
  const [scheduleViewMode, setScheduleViewMode] = React.useState<ScheduleViewMode>(() => {
    try {
      return window.localStorage.getItem(SCHEDULE_VIEW_MODE_KEY) === 'professional'
        ? 'professional'
        : 'hourly';
    } catch (error) {
      console.warn('Unable to read the saved schedule view mode:', error);
      return 'hourly';
    }
  });
  const [isScheduleModeVisible, setIsScheduleModeVisible] = React.useState(() => window.innerWidth >= 768);
  const scheduleGridRef = React.useRef<HTMLDivElement>(null);
  const [currentTime, setCurrentTime] = React.useState(() => new Date());

  React.useEffect(() => {
    const scheduleGrid = scheduleGridRef.current;
    if (!scheduleGrid) return;
    const mainScrollContainer = document.getElementById('main-scroll-container');

    let touchStart: { x: number; y: number } | null = null;
    let previousScrollTop = mainScrollContainer?.scrollTop ?? 0;
    let upwardScrollDistance = 0;
    const handleTouchStart = (event: TouchEvent) => {
      if (window.innerWidth >= 768 || event.touches.length !== 1) {
        touchStart = null;
        return;
      }

      const target = event.target;
      if (
        !(target instanceof Element)
        || target.closest('button, a, input, textarea, select, [role="button"], [data-schedule-plan], [data-schedule-mode-controls]')
      ) {
        touchStart = null;
        return;
      }

      const touch = event.touches[0];
      touchStart = { x: touch.clientX, y: touch.clientY };
    };
    const handleTouchEnd = (event: TouchEvent) => {
      if (!touchStart) return;
      const touch = event.changedTouches[0];
      const deltaX = Math.abs(touch.clientX - touchStart.x);
      const deltaY = touch.clientY - touchStart.y;
      touchStart = null;

      if (deltaY >= 18 && deltaY > deltaX) {
        setIsScheduleModeVisible(true);
      } else if (deltaY <= -18 && -deltaY > deltaX) {
        setIsScheduleModeVisible(false);
      }
    };
    const handleTouchCancel = () => {
      touchStart = null;
    };
    const handleScroll = () => {
      if (!mainScrollContainer || window.innerWidth >= 768) return;
      const currentScrollTop = mainScrollContainer.scrollTop;
      const scrollDelta = currentScrollTop - previousScrollTop;
      upwardScrollDistance = scrollDelta > 0 ? upwardScrollDistance + scrollDelta : 0;
      previousScrollTop = currentScrollTop;

      if (upwardScrollDistance >= 12) {
        setIsScheduleModeVisible(false);
        upwardScrollDistance = 0;
      }
    };
    const handleResize = () => {
      previousScrollTop = mainScrollContainer?.scrollTop ?? 0;
      upwardScrollDistance = 0;
      setIsScheduleModeVisible(window.innerWidth >= 768);
    };

    scheduleGrid.addEventListener('touchstart', handleTouchStart, { passive: true });
    scheduleGrid.addEventListener('touchend', handleTouchEnd, { passive: true });
    scheduleGrid.addEventListener('touchcancel', handleTouchCancel, { passive: true });
    mainScrollContainer?.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', handleResize);
    return () => {
      scheduleGrid.removeEventListener('touchstart', handleTouchStart);
      scheduleGrid.removeEventListener('touchend', handleTouchEnd);
      scheduleGrid.removeEventListener('touchcancel', handleTouchCancel);
      mainScrollContainer?.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  React.useEffect(() => {
    try {
      window.localStorage.setItem(SCHEDULE_VIEW_MODE_KEY, scheduleViewMode);
    } catch (error) {
      console.warn('Unable to save the schedule view mode:', error);
    }
  }, [scheduleViewMode]);

  React.useEffect(() => {
    const timer = window.setInterval(() => setCurrentTime(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const getLunarLabel = React.useCallback((date: Date) => {
    try {
      const solar = Solar.fromYmd(date.getFullYear(), date.getMonth() + 1, date.getDate());
      const lunar = solar.getLunar();
      return `${lunar.getDay()}/${lunar.getMonth()}`;
    } catch {
      return '';
    }
  }, []);

  const HOURS = React.useMemo(
    () => Array.from({ length: endHour - startHour + 1 }, (_, i) => i + startHour),
    [startHour, endHour]
  );

  const [editingPlan, setEditingPlan] = React.useState<Plan | null>(null);
  const [isDialogOpen, setIsDialogOpen] = React.useState(false);
  const [notePreviewPlan, setNotePreviewPlan] = React.useState<Plan | null>(null);
  const [grayTaskToResolve, setGrayTaskToResolve] = React.useState<Plan | null>(null);
  const [pasteActionCell, setPasteActionCell] = React.useState<string | null>(null);
  const professionalCellLongPressRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    if (!pasteActionCell) return;

    const timer = window.setTimeout(() => {
      setPasteActionCell(null);
    }, 4000);

    return () => window.clearTimeout(timer);
  }, [pasteActionCell]);
  const [newTitle, setNewTitle] = React.useState('');
  const [newColor, setNewColor] = React.useState<PlanColor>('yellow');
  const [newStartMinute, setNewStartMinute] = React.useState<number>(0);
  const [newEndMinute, setNewEndMinute] = React.useState<number>(0);
  const [newDuration, setNewDuration] = React.useState(1);
  const [newApplyMode, setNewApplyMode] = React.useState<TaskApplyMode>('none');
  const [newApplyDays, setNewApplyDays] = React.useState<NonNullable<Plan['applyDays']>>([]);
  const [newApplyWeekInterval, setNewApplyWeekInterval] = React.useState<number>(0);
  const [newApplyWeekDays, setNewApplyWeekDays] = React.useState<NonNullable<Plan['applyWeekDays']>>([]);
  const [newApplyUntil, setNewApplyUntil] = React.useState<string | undefined>(undefined);
  const [newNotes, setNewNotes] = React.useState('');
  const [expandedNotesOpen, setExpandedNotesOpen] = React.useState(false);
  const [expandedNotesDraft, setExpandedNotesDraft] = React.useState('');
  const [allowTextInput, setAllowTextInput] = React.useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = React.useState(false);
  const scheduleTableRef = React.useRef<HTMLTableElement>(null);
  const scheduleHeaderScrollRef = React.useRef<HTMLDivElement>(null);
  const scheduleBodyScrollRef = React.useRef<HTMLDivElement>(null);
  const scheduleHorizontalSyncFrameRef = React.useRef<number | null>(null);
  const scheduleHorizontalSyncTargetRef = React.useRef<HTMLDivElement | null>(null);
  React.useEffect(() => () => {
    if (scheduleHorizontalSyncFrameRef.current !== null) {
      window.cancelAnimationFrame(scheduleHorizontalSyncFrameRef.current);
    }
  }, []);
  const withScheduleExportHeader = React.useCallback(async <T,>(capture: () => Promise<T>): Promise<T> => {
    const header = scheduleTableRef.current?.querySelector('thead');
    header?.classList.remove('hidden');
    try {
      return await capture();
    } finally {
      header?.classList.add('hidden');
    }
  }, []);
  const [isExporting, setIsExporting] = React.useState(false);
  const [exportPreview, setExportPreview] = React.useState<ExportPreview | null>(null);
  const [shareDialogOpen, setShareDialogOpen] = React.useState(false);
  const [shareEndWeek, setShareEndWeek] = React.useState(format(currentWeekStart, 'yyyy-MM-dd'));
  const [shareLink, setShareLink] = React.useState('');
  const [shareId, setShareId] = React.useState('');
  const [isSharing, setIsSharing] = React.useState(false);
  const [draggingPlanId, setDraggingPlanId] = React.useState<string | null>(null);
  const [dragTarget, setDragTarget] = React.useState<{ day: string; hour: number } | null>(null);
  const dragTargetRef = React.useRef<{ day: string; hour: number } | null>(null);
  const [pendingMove, setPendingMove] = React.useState<PendingMove | null>(null);
  const dragStateSuppressClick = React.useRef(false);
  const dragStateRef = React.useRef<{
    plan: Plan;
    pointerId: number;
    startX: number;
    startY: number;
    clientX: number;
    clientY: number;
    element: HTMLDivElement;
    timer: number;
    isDragging: boolean;
  } | null>(null);

  const closeExportPreview = React.useCallback(() => {
    setExportPreview((preview) => {
      if (preview) URL.revokeObjectURL(preview.objectUrl);
      return null;
    });
  }, []);

  const confirmExportPreview = React.useCallback(() => {
    if (!exportPreview) return;
    const link = document.createElement('a');
    link.href = exportPreview.objectUrl;
    link.download = exportPreview.filename;
    link.click();
    toast.success(`Đã tải ${exportPreview.filename}`);
    const objectUrl = exportPreview.objectUrl;
    setExportPreview(null);
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  }, [closeExportPreview, exportPreview]);

  const startOfMonday = React.useCallback((date: Date) => {
    const d = new Date(date);
    const day = (d.getDay() + 6) % 7;
    d.setDate(d.getDate() - day);
    d.setHours(0, 0, 0, 0);
    return d;
  }, []);

  const currentTaskWeekIndex = React.useMemo(() => {
    const baseDate = editingPlan ? new Date(editingPlan.date) : new Date();
    return getISOWeek(baseDate);
  }, [editingPlan]);

  const displayWeekTarget = React.useMemo(() => {
    return currentTaskWeekIndex + Math.max(0, newApplyWeekInterval);
  }, [currentTaskWeekIndex, newApplyWeekInterval]);

  const defaultApplyUntilDate = React.useMemo(() => {
    if (editingPlan?.date) {
      return format(new Date(editingPlan.date), 'yyyy-MM-dd');
    }
    return '';
  }, [editingPlan?.date]);

  React.useEffect(() => {
    if (newApplyMode === 'day' && !newApplyUntil) {
      setNewApplyUntil(defaultApplyUntilDate);
    }
    if (newApplyMode === 'week' && !newApplyUntil) {
      setNewApplyUntil(defaultApplyUntilDate);
    }
  }, [defaultApplyUntilDate, newApplyMode, newApplyUntil]);

  const daysOfCurrentWeek = React.useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => addDays(currentWeekStart, i));
  }, [currentWeekStart]);

  const visiblePlans = React.useMemo(() => getTopmostNonOverlappingPlans(plans), [plans]);
  const professionalTaskLayouts = React.useMemo(() => getProfessionalTaskLayouts(plans), [plans]);
  const professionalTaskMap = React.useMemo(() => {
    const map = new Map<string, typeof professionalTaskLayouts>();
    professionalTaskLayouts.forEach((layout) => {
      const key = `${layout.dayKey}#${layout.plan.startHour}`;
      const tasks = map.get(key) ?? [];
      tasks.push(layout);
      map.set(key, tasks);
    });
    return map;
  }, [professionalTaskLayouts]);

  const occupiedHoursMap = React.useMemo(() => {
    const map = new Map<string, boolean>();
    visiblePlans.forEach((plan) => {
      const dayKey = getPlanLocalDateKey(plan.date);
      if (!dayKey) return;
      const occupiedEndHour = plan.startHour + plan.duration + ((plan.endMinute ?? 0) > 0 ? 1 : 0);
      for (let hour = plan.startHour + 1; hour < occupiedEndHour; hour += 1) {
        map.set(`${dayKey}#${hour}`, true);
      }
    });
    return map;
  }, [visiblePlans]);

  const pendingPlanClick = React.useRef<{
    planId: string;
    timer: number;
    clickCount: number;
    onSingleClick: () => void;
    onDoubleClick: () => void;
  } | null>(null);

  React.useEffect(() => () => {
    if (pendingPlanClick.current) {
      window.clearTimeout(pendingPlanClick.current.timer);
    }
  }, []);

  React.useEffect(() => {
    if (!isDialogOpen) return;

    if (typeof window === 'undefined') return;

    const isMobile = window.matchMedia('(max-width: 767px)').matches;
    if (!isMobile) {
      setAllowTextInput(true);
      return;
    }

    setAllowTextInput(false);

    const timer = window.setTimeout(() => {
      const activeElement = document.activeElement as HTMLElement | null;
      if (activeElement instanceof HTMLInputElement || activeElement instanceof HTMLTextAreaElement || activeElement instanceof HTMLButtonElement) {
        activeElement.blur();
      }
    }, 0);

    return () => window.clearTimeout(timer);
  }, [isDialogOpen]);

  React.useEffect(() => {
    const mainScrollContainer = document.getElementById('main-scroll-container');
    if (!draggingPlanId) {
      document.body.removeAttribute('data-task-dragging');
      return;
    }

    document.body.setAttribute('data-task-dragging', 'true');
    if (!mainScrollContainer) return;

    const previousOverflowY = mainScrollContainer.style.overflowY;
    mainScrollContainer.style.overflowY = 'hidden';
    return () => {
      document.body.removeAttribute('data-task-dragging');
      mainScrollContainer.style.overflowY = previousOverflowY;
    };
  }, [draggingPlanId]);

  const handleTextFieldInteraction = React.useCallback(() => {
    if (typeof window === 'undefined') return;

    const isMobile = window.matchMedia('(max-width: 767px)').matches;
    if (isMobile) {
      setAllowTextInput(true);
    }
  }, []);

  const handleTitlePointerDown = React.useCallback((event: React.PointerEvent<HTMLInputElement>) => {
    if (typeof window === 'undefined' || !window.matchMedia('(max-width: 767px)').matches) return;

    setAllowTextInput(true);
    const input = event.currentTarget;
    window.requestAnimationFrame(() => input.focus());
  }, []);

  const getScheduleTarget = React.useCallback((clientX: number, clientY: number) => {
    const element = document.elementFromPoint(clientX, clientY);
    const cell = element?.closest('td[data-schedule-cell="true"]') as HTMLTableCellElement | null;
    if (!cell?.dataset.day) return null;

    const rows = document.querySelectorAll<HTMLTableRowElement>('tbody tr[data-schedule-hour]');
    let low = 0;
    let high = rows.length - 1;
    let row: HTMLTableRowElement | undefined;
    while (low <= high) {
      const middle = Math.floor((low + high) / 2);
      const candidate = rows[middle];
      const rect = candidate.getBoundingClientRect();
      if (clientY < rect.top) {
        high = middle - 1;
      } else if (clientY >= rect.bottom) {
        low = middle + 1;
      } else {
        row = candidate;
        break;
      }
    }
    if (!row?.dataset.scheduleHour) return null;

    return {
      day: cell.dataset.day,
      hour: Number(row.dataset.scheduleHour),
    };
  }, []);

  const updateDragTarget = React.useCallback((clientX: number, clientY: number) => {
    const target = getScheduleTarget(clientX, clientY);
    const previous = dragTargetRef.current;
    if (previous?.day === target?.day && previous?.hour === target?.hour) return;
    dragTargetRef.current = target;
    setDragTarget(target);
  }, [getScheduleTarget]);

  const clearDragTarget = React.useCallback(() => {
    if (dragTargetRef.current === null) return;
    dragTargetRef.current = null;
    setDragTarget(null);
  }, []);

  const autoScrollWhileDragging = React.useCallback((clientX: number, clientY: number) => {
    const scheduleContainer = document.getElementById('schedule-scroll-container');
    const mainScrollContainer = document.getElementById('main-scroll-container');
    const edgeSize = 64;
    const scrollStep = 14;

    if (scheduleContainer) {
      const rect = scheduleContainer.getBoundingClientRect();
      if (clientX < rect.left + edgeSize) {
        scheduleContainer.scrollLeft -= scrollStep;
      } else if (clientX > rect.right - edgeSize) {
        scheduleContainer.scrollLeft += scrollStep;
      }
      const canScrollScheduleVertically = scheduleContainer.scrollHeight > scheduleContainer.clientHeight + 1;
      if (canScrollScheduleVertically && clientY >= rect.top && clientY <= rect.bottom) {
        if (clientY < rect.top + edgeSize) {
          scheduleContainer.scrollTop -= scrollStep;
        } else if (clientY > rect.bottom - edgeSize) {
          scheduleContainer.scrollTop += scrollStep;
        }
      }
    }

    if (mainScrollContainer && scheduleContainer) {
      const canScrollScheduleVertically = scheduleContainer.scrollHeight > scheduleContainer.clientHeight + 1;
      const rect = mainScrollContainer.getBoundingClientRect();
      if (!canScrollScheduleVertically && clientY < rect.top + edgeSize) {
        mainScrollContainer.scrollTop -= scrollStep;
      } else if (!canScrollScheduleVertically && clientY > rect.bottom - edgeSize) {
        mainScrollContainer.scrollTop += scrollStep;
      }
    }
  }, []);

  React.useEffect(() => {
    if (!draggingPlanId) return;

    const timer = window.setInterval(() => {
      const state = dragStateRef.current;
      if (!state?.isDragging) return;
      autoScrollWhileDragging(state.clientX, state.clientY);
      updateDragTarget(state.clientX, state.clientY);
    }, 50);

    return () => window.clearInterval(timer);
  }, [autoScrollWhileDragging, draggingPlanId, updateDragTarget]);

  const handlePlanClick = React.useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (!dragStateSuppressClick.current) return;
    e.stopPropagation();
    dragStateSuppressClick.current = false;
  }, []);

  const handlePlanPointerDown = React.useCallback((plan: Plan, e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    if (isMobileViewport() && !quickEditEnabled) return;
    if (e.button !== 0) return;

    dragStateSuppressClick.current = false;
    const previous = dragStateRef.current;
    if (previous) window.clearTimeout(previous.timer);

    dragStateRef.current = {
      plan,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      clientX: e.clientX,
      clientY: e.clientY,
      element: e.currentTarget,
      timer: window.setTimeout(() => {
        const state = dragStateRef.current;
        if (!state || state.pointerId !== e.pointerId) return;
        state.isDragging = true;
        state.element.setPointerCapture(state.pointerId);
        setDraggingPlanId(plan.id);
        updateDragTarget(state.clientX, state.clientY);
      }, 1000),
      isDragging: false,
    };
  }, [getScheduleTarget, quickEditEnabled, updateDragTarget]);

  const finishPlanMove = React.useCallback((state: NonNullable<typeof dragStateRef.current>, clientX: number, clientY: number) => {
    if (isMobileViewport() && !quickEditEnabled) return;
    const target = getScheduleTarget(clientX, clientY);
    clearDragTarget();
    if (!target) return;

    const targetDate = new Date(`${target.day}T00:00:00`);
    const adjustedDuration = Math.max(1, Math.min(state.plan.duration, endHour - target.hour));
    const targetEndMinutes = getPlanEndMinutes({
      startHour: target.hour,
      startMinute: state.plan.startMinute ?? 0,
      duration: adjustedDuration,
      endMinute: state.plan.endMinute ?? 0,
    });

    const overlappingPlans = plans.filter((plan) => {
      if (plan.id === state.plan.id || !isSameDay(new Date(plan.date), targetDate)) return false;
      const planStart = plan.startHour * 60 + (plan.startMinute ?? 0);
      const planEnd = getPlanEndMinutes(plan);
      const targetStart = target.hour * 60 + (state.plan.startMinute ?? 0);
      return planStart < targetEndMinutes && targetStart < planEnd;
    });

    const conflictingPlan = overlappingPlans[0];
    if (conflictingPlan) {
      const conflictingEndMinutes = getPlanEndMinutes(conflictingPlan);

      if (target.hour === conflictingPlan.startHour) {
        if (targetEndMinutes >= conflictingEndMinutes) {
          toast.error('Task mới chiếm toàn bộ khung giờ của task hiện tại');
          return;
        }
        setPendingMove({
          plan: { ...state.plan, duration: adjustedDuration },
          conflictingPlan,
          targetDay: target.day,
          targetHour: target.hour,
        });
        return;
      }

      onUpdatePlan({
        ...conflictingPlan,
        duration: target.hour - conflictingPlan.startHour,
        endMinute: state.plan.startMinute ?? 0,
      });
    }

    if (state.plan.startHour === target.hour && isSameDay(new Date(state.plan.date), targetDate)) return;

    onUpdatePlan({
      ...state.plan,
      date: targetDate.toISOString(),
      startHour: target.hour,
      duration: adjustedDuration,
    });
  }, [clearDragTarget, endHour, getScheduleTarget, onUpdatePlan, plans, quickEditEnabled]);

  const handlePlanPointerMove = React.useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    const state = dragStateRef.current;
    if (!state || state.pointerId !== e.pointerId) return;
    state.clientX = e.clientX;
    state.clientY = e.clientY;

    if (!state.isDragging) {
      return;
    }

    e.preventDefault();
    autoScrollWhileDragging(e.clientX, e.clientY);
    updateDragTarget(e.clientX, e.clientY);
  }, [autoScrollWhileDragging, updateDragTarget]);

  const handlePlanPointerUp = React.useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    const state = dragStateRef.current;
    if (!state || state.pointerId !== e.pointerId) return;

    window.clearTimeout(state.timer);
    dragStateRef.current = null;

    if (!state.isDragging) return;

    e.preventDefault();
    dragStateSuppressClick.current = true;
    setDraggingPlanId(null);
    finishPlanMove(state, e.clientX, e.clientY);
  }, [finishPlanMove]);

  const handlePlanTouchStart = React.useCallback((plan: Plan, e: React.TouchEvent<HTMLDivElement>) => {
    if (isMobileViewport() && !quickEditEnabled) return;
    const touch = e.touches[0];
    if (!touch) return;

    const previous = dragStateRef.current;
    if (previous) window.clearTimeout(previous.timer);

    dragStateSuppressClick.current = false;
    dragStateRef.current = {
      plan,
      pointerId: touch.identifier,
      startX: touch.clientX,
      startY: touch.clientY,
      clientX: touch.clientX,
      clientY: touch.clientY,
      element: e.currentTarget,
      timer: window.setTimeout(() => {
        const state = dragStateRef.current;
        if (!state || state.pointerId !== touch.identifier) return;
        state.isDragging = true;
        setDraggingPlanId(plan.id);
        updateDragTarget(state.clientX, state.clientY);
      }, 1000),
      isDragging: false,
    };
  }, [getScheduleTarget, quickEditEnabled, updateDragTarget]);

  const handlePlanTouchMove = React.useCallback((e: React.TouchEvent<HTMLDivElement>) => {
    const state = dragStateRef.current;
    const touch = Array.from(e.touches).find((item) => item.identifier === state?.pointerId);
    if (!state || !touch) return;

    state.clientX = touch.clientX;
    state.clientY = touch.clientY;
    if (!state.isDragging) return;

    e.preventDefault();
    autoScrollWhileDragging(touch.clientX, touch.clientY);
    updateDragTarget(touch.clientX, touch.clientY);
  }, [autoScrollWhileDragging, updateDragTarget]);

  const handlePlanTouchEnd = React.useCallback((e: React.TouchEvent<HTMLDivElement>) => {
    const state = dragStateRef.current;
    if (!state) return;

    const touch = Array.from(e.changedTouches).find((item) => item.identifier === state.pointerId);
    if (!touch) return;

    window.clearTimeout(state.timer);
    dragStateRef.current = null;
    if (!state.isDragging) return;

    e.preventDefault();
    dragStateSuppressClick.current = true;
    setDraggingPlanId(null);
    finishPlanMove(state, touch.clientX, touch.clientY);
  }, [finishPlanMove]);

  const confirmPendingMove = React.useCallback(() => {
    if (!pendingMove) return;
    if (isMobileViewport() && !quickEditEnabled) {
      setPendingMove(null);
      return;
    }

    const targetEndMinutes = getPlanEndMinutes(pendingMove.plan);
    const conflictingEndMinutes = getPlanEndMinutes(pendingMove.conflictingPlan);
    if (conflictingEndMinutes <= targetEndMinutes) {
      toast.error('Task mới chiếm toàn bộ khung giờ của task hiện tại');
      setPendingMove(null);
      return;
    }
    const targetEndHour = Math.floor(targetEndMinutes / 60);
    const targetEndMinute = targetEndMinutes % 60;
    const conflictingEndHour = Math.floor(conflictingEndMinutes / 60);
    const remainingDuration = Math.max(1, conflictingEndHour - targetEndHour);

    onUpdatePlan({
      ...pendingMove.conflictingPlan,
      startHour: targetEndHour,
      startMinute: targetEndMinute,
      duration: remainingDuration,
    });
    onUpdatePlan({
      ...pendingMove.plan,
      date: new Date(`${pendingMove.targetDay}T00:00:00`).toISOString(),
      startHour: pendingMove.targetHour,
    });
    setPendingMove(null);
  }, [onUpdatePlan, pendingMove, quickEditEnabled]);

  const handlePasteTask = React.useCallback(async (date: Date, hour: number) => {
    if (isMobileViewport() && !quickEditEnabled) return;
    try {
      const copiedTask = await readCopiedTask();
      if (!copiedTask) {
        toast.error('Không tìm thấy task đã sao chép');
        return;
      }

      const dateIso = date.toISOString();
      const duration = Math.max(1, copiedTask.duration || 1);
      const pastedEndHour = hour + duration;
      if (pastedEndHour > endHour) {
        toast.error('Task không thể vượt quá giờ kết thúc của lịch');
        return;
      }

      const overlaps = plans.some((plan) => {
        if (!isSameDay(new Date(plan.date), date)) return false;
        const planStart = plan.startHour * 60 + (plan.startMinute ?? 0);
        const planEnd = getPlanEndMinutes(plan);
        const pastedStart = hour * 60 + (copiedTask.startMinute ?? 0);
        const pastedEnd = getPlanEndMinutes({
          startHour: hour,
          startMinute: copiedTask.startMinute ?? 0,
          duration,
          endMinute: copiedTask.endMinute ?? 0,
        });
        return planStart < pastedEnd && pastedStart < planEnd;
      });

      if (overlaps) {
        toast.error('Ô này hoặc thời lượng task đã có task khác');
        return;
      }

      await onAddPlan({
        id: crypto.randomUUID(),
        title: copiedTask.title,
        date: dateIso,
        startHour: hour,
        startMinute: copiedTask.startMinute ?? 0,
        endMinute: copiedTask.endMinute ?? 0,
        duration,
        color: copiedTask.color,
      });
      toast.success('Đã dán task');
    } catch (error) {
      console.error('Unable to paste task:', error);
      toast.error('Không thể dán task từ clipboard');
    }
  }, [onAddPlan, plans, endHour, quickEditEnabled]);

  const handleUnifiedClick = React.useCallback((
    date: Date,
    hour: number,
    existingPlan?: Plan | null,
    startMinute = 0,
  ) => {
    if (dragStateSuppressClick.current) {
      dragStateSuppressClick.current = false;
      return;
    }

    const existing = existingPlan === undefined
      ? plans.find(p => isSameDay(new Date(p.date), date) && p.startHour === hour)
      : existingPlan;
    const openExistingPlan = () => {
      if (!existing) return;
      setEditingPlan(existing);
      setNewTitle(existing.title);
      setNewColor(existing.color);
      setNewStartMinute(existing.startMinute ?? 0);
      setNewEndMinute(existing.endMinute ?? 0);
      setNewDuration(existing.duration);
      setNewApplyMode(existing.applyMode || 'none');
      setNewApplyDays(existing.applyDays || []);
      setNewApplyWeekInterval(existing.applyWeekInterval ?? 0);
      setNewApplyWeekDays(existing.applyWeekDays || []);
      setNewApplyUntil(existing.applyUntil || format(new Date(existing.date), 'yyyy-MM-dd'));
      setNewNotes(existing.notes || '');
      setIsDialogOpen(true);
    };

    const isLockedMobile = isMobileViewport() && !quickEditEnabled;

    if (!existing || existing.title === '') {
      if (pendingPlanClick.current) {
        const pending = pendingPlanClick.current;
        window.clearTimeout(pending.timer);
        pendingPlanClick.current = null;
        if (pending.clickCount === 1) {
          pending.onSingleClick();
        } else {
          pending.onDoubleClick();
        }
      }

      if (existing) {
        openExistingPlan();
      } else {
        setEditingPlan({
          id: crypto.randomUUID(),
          title: '',
          date: date.toISOString(),
          startHour: hour,
          startMinute,
          endMinute: 0,
          duration: 1,
          color: 'yellow'
        } as Plan);
        setNewTitle('');
        setNewColor('yellow');
        setNewStartMinute(startMinute);
        setNewEndMinute(0);
        setNewDuration(1);
        setNewApplyMode('none');
        setNewApplyDays([]);
        setNewApplyWeekInterval(0);
        setNewApplyWeekDays([]);
        setNewApplyUntil(format(date, 'yyyy-MM-dd'));
        setNewNotes('');
      }
      setIsDialogOpen(true);
      return;
    }

    const handleSingleClick = () => {
      if (existing.notes?.trim()) {
        setNotePreviewPlan(existing);
      } else if (!isLockedMobile) {
        openExistingPlan();
      }
    };
    const handleDoubleClick = () => {
      if (existing.color === 'gray') {
        setGrayTaskToResolve(existing);
        return;
      }

      const nextColor = getColorForClickCount(existing.color, 2);
      if (nextColor !== existing.color) {
        onUpdatePlan({ ...existing, color: nextColor, isSkipped: false }, { suppressCompletionToast: true });
      }
    };
    const resolvePendingClick = (pendingClick: NonNullable<typeof pendingPlanClick.current>) => {
      if (pendingClick.clickCount === 1) {
        pendingClick.onSingleClick();
      } else {
        pendingClick.onDoubleClick();
      }
    };
    const pending = pendingPlanClick.current;
    if (pending && pending.planId !== existing.id) {
      window.clearTimeout(pending.timer);
      pendingPlanClick.current = null;
      resolvePendingClick(pending);
    } else if (pending) {
      window.clearTimeout(pending.timer);
      if (pending.clickCount === 2) {
        pendingPlanClick.current = null;
        onUpdatePlan({ id: existing.id, color: 'gray', isSkipped: true }, { suppressCompletionToast: true });
        return;
      }

      pending.clickCount = 2;
      pending.timer = window.setTimeout(() => {
        if (pendingPlanClick.current !== pending) return;
        pendingPlanClick.current = null;
        resolvePendingClick(pending);
      }, 300);
      return;
    }

    const nextPending = {
      planId: existing.id,
      timer: 0,
      clickCount: 1,
      onSingleClick: handleSingleClick,
      onDoubleClick: handleDoubleClick,
    };
    nextPending.timer = window.setTimeout(() => {
      if (pendingPlanClick.current !== nextPending) return;
      pendingPlanClick.current = null;
      resolvePendingClick(nextPending);
    }, 300);
    pendingPlanClick.current = nextPending;
  }, [onUpdatePlan, plans, quickEditEnabled]);

  const isLegacyAppliedOccurrence = (source: Plan, candidate: Plan, allowTitleMismatch = false) => {
    if (candidate.id === source.id
      || (!allowTitleMismatch && candidate.title !== source.title)
      || candidate.startHour !== source.startHour
      || (candidate.startMinute ?? 0) !== (source.startMinute ?? 0)
      || (candidate.endMinute ?? 0) !== (source.endMinute ?? 0)
      || candidate.duration !== source.duration) {
      return false;
    }

    const sourceDate = new Date(source.date);
    const candidateDate = new Date(candidate.date);
    const sourceDateKey = format(sourceDate, 'yyyy-MM-dd');
    const candidateDateKey = format(candidateDate, 'yyyy-MM-dd');
    if (candidateDateKey <= sourceDateKey) return false;

    if (source.applyMode === 'day') {
      return Boolean(source.applyUntil && candidateDateKey <= source.applyUntil);
    }

    if (source.applyMode === 'week' && source.applyWeekDays?.length) {
      const sourceWeek = startOfMonday(sourceDate);
      const candidateWeek = startOfMonday(candidateDate);
      const weekOffset = Math.round((candidateWeek.getTime() - sourceWeek.getTime()) / (7 * 24 * 60 * 60 * 1000));
      const weekdayIndex = (candidateDate.getDay() + 6) % 7;
      const selectedWeekdays = source.applyWeekDays.map((day) => WEEK_DAYS.indexOf(day));
      return weekOffset >= 1
        && weekOffset <= Math.max(0, Number(source.applyWeekInterval) || 0)
        && selectedWeekdays.includes(weekdayIndex);
    }

    return false;
  };

  const getAppliedSourcePlan = (plan: Plan | null) => {
    if (!plan) return undefined;

    const earliestPlan = (candidates: Plan[]) => candidates.reduce<Plan | undefined>((earliest, candidate) => (
        !earliest || new Date(candidate.date).getTime() < new Date(earliest.date).getTime()
          ? candidate
          : earliest
      ), undefined);
    const groupSource = plan.recurrenceGroupId
      ? earliestPlan(allPlans.filter((candidate) => candidate.recurrenceGroupId === plan.recurrenceGroupId
        && candidate.id !== plan.id
        && candidate.applyMode && candidate.applyMode !== 'none'))
      : undefined;
    if (groupSource) return groupSource;

    const findLegacySource = (allowTitleMismatch: boolean) => earliestPlan(allPlans.filter((candidate) => (
      candidate.applyMode !== 'none'
      && isLegacyAppliedOccurrence(candidate, plan, allowTitleMismatch)
    )));
    const sourcePlan = findLegacySource(false) ?? findLegacySource(true);

    return sourcePlan?.id === plan.id ? undefined : sourcePlan;
  };

  const planMap = React.useMemo(() => {
    const map = new Map<string, Plan>();
    visiblePlans.forEach((plan) => {
      const dayKey = getPlanLocalDateKey(plan.date);
      if (dayKey) map.set(`${dayKey}#${plan.startHour}`, plan);
    });
    return map;
  }, [visiblePlans]);

  const isAppliedOccurrence = (plan: Plan | null) => Boolean(getAppliedSourcePlan(plan));

  const getAppliedPlansForSource = (source: Plan) => source.recurrenceGroupId
    ? allPlans.filter((plan) => plan.id !== source.id && (
      plan.recurrenceGroupId === source.recurrenceGroupId
      || (!plan.recurrenceGroupId && isLegacyAppliedOccurrence(source, plan))
    ))
    : allPlans.filter((plan) => isLegacyAppliedOccurrence(source, plan));

  const loadPlanForEdit = (plan: Plan) => {
    setEditingPlan(plan);
    setNewTitle(plan.title);
    setNewColor(plan.color);
    setNewStartMinute(plan.startMinute ?? 0);
    setNewEndMinute(plan.endMinute ?? 0);
    setNewDuration(plan.duration);
    const appliedOccurrence = isAppliedOccurrence(plan);
    const appliedSource = appliedOccurrence ? getAppliedSourcePlan(plan) : undefined;
    setNewApplyMode(appliedOccurrence ? 'none' : plan.applyMode || 'none');
    setNewApplyDays(appliedOccurrence ? appliedSource?.applyDays || [] : plan.applyDays || []);
    setNewApplyWeekInterval(appliedOccurrence ? appliedSource?.applyWeekInterval ?? 0 : plan.applyWeekInterval ?? 0);
    setNewApplyWeekDays(appliedOccurrence ? appliedSource?.applyWeekDays || [] : plan.applyWeekDays || []);
    setNewApplyUntil(appliedOccurrence ? appliedSource?.applyUntil : plan.applyUntil || format(new Date(plan.date), 'yyyy-MM-dd'));
    setNewNotes(plan.notes || '');
    setIsDialogOpen(true);
  };

  const handleOpenEdit = React.useCallback((plan: Plan, e: React.MouseEvent) => {
    const isMobile = typeof window !== 'undefined' && window.matchMedia('(max-width: 768px)').matches;
    if (isMobile && !quickEditEnabled) return;
    e.stopPropagation();
    loadPlanForEdit(plan);
  }, [allPlans, quickEditEnabled]);

  const handleSave = async () => {
    if (!editingPlan) return;

    const previousPlan = allPlans.find(p => p.id === editingPlan.id) ?? editingPlan;
    const isNew = !allPlans.some(p => p.id === editingPlan.id);
    const appliedOccurrence = isAppliedOccurrence(previousPlan);
    const recurrenceGroupId = appliedOccurrence
      ? newApplyMode !== 'none'
        ? crypto.randomUUID()
        : previousPlan.recurrenceGroupId
      : newApplyMode !== 'none'
        ? previousPlan.recurrenceGroupId ?? crypto.randomUUID()
        : undefined;
    const basePlan = { ...editingPlan, title: newTitle, color: newColor, startMinute: newStartMinute, endMinute: newEndMinute, duration: newDuration, applyMode: newApplyMode, applyDays: newApplyDays.length? newApplyDays: undefined, applyWeekInterval: newApplyWeekInterval, applyWeekDays: newApplyWeekDays.length? newApplyWeekDays: undefined, applyUntil: newApplyUntil || undefined, recurrenceGroupId, notes: newNotes || undefined };
    const wasGreen = previousPlan.color === 'green';
    const isDisablingRecurrence = !isNew && !appliedOccurrence && previousPlan.applyMode !== 'none' && newApplyMode === 'none';
    const previousWeekDays = [...(previousPlan.applyWeekDays ?? [])].sort().join(',');
    const nextWeekDays = [...newApplyWeekDays].sort().join(',');
    const isChangingRecurrence = !isNew && !appliedOccurrence && previousPlan.applyMode !== 'none' && newApplyMode !== 'none' && (
      previousPlan.applyMode !== newApplyMode
      || (newApplyMode === 'day' && (previousPlan.applyUntil ?? '') !== (newApplyUntil ?? ''))
      || (newApplyMode === 'week'
        && (previousPlan.applyWeekInterval ?? 0) !== newApplyWeekInterval)
      || (newApplyMode === 'week' && previousWeekDays !== nextWeekDays)
    );
    const previousGroupId = previousPlan.recurrenceGroupId;
    const previousGeneratedPlans = allPlans.filter((plan) => {
      if (plan.id === previousPlan.id) return false;
      if (previousGroupId) {
        return plan.recurrenceGroupId === previousGroupId
          || (!plan.recurrenceGroupId && isLegacyAppliedOccurrence(previousPlan, plan));
      }

      return isLegacyAppliedOccurrence(previousPlan, plan);
    });
    const generatedPlansToRemove = isDisablingRecurrence || isChangingRecurrence
      ? previousGeneratedPlans
      : [];
    const generatedPlanIdsToRemove = new Set(generatedPlansToRemove.map((plan) => plan.id));
    const generatedPlansToUpdate = !isNew && !appliedOccurrence && !isDisablingRecurrence && !isChangingRecurrence
      ? previousGeneratedPlans.filter((plan) => !generatedPlanIdsToRemove.has(plan.id))
      : [];

    const overlaps = (dateIso: string, startHour: number, startMinute: number, duration: number, endMinute: number) => {
      const candidate = { date: dateIso, startHour, startMinute, duration, endMinute };
      return allPlans.some((plan) => !generatedPlanIdsToRemove.has(plan.id) && doPlanTimesOverlap(plan, candidate));
    };

    if (isNew && overlaps(basePlan.date, basePlan.startHour, basePlan.startMinute ?? 0, basePlan.duration, basePlan.endMinute ?? 0)) {
      toast.error('Ô này hoặc thời lượng task đã có task khác');
      return;
    }

    setIsDialogOpen(false);

    try {
      const baseDateKey = format(new Date(basePlan.date), 'yyyy-MM-dd');
      const addGeneratedPlan = async (candidateKey: string) => {
        if (candidateKey <= baseDateKey
          || overlaps(candidateKey, basePlan.startHour, basePlan.startMinute ?? 0, basePlan.duration, basePlan.endMinute ?? 0)) {
          return;
        }

        await onAddPlan(createAppliedOccurrencePlan(basePlan, candidateKey, crypto.randomUUID()));
      };

      if (isNew) {
        await onAddPlan(basePlan);
      } else {
        await onUpdatePlan(basePlan);
        await Promise.all(generatedPlansToUpdate.map((plan) => onUpdatePlan({
          ...plan,
          ...(newTitle !== previousPlan.title ? { title: newTitle } : {}),
          ...(recurrenceGroupId && !plan.recurrenceGroupId ? { recurrenceGroupId } : {}),
        })));
      }

      await Promise.all(generatedPlansToRemove.map((plan) => onDeletePlan(plan.id)));

      if (basePlan.applyMode === 'day' || basePlan.applyMode === 'week') {
        for (const dateKey of getAppliedOccurrenceDateKeys(basePlan)) {
          await addGeneratedPlan(dateKey);
        }
      }

      if (isNew && newColor === 'green') {
        onPlanTurnGreen?.(basePlan);
      }

    } catch (e) {
      console.error('Error saving plan:', e);
    }
  };

  const handleDelete = () => {
    if (editingPlan) {
      setDeleteConfirmOpen(true);
    }
  };

  const handleCopy = async () => {
    if (!editingPlan) return;

    try {
      await copyPlan({
        ...editingPlan,
        title: newTitle,
        startMinute: newStartMinute,
        endMinute: newEndMinute,
        duration: newDuration,
        color: newColor,
        notes: newNotes || undefined,
      });
      toast.success('Đã sao chép task');
    } catch (error) {
      console.error('Unable to copy task:', error);
      toast.error('Không thể sao chép task');
    }
  };

  const closeDeleteDialogs = () => {
    setDeleteConfirmOpen(false);
    setIsDialogOpen(false);
  };

  const confirmDeleteCurrentPlan = async () => {
    if (editingPlan) {
      await onDeletePlan(editingPlan.id);
      closeDeleteDialogs();
    }
  };

  const confirmDeleteAppliedPlans = async () => {
    if (editingPlan) {
      await Promise.all(getAppliedPlansForSource(editingPlan).map((plan) => onDeletePlan(plan.id)));
      setDeleteConfirmOpen(false);
    }
  };

  const downloadScheduleImage = React.useCallback(async (imageFormat: 'png' | 'jpg') => {
    const table = scheduleTableRef.current;
    if (!table || isExporting) return;

    setIsExporting(true);
    try {
      const imageOptions = {
        pixelRatio: 2,
        cacheBust: true,
        backgroundColor: '#ffffff',
        ...(imageFormat === 'jpg' ? { quality: 0.95 } : {}),
      };
      const dataUrl = imageFormat === 'png'
        ? await withScheduleExportHeader(() => toPng(table, imageOptions))
        : await withScheduleExportHeader(() => toJpeg(table, imageOptions));
      const blob = await (await fetch(dataUrl)).blob();

      const filename = `task2goal-week-${format(currentWeekStart, 'yyyy-MM-dd')}.${imageFormat}`;
      const objectUrl = URL.createObjectURL(blob);
      setExportPreview({ dataUrl, objectUrl, blob, filename, kind: 'image' });
    } catch (error) {
      console.error('Unable to export schedule image:', error);
      toast.error('Không thể tải ảnh lịch xuống');
    } finally {
      setIsExporting(false);
    }
  }, [currentWeekStart, isExporting, withScheduleExportHeader]);

  const shareWeekOptions = React.useMemo(
    () => Array.from({ length: 12 }, (_, index) => addDays(currentWeekStart, index * 7)),
    [currentWeekStart]
  );

  const createShareLink = async () => {
    if (!onCreateShare) return;
    const endWeek = new Date(`${shareEndWeek}T00:00:00`);
    setIsSharing(true);
    try {
      const shared = await onCreateShare(currentWeekStart, endWeek, allPlans, scheduleViewMode);
      setShareId(shared.id);
      setShareLink(shared.url);
    } catch (error) {
      console.error('Unable to create shared schedule:', error);
      toast.error('Không thể tạo link chia sẻ lịch');
    } finally {
      setIsSharing(false);
    }
  };

  const downloadSchedulePdf = React.useCallback(async () => {
    const table = scheduleTableRef.current;
    if (!table || isExporting) return;

    setIsExporting(true);
    try {
      const dataUrl = await withScheduleExportHeader(() => toPng(table, {
          pixelRatio: 2,
          cacheBust: true,
          backgroundColor: '#ffffff',
        }));
      const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      const pageWidth = 297;
      const pageHeight = 210;
      const margin = 8;
      const imageRatio = table.scrollWidth / Math.max(table.scrollHeight, 1);
      const availableWidth = pageWidth - margin * 2;
      const availableHeight = pageHeight - margin * 2;
      let imageWidth = availableWidth;
      let imageHeight = imageWidth / imageRatio;
      if (imageHeight > availableHeight) {
        imageHeight = availableHeight;
        imageWidth = imageHeight * imageRatio;
      }
      pdf.addImage(dataUrl, 'PNG', (pageWidth - imageWidth) / 2, (pageHeight - imageHeight) / 2, imageWidth, imageHeight);
      const filename = `task2goal-week-${format(currentWeekStart, 'yyyy-MM-dd')}.pdf`;
      const blob = pdf.output('blob');
      const objectUrl = URL.createObjectURL(blob);
      setExportPreview({ dataUrl, objectUrl, blob, filename, kind: 'pdf' });
    } catch (error) {
      console.error('Unable to export schedule PDF:', error);
      toast.error('Không thể tải PDF lịch xuống');
    } finally {
      setIsExporting(false);
    }
  }, [currentWeekStart, isExporting, withScheduleExportHeader]);

  const maxDuration = (hour: number) => Math.min(12, endHour - hour + 1);
  const visibleBoardOpacity = Number.isFinite(boardOpacity)
    ? Math.min(1, Math.max(0, boardOpacity))
    : 1;
  const effectiveBoardOpacity = visibleBoardOpacity === 0 ? 0.12 : visibleBoardOpacity;
  const translucentCard = `color-mix(in srgb, var(--card) ${Math.max(2, effectiveBoardOpacity * 100)}%, transparent)`;
  const syncScheduleHorizontalScroll = (source: HTMLDivElement | null, target: HTMLDivElement | null) => {
    if (!source || !target || target === scheduleHorizontalSyncTargetRef.current) return;

    if (scheduleHorizontalSyncFrameRef.current !== null) {
      window.cancelAnimationFrame(scheduleHorizontalSyncFrameRef.current);
    }
    scheduleHorizontalSyncTargetRef.current = target;
    const scrollLeft = source.scrollLeft;
    scheduleHorizontalSyncFrameRef.current = window.requestAnimationFrame(() => {
      if (target.scrollLeft !== scrollLeft) target.scrollLeft = scrollLeft;
      scheduleHorizontalSyncFrameRef.current = null;
      scheduleHorizontalSyncTargetRef.current = null;
    });
  };
  const scheduleHeaderRow = (
    <tr className="backdrop-blur" style={{ backgroundColor: translucentCard }}>
      <th className="relative w-14 md:w-20 border p-2 text-[10px] font-black uppercase tracking-wider sticky left-0 z-30 border-border text-muted-foreground after:absolute after:inset-y-0 after:right-[-1px] after:w-px after:bg-border after:content-['']" style={{ backgroundColor: 'var(--card)', borderColor: theme === 'light' ? '#000' : 'var(--border)' }}>
        <div className="flex items-center justify-center gap-1">
          <Clock3 className="h-4 w-4" aria-label="Thời gian" />
        </div>
      </th>
      {daysOfCurrentWeek.map((day, i) => (
        <th key={i} className={cn(
          "border p-2 text-[10px] md:text-xs font-black uppercase tracking-tight border-border text-foreground",
          isSameDay(day, new Date()) && "bg-primary/10 text-primary border-primary/50 shadow-[inset_0_-2px_0_var(--primary)]"
        )} style={{ backgroundColor: isSameDay(day, new Date()) ? 'color-mix(in srgb, var(--primary) 10%, var(--card))' : 'var(--card)', borderColor: theme === 'light' ? '#000' : 'var(--border)' }}>
          <span className="hidden md:inline">{dayLabels[i]}</span>
          <span className="md:hidden">{dayShortLabels[i]}</span>
          <div className="text-[10px] opacity-50">{format(day, 'd/M')}</div>
          {showLunarCalendar && (
            <div className="text-[10px] text-slate-400 dark:text-slate-400 opacity-80">{getLunarLabel(day)}</div>
          )}
        </th>
      ))}
    </tr>
  );

  return (
    <div
      data-schedule-grid
      data-theme={theme}
      ref={scheduleGridRef}
      className="schedule-grid relative w-full rounded-none border transition-colors border-border"
      style={{ backgroundColor: 'transparent' }}
    >
      <div
        className="sticky top-0 z-[70] isolate overflow-hidden rounded-none border-b border-border bg-card shadow-sm md:overflow-visible"
      >
        <div
          aria-hidden={!isScheduleModeVisible}
          inert={!isScheduleModeVisible}
          data-schedule-mode-controls
          className={cn(
            "flex flex-wrap items-center justify-between gap-2 border-b border-border px-2 py-1.5 transition-[max-height,opacity,padding] duration-150 ease-in-out md:absolute md:-top-20 md:right-0 md:z-[71] md:w-max md:max-w-full md:flex-nowrap md:rounded-md md:border md:bg-card/95 md:px-2 md:py-1.5 md:shadow-sm md:max-h-none md:opacity-100",
            isScheduleModeVisible
              ? "max-h-24 opacity-100"
              : "max-h-0 overflow-hidden border-b-0 px-2 py-0 opacity-0 md:overflow-visible md:border-b md:px-2 md:py-1.5"
          )}
        >
          <span className="text-[10px] font-semibold text-muted-foreground">{t('scheduleViewMode')}</span>
          <div role="group" aria-label={t('scheduleViewMode')} className="flex items-center gap-1">
            <Button
              type="button"
              size="sm"
              variant={scheduleViewMode === 'hourly' ? 'default' : 'outline'}
              aria-pressed={scheduleViewMode === 'hourly'}
              onClick={() => setScheduleViewMode('hourly')}
              className="h-7 px-2 text-[10px] md:text-xs"
            >
              {t('scheduleModeHourly')}
            </Button>
            <Button
              type="button"
              size="sm"
              variant={scheduleViewMode === 'professional' ? 'default' : 'outline'}
              aria-pressed={scheduleViewMode === 'professional'}
              onClick={() => setScheduleViewMode('professional')}
              className="h-7 px-2 text-[10px] md:text-xs"
            >
              {t('scheduleModeProfessional')}
            </Button>
          </div>
        </div>
        <div
          ref={scheduleHeaderScrollRef}
          className="overflow-x-auto [scroll-behavior:auto] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          onScroll={(event) => syncScheduleHorizontalScroll(event.currentTarget, scheduleBodyScrollRef.current)}
        >
          <table className={cn("w-full border-collapse table-fixed !bg-transparent", scheduleViewMode === 'professional' ? 'min-w-[900px]' : 'min-w-[600px]')} style={{ background: 'transparent', backgroundColor: 'transparent' }}>
            <colgroup>
              <col className="w-14 md:w-20" />
              <col span={7} />
            </colgroup>
            <thead>{scheduleHeaderRow}</thead>
          </table>
        </div>
      </div>
      <div
        id="schedule-scroll-container"
        ref={scheduleBodyScrollRef}
        className="overflow-x-auto [scroll-behavior:auto]"
        onScroll={(event) => syncScheduleHorizontalScroll(event.currentTarget, scheduleHeaderScrollRef.current)}
      >
      <table ref={scheduleTableRef} className={cn("w-full border-collapse table-fixed !bg-transparent", scheduleViewMode === 'professional' ? 'min-w-[900px]' : 'min-w-[600px]')} style={{ background: 'transparent', backgroundColor: 'transparent' }}>
        <colgroup>
          <col className="w-14 md:w-20" />
          <col span={7} />
        </colgroup>
        <thead className="hidden">{scheduleHeaderRow}</thead>
        {scheduleViewMode === 'professional' ? (
          <tbody style={{ background: 'transparent', backgroundColor: 'transparent' }}>
            {HOURS.map((hour) => (
              <tr
                key={hour}
                data-schedule-hour={hour}
                style={{ height: PROFESSIONAL_HOUR_HEIGHT, background: 'transparent', backgroundColor: 'transparent' }}
              >
                <td
                  className="relative sticky left-0 z-20 border text-center font-black text-[10px] md:text-xs text-foreground after:absolute after:inset-y-0 after:right-[-1px] after:w-px after:bg-border after:content-['']"
                  style={{ height: PROFESSIONAL_HOUR_HEIGHT, backgroundColor: 'var(--card)', borderColor: theme === 'light' ? '#000' : 'var(--border)' }}
                >
                  {formatPlanTime(hour)}
                </td>
                {daysOfCurrentWeek.map((day, dayIndex) => {
                  const dayKey = getLocalDateKey(day);
                  const cellKey = `${dayKey}#${hour}`;
                  const cellLayouts = professionalTaskMap.get(cellKey) ?? [];
                  const currentMinute = currentTime.getHours() * 60 + currentTime.getMinutes();
                  const isCurrentDay = dayKey === getLocalDateKey(currentTime);
                  const showCurrentTime = isCurrentDay
                    && currentTime.getHours() === hour
                    && currentMinute >= startHour * 60
                    && currentMinute <= (endHour + 1) * 60;

                  return (
                    <td
                      key={dayIndex}
                      data-schedule-cell="true"
                      data-day={dayKey}
                      data-hour={hour}
                      className="relative border p-0 align-top"
                      style={{
                        height: PROFESSIONAL_HOUR_HEIGHT,
                        backgroundColor: `color-mix(in srgb, var(--card) ${effectiveBoardOpacity * 100}%, transparent)`,
                        borderColor: theme === 'light' ? '#000' : 'var(--border)',
                      }}
                      onClick={(event) => {
                        const rect = event.currentTarget.getBoundingClientRect();
                        const minutesFromTop = Math.max(0, Math.min(59, ((event.clientY - rect.top) / rect.height) * 60));
                        const snappedMinute = Math.floor(minutesFromTop / 5) * 5;
                        handleUnifiedClick(day, hour, null, snappedMinute);
                      }}
                      onContextMenu={(event) => {
                        if (cellLayouts.length > 0) return;
                        if (isMobileViewport() && !quickEditEnabled) {
                          event.preventDefault();
                          return;
                        }
                        event.preventDefault();
                        setPasteActionCell(cellKey);
                      }}
                      onTouchStart={() => {
                        if (cellLayouts.length > 0 || (isMobileViewport() && !quickEditEnabled)) return;
                        professionalCellLongPressRef.current = window.setTimeout(() => setPasteActionCell(cellKey), 600);
                      }}
                      onTouchEnd={() => {
                        if (professionalCellLongPressRef.current !== null) window.clearTimeout(professionalCellLongPressRef.current);
                      }}
                      onTouchCancel={() => {
                        if (professionalCellLongPressRef.current !== null) window.clearTimeout(professionalCellLongPressRef.current);
                      }}
                    >
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 z-[1] border-t border-dashed border-border/40"
                        style={{ top: PROFESSIONAL_HOUR_HEIGHT / 2 }}
                      />
                      {cellLayouts.map((layout) => {
                        const { plan, startMinute, endMinute, lane, laneCount } = layout;
                        const startOffset = startMinute - hour * 60;
                        const blockHeight = (endMinute - startMinute) * PROFESSIONAL_HOUR_HEIGHT / 60;
                        const endLabel = formatPlanTime(Math.floor(endMinute / 60), endMinute % 60);
                        return (
                          <div
                            key={plan.id}
                            data-schedule-plan
                            className={cn(
                              "group absolute z-10 flex cursor-grab touch-pan-x touch-pan-y select-none flex-col overflow-hidden rounded-sm border border-black/15 p-1 text-[9px] font-bold leading-tight shadow-sm md:text-[10px]",
                              COLOR_MAP[plan.color],
                              plan.color === 'gray' && !plan.isSkipped && "ring-2 ring-inset ring-slate-300 dark:ring-white/80",
                              draggingPlanId === plan.id && "cursor-grabbing opacity-60",
                            )}
                            style={{
                              top: startOffset * PROFESSIONAL_HOUR_HEIGHT / 60,
                              height: blockHeight,
                              left: `${lane * 100 / laneCount}%`,
                              width: `${100 / laneCount}%`,
                              backgroundColor: PLAN_BACKGROUND_COLORS[plan.color],
                            }}
                            onPointerDown={(event) => handlePlanPointerDown(plan, event)}
                            onPointerMove={handlePlanPointerMove}
                            onPointerUp={handlePlanPointerUp}
                            onPointerCancel={handlePlanPointerUp}
                            onTouchStart={(event) => handlePlanTouchStart(plan, event)}
                            onTouchMove={handlePlanTouchMove}
                            onTouchEnd={handlePlanTouchEnd}
                            onTouchCancel={handlePlanTouchEnd}
                            onContextMenu={(event) => {
                              event.preventDefault();
                              event.stopPropagation();
                            }}
                            onClick={(event) => {
                              event.stopPropagation();
                              handleUnifiedClick(day, plan.startHour, plan, plan.startMinute ?? 0);
                            }}
                          >
                            <span className="shrink-0 opacity-80">
                              {formatPlanTime(plan.startHour, plan.startMinute ?? 0)} - {endLabel}
                            </span>
                            <span className={cn("line-clamp-2 break-words", plan.title === '' && "italic opacity-30", plan.isSkipped && "line-through")}>
                              {plan.title || t('enterTask')}
                            </span>
                            {plan.notes && (
                              <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-current opacity-50" title={plan.notes} />
                            )}
                            <button
                              type="button"
                              onPointerDown={(event) => event.stopPropagation()}
                              onClick={(event) => {
                                event.stopPropagation();
                                handleOpenEdit(plan, event);
                              }}
                              className="absolute bottom-0.5 right-0.5 rounded bg-muted/50 p-1 opacity-0 transition-opacity group-hover:opacity-100"
                              aria-label="Chỉnh sửa task"
                            >
                              <Edit2 className="h-2 w-2 md:h-3 md:w-3" />
                            </button>
                          </div>
                        );
                      })}
                      {showCurrentTime && (
                        <div
                          aria-label={`Current time ${formatPlanTime(currentTime.getHours(), currentTime.getMinutes())}`}
                          className="pointer-events-none absolute inset-x-0 z-30 border-t-2 border-red-500"
                          style={{ top: currentTime.getMinutes() * PROFESSIONAL_HOUR_HEIGHT / 60 }}
                        >
                          <span className="absolute -left-1 -top-1.5 h-2 w-2 rounded-full bg-red-500" />
                        </div>
                      )}
                      {dragTarget?.day === dayKey && dragTarget.hour === hour && (
                        <div className="pointer-events-none absolute inset-x-0 top-0 z-20 h-1 rounded-full bg-primary shadow-[0_0_0_2px_color-mix(in_srgb,var(--primary)_25%,transparent)]" />
                      )}
                      {pasteActionCell === cellKey && (
                        <button
                          type="button"
                          className="absolute inset-1 z-40 flex items-center justify-center gap-1 rounded-md bg-primary px-1 text-[10px] font-bold text-primary-foreground shadow"
                          onClick={(event) => {
                            event.stopPropagation();
                            void handlePasteTask(day, hour);
                          }}
                        >
                          <Clipboard className="h-3 w-3" />
                          <span>Dán task</span>
                        </button>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        ) : (
          <tbody style={{ background: 'transparent', backgroundColor: 'transparent' }}>
            {HOURS.map(hour => (
              <tr key={hour} data-schedule-hour={hour} className="h-10 md:h-12" style={{ background: 'transparent', backgroundColor: 'transparent' }}>
                <td className="relative border text-center font-black text-[10px] md:text-xs sticky left-0 z-20 border-border text-foreground after:absolute after:inset-y-0 after:right-[-1px] after:w-px after:bg-border after:content-['']" style={{ backgroundColor: 'var(--card)', borderColor: theme === 'light' ? '#000' : 'var(--border)' }}>
                  {hour}:00
                </td>
                {daysOfCurrentWeek.map((day, dayIndex) => {
                  const dayKey = format(day, 'yyyy-MM-dd');
                  const plan = planMap.get(`${dayKey}#${hour}`);
                  const isPartOfPreviousPlan = occupiedHoursMap.has(`${dayKey}#${hour}`);

                  return (
                    <ScheduleCell
                      key={dayIndex}
                      dayKey={dayKey}
                      dayIndex={dayIndex}
                      hour={hour}
                      plan={plan}
                      isPartOfPreviousPlan={isPartOfPreviousPlan}
                      day={day}
                      handleUnifiedClick={handleUnifiedClick}
                      handlePasteTask={handlePasteTask}
                      showPasteAction={pasteActionCell === `${dayKey}#${hour}`}
                      handleShowPasteAction={setPasteActionCell}
                      handleOpenEdit={handleOpenEdit}
                      handlePlanClick={handlePlanClick}
                      handlePlanPointerDown={handlePlanPointerDown}
                      handlePlanPointerMove={handlePlanPointerMove}
                      handlePlanPointerUp={handlePlanPointerUp}
                      handlePlanTouchStart={handlePlanTouchStart}
                      handlePlanTouchMove={handlePlanTouchMove}
                      handlePlanTouchEnd={handlePlanTouchEnd}
                      isDragging={draggingPlanId === plan?.id}
                      isDropTarget={Boolean(plan && dragTarget?.day === dayKey && dragTarget.hour >= hour && dragTarget.hour * 60 < getPlanEndMinutes(plan))}
                      dropTargetHour={dragTarget?.day === dayKey ? dragTarget.hour : null}
                      t={t}
                      boardOpacity={visibleBoardOpacity}
                      quickEditEnabled={quickEditEnabled}
                    />
                  );
                })}
              </tr>
            ))}
          </tbody>
        )}
      </table>
      </div>
      {onCreateShare && <div
        className="flex justify-end border-t border-border p-1.5"
        style={{ backgroundColor: theme === 'dark' ? 'var(--card)' : '#f5f5f5' }}
      >
        <Button type="button" variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:bg-primary/10 hover:text-primary" aria-label="Chia sẻ lịch" title="Chia sẻ lịch" onClick={() => { setShareEndWeek(format(currentWeekStart, 'yyyy-MM-dd')); setShareLink(''); setShareId(''); setShareDialogOpen(true); }}>
          <Share2 className="h-4 w-4" />
        </Button>
      </div>}

      <Dialog open={exportPreview !== null} onOpenChange={(open) => { if (!open) closeExportPreview(); }}>
        <DialogContent className="max-w-2xl bg-card">
          <DialogHeader>
            <DialogTitle className="text-foreground">Xem trước file tải xuống</DialogTitle>
            <DialogDescription className="text-muted-foreground">
              Kiểm tra lịch rồi bấm Tải xuống để lưu file vào máy.
            </DialogDescription>
          </DialogHeader>
          {exportPreview && (
            <>
              <div className="max-h-[60vh] overflow-auto rounded-lg border border-border bg-white p-2">
                <img src={exportPreview.dataUrl} alt="Xem trước lịch tuần" className="h-auto w-full" />
              </div>
              <p className="truncate text-xs text-muted-foreground">{exportPreview.filename}</p>
              <DialogFooter className="gap-2 sm:justify-between">
                <Button type="button" variant="ghost" onClick={closeExportPreview}>Hủy</Button>
                <div className="flex gap-2">
                  <Button type="button" variant="outline" onClick={() => void shareOrOpenFile(exportPreview.blob, exportPreview.filename, exportPreview.objectUrl)}>
                    Chia sẻ
                  </Button>
                  <Button type="button" onClick={confirmExportPreview}>
                    Tải xuống
                  </Button>
                </div>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={shareDialogOpen} onOpenChange={setShareDialogOpen}>
        <DialogContent className="max-w-md bg-card">
          <DialogHeader>
            <DialogTitle>Chia sẻ lịch</DialogTitle>
            <DialogDescription>Chọn tuần cuối. Tất cả tuần từ tuần hiện tại đến tuần này sẽ nằm trong cùng một link chỉ xem và tự động xoá sau 24 giờ.</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="share-end-week">Chia sẻ đến</Label>
            <Select value={shareEndWeek} onValueChange={setShareEndWeek}>
              <SelectTrigger id="share-end-week"><SelectValue /></SelectTrigger>
              <SelectContent>
                {shareWeekOptions.map((week) => <SelectItem key={week.toISOString()} value={format(week, 'yyyy-MM-dd')}>Tuần {format(week, 'w')} ({format(week, 'd/M')})</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          {shareLink && <div className="space-y-2"><Label htmlFor="share-link">Link chia sẻ mới tạo</Label><Input id="share-link" readOnly value={shareLink} onFocus={(event) => event.currentTarget.select()} /><div className="flex flex-wrap gap-2"><Button type="button" variant="outline" className="flex-1" onClick={() => window.location.assign(shareLink)}><ExternalLink className="mr-1.5 h-4 w-4" />Mở link</Button><Button type="button" className="flex-1" onClick={() => { void shareLinkOrCopy(shareLink).then(() => toast.success(navigator.share ? 'Đã mở menu chia sẻ' : 'Đã sao chép link')).catch(() => toast.error('Không thể chia sẻ link')); }}>{navigator.share ? 'Chia sẻ link' : 'Sao chép link'}</Button>{onCancelShare && <Button type="button" variant="destructive" onClick={async () => { await onCancelShare(shareId); setShareLink(''); setShareId(''); toast.success('Đã hủy chia sẻ'); }}>Hủy chia sẻ</Button>}</div></div>}
          {sharedLinks.length > 0 && <div className="space-y-2 border-t border-border pt-3"><Label>Link đã tạo</Label>{sharedLinks.map((link) => { const url = `${window.location.origin}/?share=${encodeURIComponent(link.id)}`; return <div key={link.id} className="space-y-2 rounded-md border border-border p-2"><div className="flex items-center justify-between gap-2 text-xs"><span className="truncate text-muted-foreground">Tuần {link.startWeek} đến {link.endWeek}</span><span className="shrink-0 text-muted-foreground">Tự động xoá sau {format(new Date(link.expiresAt.toMillis()), 'd/M/yyyy HH:mm')}</span></div><Input readOnly value={url} onFocus={(event) => event.currentTarget.select()} /><div className="flex flex-wrap gap-2"><Button type="button" variant="outline" className="flex-1" onClick={() => window.location.assign(url)}><ExternalLink className="mr-1.5 h-4 w-4" />Mở link</Button><Button type="button" className="flex-1" onClick={() => { void shareLinkOrCopy(url).then(() => toast.success(navigator.share ? 'Đã mở menu chia sẻ' : 'Đã sao chép link')).catch(() => toast.error('Không thể chia sẻ link')); }}>{navigator.share ? 'Chia sẻ link' : 'Sao chép link'}</Button>{onCancelShare && <Button type="button" variant="ghost" className="opacity-60" onClick={async () => { await onCancelShare(link.id); if (link.id === shareId) { setShareLink(''); setShareId(''); } toast.success('Đã hủy chia sẻ'); }}>Hủy chia sẻ</Button>}</div></div>; })}</div>}
          {!shareLink && <Button type="button" className="w-full" disabled={isSharing} onClick={() => void createShareLink()}>{isSharing ? 'Đang tạo link...' : 'Tạo link chia sẻ'}</Button>}
        </DialogContent>
      </Dialog>

      <Dialog open={deleteConfirmOpen} onOpenChange={setDeleteConfirmOpen}>
        <DialogContent className="sm:rounded-2xl border-border max-w-xs bg-card p-5">
          <DialogHeader>
            <DialogTitle className="pr-10 text-foreground text-base leading-6">{t('confirmDeleteTask')}</DialogTitle>
            {editingPlan
              && editingPlan.applyMode !== 'none'
              && !isAppliedOccurrence(editingPlan)
              && getAppliedPlansForSource(editingPlan).length > 0 && (
                <DialogDescription>{t('chooseDeleteScope')}</DialogDescription>
              )}
          </DialogHeader>
          {editingPlan
            && editingPlan.applyMode !== 'none'
            && !isAppliedOccurrence(editingPlan)
            && getAppliedPlansForSource(editingPlan).length > 0 ? (
              <div className="flex flex-col gap-2 pt-2">
                <Button variant="destructive" size="sm" onClick={confirmDeleteCurrentPlan} className="!bg-red-600 !text-white !opacity-100 hover:!bg-red-700">
                  {t('deleteCurrentTask')}
                </Button>
                <Button variant="destructive" size="sm" onClick={confirmDeleteAppliedPlans} className="!bg-red-600 !text-white !opacity-100 hover:!bg-red-700">
                  {t('deleteAppliedTasks')}
                </Button>
                <Button variant="outline" size="sm" onClick={() => setDeleteConfirmOpen(false)} className="border-border bg-card text-foreground hover:bg-muted">
                  {t('cancel')}
                </Button>
              </div>
            ) : (
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="outline" size="sm" onClick={() => setDeleteConfirmOpen(false)} className="border-border bg-card text-foreground hover:bg-muted">
                  {t('cancel')}
                </Button>
                <Button variant="destructive" size="sm" onClick={confirmDeleteCurrentPlan} className="!bg-red-600 !text-white !opacity-100 hover:!bg-red-700">
                  {t('delete')}
                </Button>
              </div>
            )}
        </DialogContent>
      </Dialog>

      <Dialog open={pendingMove !== null} onOpenChange={(open) => { if (!open) setPendingMove(null); }}>
        <DialogContent className="sm:rounded-2xl border-border max-w-sm bg-card">
          <DialogHeader>
            <DialogTitle className="text-foreground text-base">Xác nhận thay đổi lịch?</DialogTitle>
            <DialogDescription className="text-muted-foreground">
              {pendingMove && `Task "${pendingMove.conflictingPlan.title || t('enterTask')}" đang bắt đầu lúc ${formatPlanTime(pendingMove.conflictingPlan.startHour, pendingMove.conflictingPlan.startMinute ?? 0)}. Task mới sẽ được chèn vào và task hiện tại sẽ lùi đến sau task mới.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:justify-end">
            <Button type="button" variant="ghost" onClick={() => setPendingMove(null)}>Hủy</Button>
            <Button type="button" onClick={confirmPendingMove}>Xác nhận</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent
          allowTouchScroll
          allowDrag={false}
          className="sm:rounded-2xl border-border max-w-sm bg-card flex max-h-[calc(100dvh-2rem)] min-h-0 flex-col overflow-hidden"
        >
          <DialogHeader draggable={false} className="shrink-0">
            <DialogTitle className="text-foreground">
              {allPlans.some(p => p.id === editingPlan?.id) ? t('editPlan') : t('addPlan')}
            </DialogTitle>
            <DialogDescription className="text-muted-foreground">
              {editingPlan && `${formatPlanTime(editingPlan.startHour, editingPlan.startMinute ?? 0)} — ${format(new Date(editingPlan.date), 'EEE, d/M')}`}
            </DialogDescription>
            {(() => {
              const sourcePlan = getAppliedSourcePlan(editingPlan);
              return sourcePlan?.applyMode === 'week' || sourcePlan?.applyMode === 'day' ? (
                <div className="space-y-1">
                  <p className="text-xs text-muted-foreground">
                    {sourcePlan.applyMode === 'day'
                      ? t('appliedByDay').replace('{day}', format(new Date(sourcePlan.date), 'd/M/yyyy'))
                      : t('appliedByWeek').replace('{week}', String(getISOWeek(new Date(sourcePlan.date))))}
                  </p>
                  {sourcePlan.applyMode === 'week' && (
                    <p className="text-xs text-muted-foreground">
                      {t('applyMode')}: {t('applyToWeek')} · {t('applyWeeklyEvery')} {sourcePlan.applyWeekInterval ?? 0} {t('weeks')}
                    </p>
                  )}
                </div>
              ) : null;
            })()}
          </DialogHeader>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain touch-pan-y py-2">
            <div className="grid gap-4">
            <div className="grid grid-cols-4 items-center gap-3">
              <Label htmlFor="title" className="text-right text-xs font-bold text-muted-foreground">
                {t('title')}
              </Label>
              <Input
                id="title"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                className="col-span-3 font-semibold bg-muted/50 border-border"
                placeholder={t('enterTask')}
                readOnly={typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches && !allowTextInput}
                onPointerDown={handleTitlePointerDown}
                onFocus={handleTextFieldInteraction}
                onKeyDown={(e) => { if (e.key === 'Enter') handleSave(); }}
              />
            </div>
            <div className="grid grid-cols-2 items-start gap-3">
              <div className="space-y-2">
                <Label className="text-xs font-bold text-muted-foreground">
                  {t('startTime')}
                </Label>
                <div className="flex items-center gap-1">
                  <span className="flex h-10 min-w-0 flex-1 items-center justify-center rounded-md border border-border bg-muted/50 px-2 font-medium">
                    {formatPlanTime(editingPlan?.startHour ?? 0, 0).slice(0, 2)}
                  </span>
                  <span>:</span>
                  <Select value={String(newStartMinute)} onValueChange={(v) => setNewStartMinute(Number(v))}>
                    <SelectTrigger aria-label={t('startTime')} className="h-10 data-[size=default]:h-10 min-w-0 flex-1 bg-muted/50 px-2 border-border">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {START_MINUTE_OPTIONS.map((minute) => (
                        <SelectItem key={minute} value={String(minute)}>{String(minute).padStart(2, '0')}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-2">
                <Label className="text-xs font-bold text-muted-foreground">
                  {t('endTime')}
                </Label>
                <div className="flex items-center gap-1">
                  <Select
                    value={String((editingPlan?.startHour ?? 0) + newDuration)}
                    onValueChange={(v) => setNewDuration(Number(v) - (editingPlan?.startHour ?? 0))}
                  >
                    <SelectTrigger aria-label={t('endTime')} className="h-10 data-[size=default]:h-10 min-w-0 flex-1 bg-muted/50 px-2 border-border">
                      <SelectValue>{formatPlanTime((editingPlan?.startHour ?? 0) + newDuration, 0).slice(0, 2)}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {Array.from({ length: editingPlan ? maxDuration(editingPlan.startHour) : 8 }, (_, i) => i + 1).map((hours) => (
                        <SelectItem
                          key={hours}
                          value={String((editingPlan?.startHour ?? 0) + hours)}
                        >
                          {formatPlanTime((editingPlan?.startHour ?? 0) + hours, 0).slice(0, 2)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <span>:</span>
                  <Select value={String(newEndMinute)} onValueChange={(v) => setNewEndMinute(Number(v))}>
                    <SelectTrigger aria-label={t('endTime')} className="h-10 data-[size=default]:h-10 min-w-0 flex-1 bg-muted/50 px-2 border-border">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {START_MINUTE_OPTIONS.map((minute) => (
                        <SelectItem key={minute} value={String(minute)}>{String(minute).padStart(2, '0')}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>{t('totalDuration')}</span>
              <span className="font-semibold text-foreground">
                {((getPlanDurationMinutes({
                  startHour: editingPlan?.startHour ?? 0,
                  startMinute: newStartMinute,
                  duration: newDuration,
                  endMinute: newEndMinute,
                }) / 60).toLocaleString(language === 'vi' ? 'vi-VN' : 'en-US', { maximumFractionDigits: 2 }))} {t('hours_suffix')}
              </span>
            </div>
            <div className="grid grid-cols-4 items-center gap-3">
              <Label className="text-right text-xs font-bold text-muted-foreground">
                {t('color')}
              </Label>
              <div className="col-span-3 flex gap-2 flex-wrap">
                {TASK_COLOR_OPTIONS.map(color => (
                  <button
                    key={color}
                    type="button"
                    className={cn(
                      "w-7 h-7 rounded-full border-2 transition-all hover:scale-110",
                      COLOR_MAP[color],
                      "border-border",
                      newColor === color && "ring-2 ring-primary ring-offset-2 scale-110"
                    )}
                    style={{ backgroundColor: PLAN_BACKGROUND_COLORS[color] }}
                    onClick={() => {
                      setNewColor(color);
                    }}
                    title={color}
                  />
                ))}
              </div>
            </div>
            {editingPlan && (
              <>
                <div className="grid grid-cols-4 items-center gap-3">
                  <Label className="w-full text-left text-xs font-bold leading-4 text-muted-foreground">
                    {language === 'vi' ? <>Chế độ<br />áp dụng</> : t('applyMode')}
                  </Label>
                  <div className="col-span-3 flex gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant={newApplyMode === 'day' ? 'default' : 'outline'}
                      className="flex-1"
                      onClick={() => {
                        setNewApplyMode((prev) => {
                          const nextMode = prev === 'day' ? 'none' : 'day';
                          if (nextMode === 'day' && !newApplyUntil) {
                            setNewApplyUntil(defaultApplyUntilDate);
                          }
                          return nextMode;
                        });
                      }}
                    >
                      {t('applyToDay')}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={newApplyMode === 'week' ? 'default' : 'outline'}
                      className="flex-1"
                      onClick={() => {
                        setNewApplyMode((prev) => {
                          const nextMode = prev === 'week' ? 'none' : 'week';
                          if (nextMode === 'week' && !newApplyUntil) {
                            setNewApplyUntil(defaultApplyUntilDate);
                          }
                          return nextMode;
                        });
                      }}
                    >
                      {t('applyToWeek')}
                    </Button>
                  </div>
                </div>
                {newApplyMode === 'day' && (
              <div className="grid grid-cols-4 items-center gap-3">
                <Label className="text-right text-xs font-bold text-muted-foreground">
                  {t('applyDailyUntil')}
                </Label>
                <div className="col-span-3 flex gap-2 items-center">
                  <Input type="date" value={newApplyUntil || ''} onChange={(e) => setNewApplyUntil(e.target.value || undefined)} className="w-44 bg-muted/50 border-border" />
                </div>
              </div>
            )}
              {newApplyMode === 'week' && (
              <>
                <div className="grid grid-cols-4 items-center gap-3">
                  <Label className="text-right text-xs font-bold text-muted-foreground">
                    {t('applyWeeklyEvery')}
                  </Label>
                  <div className="col-span-3 flex items-center gap-2">
                    <Input
                      type="text"
                      inputMode="numeric"
                      value={String(newApplyWeekInterval)}
                      onChange={(e) => {
                        const digits = e.target.value.replace(/\D/g, '');
                        setNewApplyWeekInterval(digits ? Number(digits) : 0);
                      }}
                      className="w-20 bg-muted/50 border-border"
                    />
                    <span className="text-xs text-muted-foreground">{t('weeks')}</span>
                    <span className="ml-auto text-xs font-medium text-muted-foreground">{t('week')} {displayWeekTarget}</span>
                  </div>
                </div>
                <div className="grid grid-cols-4 items-center gap-3">
                  <Label className="text-right text-xs font-bold text-muted-foreground">
                    {t('applyWeeklyTo')}
                  </Label>
                  <div className="col-span-3 flex gap-2 flex-wrap">
                    {WEEK_DAYS.map((d: WeekDay) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setNewApplyWeekDays((prev) => prev.includes(d) ? prev.filter((x: WeekDay) => x !== d) : [...prev, d])}
                        className={cn("px-2 py-1 rounded-md border", newApplyWeekDays.includes(d) ? 'bg-primary text-primary-foreground' : 'bg-muted/50 border-border')}
                      >
                        {d.toUpperCase()}
                      </button>
                    ))}
                  </div>
                </div>
              </>
                )}
              </>
            )}
            <div className="grid grid-cols-4 items-start gap-3">
              <Label className="text-right text-xs font-bold pt-2 text-muted-foreground">
                {t('notes')}
              </Label>
              <div className="col-span-3 relative">
                <Textarea
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  placeholder={t('notesPlaceholder')}
                  rows={2}
                  readOnly={typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches && !allowTextInput}
                  onPointerDown={handleTextFieldInteraction}
                  onFocus={handleTextFieldInteraction}
                  className="pr-10 text-xs resize-none bg-muted/50 border-border placeholder:text-muted-foreground"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="absolute right-1 top-1 h-7 w-7"
                  aria-label="Phóng to phần ghi chú"
                  title="Phóng to phần ghi chú"
                  onClick={() => {
                    setExpandedNotesDraft(newNotes);
                    setExpandedNotesOpen(true);
                  }}
                >
                  <Maximize2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
            </div>
          </div>
          <DialogFooter className="col-span-full w-[calc(100%+2rem)] shrink-0 flex flex-row justify-between gap-2">
            {allPlans.some(p => p.id === editingPlan?.id) && (
              <div className="flex items-center">
                <Button type="button" variant="outline" size="icon" onClick={() => void handleCopy()} className="mr-2 h-8 w-8" aria-label="Sao chép task" title="Sao chép task">
                  <Copy className="h-4 w-4" />
                </Button>
                <Button variant="destructive" size="sm" onClick={handleDelete} className="bg-destructive hover:bg-destructive/90 flex items-center gap-2 px-4 py-2">
                  <Trash2 className="w-4 h-4" />
                  <span className="text-sm">{t('delete')}</span>
                </Button>
              </div>
            )}
            <div className="flex gap-2 ml-auto">
              <Button variant="ghost" size="sm" onClick={() => setIsDialogOpen(false)} className="text-muted-foreground">
                {t('cancel')}
              </Button>
              <Button type="button" onClick={handleSave} size="sm" className="bg-primary hover:bg-primary/90 text-primary-foreground z-60 pointer-events-auto">
                {t('save')}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={expandedNotesOpen}
        onOpenChange={(open) => {
          setExpandedNotesOpen(open);
          if (!open) setExpandedNotesDraft(newNotes);
        }}
      >
        <DialogContent
          showCloseButton={false}
          allowTouchScroll
          className="flex max-h-[calc(100dvh-2rem)] min-h-0 max-w-2xl flex-col overflow-hidden border-border bg-card sm:rounded-2xl"
        >
          <DialogHeader className="shrink-0">
            <DialogTitle>{t('notes')}</DialogTitle>
          </DialogHeader>
          <Textarea
            autoFocus
            value={expandedNotesDraft}
            onChange={(event) => setExpandedNotesDraft(event.target.value)}
            placeholder={t('notesPlaceholder')}
            className="min-h-0 flex-1 resize-none bg-muted/50 text-sm"
          />
          <DialogFooter className="shrink-0 flex-row justify-end">
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setExpandedNotesDraft(newNotes);
                setExpandedNotesOpen(false);
              }}
            >
              {t('cancel')}
            </Button>
            <Button
              type="button"
              onClick={() => {
                setNewNotes(expandedNotesDraft);
                setExpandedNotesOpen(false);
              }}
            >
              {t('save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={notePreviewPlan !== null}
        onOpenChange={(open) => {
          if (!open) setNotePreviewPlan(null);
        }}
      >
        <DialogContent className="max-w-lg bg-card">
          <DialogHeader>
            <DialogTitle>{notePreviewPlan?.title || t('notes')}</DialogTitle>
            <DialogDescription>{t('notes')}</DialogDescription>
          </DialogHeader>
          <div className="max-h-[60vh] overflow-y-auto whitespace-pre-wrap break-words text-sm text-foreground">
            {notePreviewPlan?.notes}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={grayTaskToResolve !== null}
        onOpenChange={(open) => {
          if (!open) setGrayTaskToResolve(null);
        }}
      >
        <DialogContent className="max-w-md bg-card">
          <DialogHeader>
            <DialogTitle>{t('grayTaskPrompt')}</DialogTitle>
            <DialogDescription>{grayTaskToResolve?.title}</DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-wrap gap-2 sm:justify-end">
            <Button
              type="button"
              className="border border-[#5e972c] bg-[#92D050] text-black hover:bg-[#82c442]"
              onClick={() => {
                if (!grayTaskToResolve) return;
                void onUpdatePlan({ id: grayTaskToResolve.id, color: 'green', isSkipped: false });
                setGrayTaskToResolve(null);
              }}
            >
              {t('markCompleted')}
            </Button>
            <Button
              type="button"
              variant="outline"
              className="border border-[#666] bg-[#7F7F7F] text-white line-through hover:bg-[#707070] hover:text-white"
              onClick={() => {
                if (!grayTaskToResolve) return;
                void onUpdatePlan({ id: grayTaskToResolve.id, color: 'gray', isSkipped: true }, { suppressCompletionToast: true });
                setGrayTaskToResolve(null);
              }}
            >
              {t('notPerformed')}
            </Button>
            <Button
              type="button"
              variant="outline"
              className="border-2 border-slate-300 bg-[#7F7F7F] text-white hover:bg-[#707070] hover:text-white"
              onClick={() => {
                if (!grayTaskToResolve) return;
                void onUpdatePlan({ id: grayTaskToResolve.id, color: 'gray', isSkipped: false }, { suppressCompletionToast: true });
                setGrayTaskToResolve(null);
              }}
            >
              {t('notCompleted')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export const ScheduleGrid = React.memo(ScheduleGridComponent);
