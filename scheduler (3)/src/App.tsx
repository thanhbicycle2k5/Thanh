/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as React from 'react';
import { 
  format, 
  startOfWeek, 
  addWeeks, 
  subDays,
  subWeeks, 
  isSameWeek,
  isAfter,
  getISOWeek,
  getISOWeekYear,
} from 'date-fns';
import { enUS, vi } from 'date-fns/locale';
import { Plan, NotificationSound, WeekTransitionEffect, MusicPlaybackMode, MusicTrack, AIProvider, LocalAIModel } from './types';
import { storage, normalizeSettings, defaultSettings, mergeSettingsForSync, getSettingsTimestamp } from './lib/storage';
import { mergePlans, reconcilePlans, undoLatestPlanChanges, markPlanForSync, getDeviceId, enqueueSyncOperation, clearQueuedOperation, flushSyncQueue, hasQueuedOperations, getPendingPlanSyncOperations, getUnconfirmedLocalPlans, shouldMigrateGuestPlansToAccount } from './lib/sync';
import { auth, db, signInWithGoogle, signOutUser, clearAuthState, onAuthChanged, cloudStorage, subscribePlans, subscribeSettings, subscribeWeekMetas, getWeeklyLeaderboardEntries, getLeaderboardEntry, saveLeaderboardEntry, subscribeSharedScheduleLinks, updateSharedScheduleOwnerLabel, settleRedirectAuth, createSharedSchedule, deleteSharedSchedule, deleteExpiredSharedSchedules, SharedScheduleLink } from './lib/firebase';
import { doc, setDoc, Timestamp } from 'firebase/firestore';
import { PRESET_TRACKS } from './lib/musicTracks';
import { listCustomTracks, saveCustomTrack, removeCustomTrack, loadMusicPlayerState, saveMusicPlayerState, resetMusicPlayerState, getNextTrackId } from './lib/musicPlayer';
import { playNotificationSound, playCompletionMelody, playMeow, playLogoClick, playStarSparkleSound } from './lib/sounds';
import { getPlanStartDate, isPlanPastEndGracePeriod, isReminderStillRelevant } from './lib/taskTime';
import { calculatePomodoroRemainingSeconds, shouldStartPomodoroMusic } from './lib/pomodoro';
import { calculateStreak, getCompletedDayKeys, getLocalDateKey, getPlanLocalDateKey, isPlanOnLocalDate } from './lib/streak';
import { getSchedulyMessage, SchedulyStatus, getRandomPomodoroEncouragementMessage } from './lib/schedulyMessages';
import { CAT_NEWS_REMINDER_INTERVAL_MS, shouldShowCatNewsReminder } from './lib/catNewsReminder';
import { healthTipsManager } from './lib/healthTips';
import { requestUniversalNotificationPermission, registerNotificationWorker, cancelScheduledNotificationById, showImmediateNotification, buildNotificationTitle, buildNotificationBody, clearScheduledNotifications as clearAllWorkerNotifications, showNowNotification } from './lib/notification';
import { CLOCK_TIMER_ID, getAlarmOccurrenceKey, isAlarmDueAt } from './lib/alarms';
import { User } from 'firebase/auth';
import { ScheduleGrid } from './components/ScheduleGrid';
import { AnnualSummaryDialog } from './components/AnnualSummaryDialog';
import { QuickNoteEditor } from './components/QuickNoteEditor';
import { SharedScheduleView } from './components/SharedScheduleView';
import { Toaster, toast } from 'sonner';
import { 
  Calendar as CalendarIcon, 
  ChevronLeft, 
  ChevronRight, 
  Clock, 
  Trophy, 
  CheckCircle2,
  Settings,
  Moon,
  Sun,
  Volume2,
  VolumeX,
  LogOut,
  CloudIcon,
  Loader2,
  Bell,
  BellOff,
  Music,
  Plus,
  Minus,
  Trash2,
  Upload,
  Play,
  Pause,
  RotateCcw,
  Undo2,
  X,
  Timer,
  Dumbbell,
  Zap,
  BookOpen,
  Move,
  Search,
  Facebook,
  Mail,
  Phone,
  Pencil,
  Gamepad2,
  BellRing,
  Orbit,
  Sparkles,
} from 'lucide-react';
import { Calendar as CalendarUI } from '@/components/ui/calendar';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { Card, CardContent } from '@/components/ui/card';
import { translations, TranslationKey } from './lib/i18n';
import { AppSettings, Language, Theme, CatMood, CatColor, BackgroundConfig, Alarm } from './types';
import { motion, AnimatePresence } from 'motion/react';
import { DynamicCat, getCatImage } from './components/DynamicCat';
import { SpeechBubbleOverlay } from './components/SpeechBubbleOverlay';
import { BackgroundCustomizer } from './components/BackgroundCustomizer';
import { CelebrationEffect } from './components/CelebrationEffect';
import { StreakSplash } from './components/StreakSplash';
import { ClockTimerTab } from './components/ClockTimerTab';
import { CatGuide } from './components/CatGuide';
import { NewsPanel } from './components/NewsPanel';
import { getRandomCatQuote } from './data/catQuotes';
import { getRandomCatGreeting, shouldShowCatGreeting } from './data/catGreetings';
import { getRandomCatNewsReminder, getRandomNewsReopenPrompt, getRandomNewsResumption } from './data/newsDialogues';
import { checkLocalAI, LOCAL_AI_MODEL } from './services/localAI';
import { getOnDeviceAIModelName, getOnDeviceAIUnavailableReason, isOnDeviceAIModelCached, prepareOnDeviceAI } from './services/onDeviceAI';
import { getLeaderboardPeriodStarting, getLeaderboardScore, LEADERBOARD_PERIODS, LeaderboardPeriod, rankLeaderboardEntries, LeaderboardEntry } from './lib/leaderboard';
import { countUnlockedStars, getCatLevel, getCatLevelProgress, getCatLevelProgressDetails } from './lib/cosmicProgress';
import { getLevelStar } from './lib/levelStars';

import { 
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { 
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Slider } from "@/components/ui/slider";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const LazyQuizGame = React.lazy(() => import('./components/QuizGame').then(({ QuizGame }) => ({ default: QuizGame })));
const LazyCosmicJourney = React.lazy(() => import('./components/CosmicJourney').then(({ CosmicJourney }) => ({ default: CosmicJourney })));
const CAT_APP_VISITED_KEY = 'scheduly_cat_app_visited_v1';
const CAT_LAST_GREETING_AT_KEY = 'scheduly_cat_last_greeting_at_v1';
const CAT_GUIDE_TIP_ACKNOWLEDGED_KEY = 'task2goal_cat_guide_tip_acknowledged_v1';

const uploadUnconfirmedLocalPlans = async (uid: string, localPlans: Plan[], cloudPlans: Plan[]): Promise<Plan[]> => {
  const pendingPlanIds = new Set(getPendingPlanSyncOperations(uid).map((operation) => operation.planId));
  const plansToUpload = getUnconfirmedLocalPlans(localPlans, cloudPlans)
    .filter((plan) => !pendingPlanIds.has(plan.id));
  const cloudPlansById = new Map(cloudPlans.map((plan) => [plan.id, plan]));
  const savedPlans: Plan[] = [];

  for (const plan of plansToUpload) {
    const basePlan = cloudPlansById.get(plan.id);
    const operationId = enqueueSyncOperation(uid, basePlan ? 'update' : 'create', plan, undefined, basePlan);
    storage.setPendingSync(uid, 'plans', true);
    const savedPlan = await cloudStorage.savePlan(uid, plan, basePlan);
    clearQueuedOperation(uid, operationId);
    savedPlans.push(savedPlan);
  }

  if (plansToUpload.length > 0) {
    storage.setPendingSync(uid, 'plans', hasQueuedOperations(uid));
  }

  if (savedPlans.length === 0) return cloudPlans;
  const savedPlansById = new Map(savedPlans.map((plan) => [plan.id, plan]));
  return [
    ...cloudPlans.filter((plan) => !savedPlansById.has(plan.id)),
    ...savedPlans,
  ];
};

function WeekNoteEditor({ weekStart, initialNote, theme, placeholder, surfaceColor, onSave, btnSaveText, btnSavedText }: {
  weekStart: Date;
  initialNote: string;
  theme: Theme;
  placeholder: string;
  surfaceColor: string;
  onSave: (note: string) => void;
  btnSaveText: string;
  btnSavedText: string;
}) {
  const [note, setNote] = React.useState(initialNote);
  const [saved, setSaved] = React.useState(false);
  React.useEffect(() => { setNote(initialNote); }, [weekStart.toISOString()]);
  const handleSave = () => {
    onSave(note);
    setSaved(true);
    setTimeout(() => setSaved(false), 1500);
  };
  return (
    <div className="space-y-1.5">
      <Textarea
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder={placeholder}
        rows={3}
        className="text-xs resize-none w-full border-border"
        style={{ backgroundColor: surfaceColor }}
      />
      <Button
        size="sm"
        className={cn("w-full h-6 text-[10px]", saved ? "bg-[#107C41]" : "bg-muted-foreground hover:bg-muted-foreground/80")}
        onClick={handleSave}
      >
        {saved ? `✓ ${btnSavedText}` : btnSaveText}
      </Button>
    </div>
  );
}

const CountdownText = React.memo(function CountdownText({
  deadline,
  running,
  seconds,
  rounding = 'ceil',
}: {
  deadline: number | null;
  running: boolean;
  seconds: number;
  rounding?: 'ceil' | 'round';
}) {
  const [displaySeconds, setDisplaySeconds] = React.useState(seconds);

  React.useEffect(() => {
    if (!running || deadline === null) {
      setDisplaySeconds(seconds);
      return;
    }

    const update = () => {
      const remaining = (deadline - Date.now()) / 1000;
      setDisplaySeconds(Math.max(0, rounding === 'round' ? Math.round(remaining) : Math.ceil(remaining)));
    };
    update();
    const interval = window.setInterval(update, 1000);
    return () => window.clearInterval(interval);
  }, [deadline, rounding, running, seconds]);

  return (
    <>
      {Math.floor(displaySeconds / 60).toString().padStart(2, '0')}:
      {(displaySeconds % 60).toString().padStart(2, '0')}
    </>
  );
});

export default function App() {
  const shareId = typeof window !== 'undefined' ? getShareIdFromLocation(window.location) : null;
  return shareId ? <SharedScheduleView shareId={shareId} /> : <PlannerApp />;
}

export function getShareIdFromLocation(location: Pick<Location, 'pathname' | 'search' | 'hash'>): string | null {
  const queryShareId = new URLSearchParams(location.search).get('share');
  if (queryShareId) return queryShareId;

  const sharePathMatch = location.pathname.match(/^\/share\/([^/]+)\/?$/i);
  if (sharePathMatch) return decodeURIComponent(sharePathMatch[1]);

  const hashShareId = new URLSearchParams(location.hash.replace(/^#\/?/, '')).get('share');
  return hashShareId || null;
}

function HealthTipPanel({ theme, isSettingsOpen, t, lang, onActivate }: { theme: Theme; isSettingsOpen: boolean; t: (k: TranslationKey) => string; lang: Language; onActivate?: (m: CatMood) => void }) {
  const [open, setOpen] = React.useState(false);
  const [tip, setTip] = React.useState<ReturnType<typeof healthTipsManager.getAllTips>[number] | null>(null);
  const [allTips, setAllTips] = React.useState<ReturnType<typeof healthTipsManager.getAllTips>>([]);
  const [timerResetKey, setTimerResetKey] = React.useState(0);

  React.useEffect(() => {
    setAllTips(healthTipsManager.getAllTips(lang));
  }, [lang]);

  const pickTip = React.useCallback(() => {
    if (allTips.length > 0) {
      setTip(allTips[Math.floor(Math.random() * allTips.length)]);
    }
  }, [allTips]);

  React.useEffect(() => {
    if (!open) return;
    pickTip();
  }, [open, pickTip]);

  React.useEffect(() => {
    if (!open) return;
    const timeout = setTimeout(() => {
      pickTip();
      setTimerResetKey((key) => key + 1);
    }, 10000);
    return () => clearTimeout(timeout);
  }, [open, pickTip, timerResetKey]);

  React.useEffect(() => {
    if (isSettingsOpen) setOpen(false);
  }, [isSettingsOpen]);

  const handleNextTip = () => {
    pickTip();
    setTimerResetKey((key) => key + 1);
  };

  return (
    <div className="relative inline-block pointer-events-auto">
      <button
        type="button"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={() => {
          setOpen((v) => { const next = !v; if (next && onActivate) onActivate('medical'); return next; });
        }}
        className={cn(
          "h-12 w-12 rounded-full shadow-2xl flex items-center justify-center border transition-all hover:scale-110 active:scale-95 group",
          open ? "bg-[#107C41] text-white border-[#107C41] shadow-[0_0_18px_rgba(16,124,65,0.45)]" : "bg-background text-foreground border-border"
        )}
        title={t('healthTips')}
      >
        <div className="relative flex items-center justify-center">
          <BookOpen className={cn("w-6 h-6 transition-transform", open && "scale-110")} />
          <div className="absolute inset-0 flex items-center justify-center pt-0.5">
             <Plus className={cn("w-2.5 h-2.5 font-black", open ? "text-white" : "text-red-600")} strokeWidth={5} />
          </div>
        </div>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            drag
            dragMomentum={false}
            dragElastic={0.08}
            dragPropagation={false}
            dragConstraints={false}
            dragTransition={{ bounceStiffness: 500, bounceDamping: 32 }}
            initial={{ opacity: 0, scale: 0.9, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 10 }}
            style={{ touchAction: 'none' }}
            onPointerDown={(e) => e.stopPropagation()}
            className={cn(
               "absolute z-40 w-[24rem] max-w-[calc(100vw-2rem)] right-0 bottom-14 border shadow-2xl rounded-xl overflow-hidden cursor-move bg-card border-border"
            )}
          >
            <Card className="border-0 shadow-none bg-transparent">
              <CardContent className="p-0">
                <div className="flex items-center justify-between gap-3 px-4 py-3 bg-muted">
                   <span className="text-sm font-bold uppercase tracking-wider">{t('healthTips')}</span>
                   <X className="w-4 h-4 shrink-0 cursor-pointer hover:text-red-500 transition-colors" onClick={() => setOpen(false)} />
                </div>
                <div className="p-5 space-y-4">
                   <p className="text-sm leading-relaxed opacity-90">{tip?.[lang] ?? ''}</p>
                   {tip?.sourceUrl && (
                     <a
                       href={tip.sourceUrl}
                       target="_blank"
                       rel="noreferrer"
                       className="block text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground"
                     >
                       {t('healthSource')}: {tip.source}
                     </a>
                   )}
                   <p className="text-xs leading-relaxed text-muted-foreground">{t('healthTipDisclaimer')}</p>
                   <Button variant="secondary" size="sm" onClick={handleNextTip} className="w-full text-sm h-9">
                     {t('nextTip')}
                   </Button>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

class SettingsErrorBoundary extends React.Component<{
  children: React.ReactNode;
  onError: (message: string) => void;
  fallback?: React.ReactNode;
}, {
  hasError: boolean;
  errorMessage: string;
}> {
  state = { hasError: false, errorMessage: '' };

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, errorMessage: error?.message || 'Unknown error' };
  }

  componentDidCatch(error: Error) {
    console.error('Settings render error:', error);
    this.props.onError(error?.message || 'Unknown error');
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback ?? (
        <div className="flex min-h-[20rem] items-center justify-center p-6">
          <div className="rounded-3xl border border-red-200 bg-red-50 p-6 text-center">
            <p className="text-sm font-semibold text-red-800">Failed to load settings.</p>
            <p className="mt-2 text-xs text-red-700">{this.state.errorMessage}</p>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

const WEEK_COLORS = [
  { name: 'Default', value: 'bg-muted dark:bg-card' },
  { name: 'Red', value: 'bg-red-500/30 border-red-500/60' },
  { name: 'Green', value: 'bg-green-500/30 border-green-500/60' },
  { name: 'Blue', value: 'bg-blue-500/30 border-blue-500/60' },
  { name: 'Yellow', value: 'bg-yellow-500/30 border-yellow-500/60' },
  { name: 'Purple', value: 'bg-purple-500/30 border-purple-500/60' },
  { name: 'Orange', value: 'bg-orange-500/30 border-orange-500/60' },
];
const LEGACY_WEEK_COLOR_CLASSES: Record<string, string> = {
  'bg-muted': 'bg-muted dark:bg-card',
  'bg-muted dark:bg-muted': 'bg-muted dark:bg-card',
  'bg-red-500/10 border-red-500/20': 'bg-red-500/30 border-red-500/60',
  'bg-green-500/10 border-green-500/20': 'bg-green-500/30 border-green-500/60',
  'bg-blue-500/10 border-blue-500/20': 'bg-blue-500/30 border-blue-500/60',
  'bg-yellow-500/10 border-yellow-500/20': 'bg-yellow-500/30 border-yellow-500/60',
  'bg-purple-500/10 border-purple-500/20': 'bg-purple-500/30 border-purple-500/60',
  'bg-orange-500/10 border-orange-500/20': 'bg-orange-500/30 border-orange-500/60',
};

type LeaderboardErrorKind = 'index' | 'permission' | 'generic';

const getSyncErrorMessage = (error: unknown): string => {
  const message = error instanceof Error ? error.message : String(error);
  try {
    const parsed: unknown = JSON.parse(message);
    if (parsed && typeof parsed === 'object' && 'error' in parsed && typeof parsed.error === 'string') {
      const operation = 'operationType' in parsed && typeof parsed.operationType === 'string'
        ? parsed.operationType.toUpperCase()
        : null;
      const path = 'path' in parsed && typeof parsed.path === 'string' ? parsed.path : null;
      const context = [operation, path].filter(Boolean).join(' ');
      return `${context ? `${context}: ` : ''}${parsed.error}`.slice(0, 300);
    }
  } catch {
    // Keep the original error text when it is not structured Firestore data.
  }
  return message.slice(0, 300);
};

const getLeaderboardErrorKind = (error: unknown): LeaderboardErrorKind => {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    if (error.code === 'failed-precondition') return 'index';
    if (error.code === 'permission-denied') return 'permission';
  }
  return 'generic';
};

const Logo = ({ className, onClick }: { className?: string; onClick?: () => void }) => (
  <button
    type="button"
    onClick={onClick}
    className={cn('subtle-hover-border inline-flex shrink-0 overflow-hidden border-2 border-transparent bg-white transition-transform hover:scale-[1.02] active:scale-95 cursor-pointer', className)}
    aria-label="Task2Goal logo"
  >
    <img
      src="/task2goal-app-icon.png"
      alt="Task2Goal"
      className="h-full w-full object-contain object-center"
    />
  </button>
);

function PlannerApp() {
  const [plans, setPlans] = React.useState<Plan[]>(() => storage.getPlans());
  const [weekMetas, setWeekMetas] = React.useState<Record<string, any>>(() => storage.getWeekMetas());
  const [isSummaryOpen, setIsSummaryOpen] = React.useState(false);
  const [isSearchOpen, setIsSearchOpen] = React.useState(false);
  const [quickTaskEditEnabled, setQuickTaskEditEnabled] = React.useState(false);
  const [searchQuery, setSearchQuery] = React.useState('');
  const searchInputRef = React.useRef<HTMLInputElement>(null);
  const plansRef = React.useRef<Plan[]>(plans);
  const undoSnapshotRef = React.useRef<Plan[] | null>(null);
  const undoAfterSnapshotRef = React.useRef<Plan[] | null>(null);
  const undoCaptureScheduledRef = React.useRef(false);
  const undoHideTimerRef = React.useRef<number | null>(null);
  const isUndoingRef = React.useRef(false);
  const [canUndo, setCanUndo] = React.useState(false);
  const [isUndoSaving, setIsUndoSaving] = React.useState(false);
  const [undoSavingSeconds, setUndoSavingSeconds] = React.useState(0);
  const weekMetasRef = React.useRef<Record<string, any>>(weekMetas);
  const settingsRef = React.useRef<AppSettings>(normalizeSettings(defaultSettings));
  React.useEffect(() => {
    plansRef.current = plans;
  }, [plans]);

  const captureUndoSnapshot = React.useCallback(() => {
    if (isUndoingRef.current || undoCaptureScheduledRef.current) return;

    if (undoHideTimerRef.current !== null) {
      window.clearTimeout(undoHideTimerRef.current);
    }
    undoSnapshotRef.current = plansRef.current;
    undoAfterSnapshotRef.current = plansRef.current;
    undoCaptureScheduledRef.current = true;
    setCanUndo(true);
    window.setTimeout(() => {
      undoCaptureScheduledRef.current = false;
    }, 0);
    undoHideTimerRef.current = window.setTimeout(() => {
      undoSnapshotRef.current = null;
      undoAfterSnapshotRef.current = null;
      setCanUndo(false);
      undoHideTimerRef.current = null;
    }, 5000);
  }, []);

  React.useEffect(() => () => {
    if (undoHideTimerRef.current !== null) {
      window.clearTimeout(undoHideTimerRef.current);
    }
  }, []);

  React.useEffect(() => {
    if (!isUndoSaving) {
      setUndoSavingSeconds(0);
      return;
    }

    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      setUndoSavingSeconds(Math.floor((Date.now() - startedAt) / 1000));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isUndoSaving]);
  React.useEffect(() => {
    weekMetasRef.current = weekMetas;
  }, [weekMetas]);
  const [isSettingsOpen, setIsSettingsOpen] = React.useState(false);
  const [isSettingsCloseConfirmOpen, setIsSettingsCloseConfirmOpen] = React.useState(false);
  const [gymRestOpen, setGymRestOpen] = React.useState(false);
  const [gymRestRunning, setGymRestRunning] = React.useState(false);
  const [gymRestRemaining, setGymRestRemaining] = React.useState(60);
  const [gymRestEndAt, setGymRestEndAt] = React.useState<number | null>(null);
  const [gymRestRound, setGymRestRound] = React.useState(1);
  const [gymRestSets, setGymRestSets] = React.useState(4);
  const [gymRestMessage, setGymRestMessage] = React.useState('');
  const [gymRestCustomOpen, setGymRestCustomOpen] = React.useState(false);
  const [activeSettingsTab, setActiveSettingsTab] = React.useState('general');
  const [user, setUser] = React.useState<User | null>(null);
  const activeUid = user?.uid ?? auth.currentUser?.uid ?? null;
  const pendingPlanOperations = activeUid ? getPendingPlanSyncOperations(activeUid) : [];
  const pendingSyncScopes = activeUid ? ([
    ['plans', storage.hasPendingSyncFor(activeUid, 'plans') || pendingPlanOperations.length > 0],
    ['week_meta', storage.hasPendingSyncFor(activeUid, 'week_meta')],
    ['settings', storage.hasPendingSyncFor(activeUid, 'settings')],
  ] as const).filter(([, pending]) => pending).map(([scope]) => scope) : [];
  const pendingOperationCounts = pendingPlanOperations.reduce((counts, operation) => {
    counts[operation.type] += 1;
    return counts;
  }, { create: 0, update: 0, delete: 0 });
  const [authLoading, setAuthLoading] = React.useState(true);
  const [syncing, setSyncing] = React.useState(false);
  const [lastSyncedAt, setLastSyncedAt] = React.useState<string | null>(null);
  const [lastFirestoreError, setLastFirestoreError] = React.useState<string | null>(null);
  const [lastFirestoreErrorAt, setLastFirestoreErrorAt] = React.useState<string | null>(null);
  const recordSyncSuccess = React.useCallback(() => {
    setLastSyncedAt(new Date().toISOString());
  }, []);
  const recordSyncError = React.useCallback((error: unknown) => {
    setLastFirestoreError(getSyncErrorMessage(error));
    setLastFirestoreErrorAt(new Date().toISOString());
  }, []);
  React.useEffect(() => {
    setLastSyncedAt(null);
    setLastFirestoreError(null);
    setLastFirestoreErrorAt(null);
  }, [activeUid]);
  const [isCalendarOpen, setIsCalendarOpen] = React.useState(false);
  const [isQuickNoteOpen, setIsQuickNoteOpen] = React.useState(false);
  const [isTodayPopoverOpen, setIsTodayPopoverOpen] = React.useState(false);
  const [isLeaderboardOpen, setIsLeaderboardOpen] = React.useState(false);
  const [isQuizOpen, setIsQuizOpen] = React.useState(false);
  const [isCosmicOpen, setIsCosmicOpen] = React.useState(false);
  const [isLevelProgressOpen, setIsLevelProgressOpen] = React.useState(false);
  const closeCosmicJourney = React.useCallback(() => setIsCosmicOpen(false), []);
  const [openWeekPopoverKey, setOpenWeekPopoverKey] = React.useState<string | null>(null);
  const [isOnline, setIsOnline] = React.useState(navigator.onLine);
  const [streakTodayKey, setStreakTodayKey] = React.useState(() => getLocalDateKey(new Date()));
  const previousStreakSnapshotRef = React.useRef<{ dateKey: string; current: number } | null>(null);
  const notificationToggleInFlightRef = React.useRef(false);
  const [settingsState, setSettings] = React.useState<AppSettings>(() => normalizeSettings(storage.getSettings()));
  const [displayNameDraft, setDisplayNameDraft] = React.useState(() => normalizeSettings(storage.getSettings()).displayName);
  const [isDisplayNameSaveConfirmOpen, setIsDisplayNameSaveConfirmOpen] = React.useState(false);
  const [scheduleDraft, setScheduleDraft] = React.useState<Pick<
    AppSettings,
    'startHour' | 'endHour' | 'showLunarCalendar' | 'weekTransitionEffect' | 'backgroundConfig' | 'boardOpacity'
  >>(() => {
    const settings = normalizeSettings(storage.getSettings());
    return {
      startHour: settings.startHour,
      endHour: settings.endHour,
      showLunarCalendar: settings.showLunarCalendar,
      weekTransitionEffect: settings.weekTransitionEffect,
      backgroundConfig: settings.backgroundConfig,
      boardOpacity: settings.boardOpacity,
    };
  });
  const scheduleDraftBackgroundBaselineRef = React.useRef({
    backgroundConfig: scheduleDraft.backgroundConfig,
    boardOpacity: scheduleDraft.boardOpacity,
  });
  const [isAISettingsExpanded, setIsAISettingsExpanded] = React.useState(false);
  const [settingsError, setSettingsError] = React.useState<string | null>(null);
  const [sharedLinks, setSharedLinks] = React.useState<SharedScheduleLink[]>([]);
  const [leaderboardPeriod, setLeaderboardPeriod] = React.useState<LeaderboardPeriod>('week');
  const [leaderboardEntries, setLeaderboardEntries] = React.useState<LeaderboardEntry[]>([]);
  const [leaderboardError, setLeaderboardError] = React.useState<LeaderboardErrorKind | null>(null);
  const [isLeaderboardLoading, setIsLeaderboardLoading] = React.useState(false);
  const leaderboardLoadedUserScoresRef = React.useRef<Partial<Record<LeaderboardPeriod, string>>>({});
  const [leaderboardLoadedUserPeriods, setLeaderboardLoadedUserPeriods] = React.useState<string | null>(null);
  const weekMetaSaveTimersRef = React.useRef<Record<string, number>>({});
  const settingsSaveTimerRef = React.useRef<number | null>(null);
  const settingsEditRevisionRef = React.useRef(0);

  React.useEffect(() => {
    return () => {
      (Object.values(weekMetaSaveTimersRef.current) as number[]).forEach((timer) => window.clearTimeout(timer));
      weekMetaSaveTimersRef.current = {};
      if (settingsSaveTimerRef.current !== null) {
        window.clearTimeout(settingsSaveTimerRef.current);
        settingsSaveTimerRef.current = null;
      }
    };
  }, [activeUid]);

  React.useEffect(() => {
    settingsRef.current = settingsState;
  }, [settingsState]);
  React.useEffect(() => {
    setDisplayNameDraft(settingsState.displayName);
  }, [settingsState.displayName]);

  const [isMobile, setIsMobile] = React.useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = React.useState(false);
  const suppressWeekPopoverClickRef = React.useRef(false);
  React.useEffect(() => {
    if (!openWeekPopoverKey) return;

    const handleOutsidePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (target.closest('[data-week-popover-content], [data-week-popover-trigger]')) return;
      suppressWeekPopoverClickRef.current = true;
      event.stopPropagation();
      setOpenWeekPopoverKey(null);
    };

    const handleDismissedClick = (event: MouseEvent) => {
      if (!suppressWeekPopoverClickRef.current) return;
      suppressWeekPopoverClickRef.current = false;
      event.preventDefault();
      event.stopPropagation();
    };

    document.addEventListener('pointerdown', handleOutsidePointerDown, true);
    document.addEventListener('click', handleDismissedClick, true);
    return () => {
      document.removeEventListener('pointerdown', handleOutsidePointerDown, true);
      document.removeEventListener('click', handleDismissedClick, true);
    };
  }, [openWeekPopoverKey]);

  React.useEffect(() => {
    const query = window.matchMedia('(max-width: 768px)');
    setIsMobile(query.matches);
    const handleMediaChange = (event: MediaQueryListEvent) => {
      setIsMobile(event.matches);
    };
    query.addEventListener('change', handleMediaChange);

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const motionChange = () => setPrefersReducedMotion(motionQuery.matches);
    motionChange();
    motionQuery.addEventListener('change', motionChange);

    return () => {
      query.removeEventListener('change', handleMediaChange);
      motionQuery.removeEventListener('change', motionChange);
    };
  }, []);

  React.useEffect(() => {
    if (!isMobile) {
      setQuickTaskEditEnabled(false);
    }
  }, [isMobile]);

  React.useEffect(() => {
    if (!gymRestRunning) {
      setGymRestRemaining(settingsState.gymRestDurationSeconds ?? 60);
    }
  }, [settingsState.gymRestDurationSeconds, gymRestRunning]);

  type PomodoroMode = 'work' | 'short' | 'long';
  const POMODORO_DURATIONS: Record<PomodoroMode, number> = {
    work: 25 * 60,
    short: 5 * 60,
    long: 15 * 60,
  };
  const [isPomodoroOpen, setIsPomodoroOpen] = React.useState(false);
  const [activeTimerTab, setActiveTimerTab] = React.useState('pomodoro');
  const [pomodoroMode, setPomodoroMode] = React.useState<PomodoroMode>('work');
  const [pomodoroSecondsLeft, setPomodoroSecondsLeft] = React.useState(POMODORO_DURATIONS.work);
  const [pomodoroRunning, setPomodoroRunning] = React.useState(false);
  const [pomodoroHasStarted, setPomodoroHasStarted] = React.useState(false);
  const [pomodoroSoundEnabled, setPomodoroSoundEnabled] = React.useState(true);
  const [pomodoroDeadline, setPomodoroDeadline] = React.useState<number | null>(null);
  const [pomodoroSessions, setPomodoroSessions] = React.useState(0);
  const [activeAlarm, setActiveAlarm] = React.useState<Alarm | null>(null);
  const activeAlarmRef = React.useRef<Alarm | null>(null);
  const firedAlarmKeysRef = React.useRef<Set<string>>(new Set());
  const alarmAudioContextRef = React.useRef<AudioContext | null>(null);
  const alarmSnoozeTimeoutRef = React.useRef<number | null>(null);
  const [showCelebration, setShowCelebration] = React.useState(0);
  const [streakSplash, setStreakSplash] = React.useState(false);
  const [catMoodOverride, setCatMoodOverride] = React.useState<CatMood | null>(null);
  const [speechBubble, setSpeechBubble] = React.useState<{
    id: string;
    text: string;
    status: SchedulyStatus;
    resumeNews: boolean;
    action?: { label: string; onClick: () => void };
  } | null>(null);
  const speechBubbleRef = React.useRef(speechBubble);
  const lastObservedCatLevelRef = React.useRef<number | null>(null);
  const lastObservedCatLevelUidRef = React.useRef<string | null>(null);
  const catClickTimeoutRef = React.useRef<number | null>(null);
  const lastPomodoroMusicTrackRef = React.useRef<string | null>(null);
  const lastCatQuoteIdRef = React.useRef<number | undefined>(undefined);
  const lastCatGreetingIdRef = React.useRef<number | undefined>(undefined);
  const lastCatGreetingAtRef = React.useRef<number | null>(null);
  const hasLoadedCatGreetingAtRef = React.useRef(false);
  const hasGreetedThisPageRef = React.useRef(false);
  const pendingReturnGreetingRef = React.useRef(false);
  const lastNewsReopenPromptIdRef = React.useRef<number | undefined>(undefined);
  const lastNewsResumptionIdRef = React.useRef<number | undefined>(undefined);
  const lastNewsReminderDialogueIdRef = React.useRef<number | undefined>(undefined);
  const [catPosition, setCatPosition] = React.useState<{ left: number; top: number } | null>(null);
  const [isCatGuideOpen, setIsCatGuideOpen] = React.useState(false);
  const [localAIStatus, setLocalAIStatus] = React.useState<'LOCAL_AI_AVAILABLE' | 'LOCAL_AI_MODEL_NOT_INSTALLED' | 'LOCAL_AI_UNAVAILABLE' | 'CHECKING'>('CHECKING');
  const [onDeviceAIProgress, setOnDeviceAIProgress] = React.useState<{ progress: number; text: string } | null>(null);
  const [onDeviceAIReady, setOnDeviceAIReady] = React.useState(false);
  const [onDeviceAIModelCached, setOnDeviceAIModelCached] = React.useState<boolean | null>(null);
  const [onDeviceAICacheError, setOnDeviceAICacheError] = React.useState('');
  const [onDeviceAIError, setOnDeviceAIError] = React.useState('');

  React.useEffect(() => {
    const nativeBridge = (window as Window & {
      ReactNativeWebView?: { postMessage: (message: string) => void };
    }).ReactNativeWebView;
    if (!nativeBridge) return;

    const postWakeLockState = (active: boolean) => {
      nativeBridge.postMessage(JSON.stringify({
        id: `pomodoro-wake-lock-${active ? 'active' : 'inactive'}`,
        action: 'pomodoro-wake-lock',
        payload: { active },
      }));
    };

    postWakeLockState(pomodoroRunning);
    return () => postWakeLockState(false);
  }, [pomodoroRunning]);

  React.useEffect(() => {
    if (!pomodoroRunning || typeof navigator === 'undefined') return;

    type ScreenWakeLockSentinel = { release: () => Promise<void> };
    type ScreenWakeLockApi = { request: (type: 'screen') => Promise<ScreenWakeLockSentinel> };
    const wakeLockApi = (navigator as Navigator & { wakeLock?: ScreenWakeLockApi }).wakeLock;
    if (!wakeLockApi) return;

    let wakeLock: ScreenWakeLockSentinel | null = null;
    let requestPending = false;
    let disposed = false;

    const requestWakeLock = async () => {
      if (disposed || requestPending || wakeLock || document.visibilityState !== 'visible') return;

      requestPending = true;
      try {
        const requestedLock = await wakeLockApi.request('screen');
        if (disposed) {
          await requestedLock.release();
        } else {
          wakeLock = requestedLock;
        }
      } catch {
        // Screen wake lock is optional and may be unavailable in some browsers.
      } finally {
        requestPending = false;
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void requestWakeLock();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    void requestWakeLock();

    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (wakeLock) void wakeLock.release().catch(() => undefined);
    };
  }, [pomodoroRunning]);

  React.useEffect(() => {
    if (!pomodoroRunning || pomodoroDeadline === null) return;

    const tick = () => {
      const remaining = calculatePomodoroRemainingSeconds(pomodoroDeadline, Date.now());

      if (remaining <= 0) {
        playNotificationSound(settingsState.notificationSound);
        if (settingsRef.current.catEnabled === false) {
          toast.success(t(pomodoroMode === 'work' ? 'workCompleted' : 'breakOver'));
        }

        if (pomodoroMode === 'work') {
          setCatMoodOverride('celebrating');
          if (settingsRef.current.catEnabled !== false) {
            setSpeechBubble({
              id: `pomodoro-encouragement-${Date.now()}`,
              text: getRandomPomodoroEncouragementMessage(settingsRef.current.displayName),
              status: 'complete',
              resumeNews: settingsRef.current.catNewsEnabled !== false,
            });
          }
          window.setTimeout(() => setCatMoodOverride(null), 2500);
        }

        if (pomodoroMode === 'work') {
          const completedSessions = pomodoroSessions + 1;
          const nextMode: PomodoroMode = completedSessions % 4 === 0 ? 'long' : 'short';
          setPomodoroSessions(completedSessions);
          setPomodoroMode(nextMode);
          setPomodoroSecondsLeft(POMODORO_DURATIONS[nextMode]);
          setPomodoroDeadline(Date.now() + POMODORO_DURATIONS[nextMode] * 1000);
        } else {
          setPomodoroMode('work');
          setPomodoroSecondsLeft(POMODORO_DURATIONS.work);
          setPomodoroDeadline(Date.now() + POMODORO_DURATIONS.work * 1000);
        }
        setPomodoroRunning(true);
      }
    };

    tick();
    const interval = window.setInterval(tick, 1000);
    return () => window.clearInterval(interval);
  }, [pomodoroRunning, pomodoroDeadline, pomodoroMode, pomodoroSessions, settingsState.notificationSound]);

  const prepareAlarmAudio = React.useCallback(() => {
    if ((!alarmAudioContextRef.current || alarmAudioContextRef.current.state === 'closed')
      && typeof window.AudioContext === 'function') {
      alarmAudioContextRef.current = new window.AudioContext();
    }
    const context = alarmAudioContextRef.current;
    if (context?.state === 'suspended') {
      void context.resume().catch((error) => console.warn('Could not enable alarm audio:', error));
    }
  }, []);

  const requestAlarmNotification = React.useCallback(() => {
    prepareAlarmAudio();
    void requestUniversalNotificationPermission()
      .then((permission) => {
        if (permission !== 'granted') {
          toast.info(settingsState.language === 'vi'
            ? 'Bật quyền thông báo của trình duyệt để nhận báo thức khi chuyển tab.'
            : 'Allow browser notifications to see alarms when you switch tabs.');
        }
      })
      .catch((error) => {
        console.error('Could not request alarm notification permission:', error);
        toast.error(settingsState.language === 'vi'
          ? 'Không thể yêu cầu quyền thông báo.'
          : 'Could not request notification permission.');
      });
  }, [prepareAlarmAudio, settingsState.language]);

  React.useEffect(() => {
    const storageKey = `task2goal_fired_alarms_${activeUid ?? 'guest'}`;
    try {
      const savedKeys: unknown = JSON.parse(window.localStorage.getItem(storageKey) ?? '[]');
      firedAlarmKeysRef.current = new Set(
        Array.isArray(savedKeys) ? savedKeys.filter((key): key is string => typeof key === 'string') : []
      );
    } catch (error) {
      console.error('Could not load fired alarm records:', error);
      firedAlarmKeysRef.current = new Set();
    }
  }, [activeUid]);

  React.useEffect(() => {
    if (!activeAlarm) return;
    const context = alarmAudioContextRef.current;
    if (!context) return;
    const playPattern = () => {
      if (context.state === 'suspended') {
        void context.resume().catch((error) => console.warn('Could not resume alarm audio:', error));
      }
      const startAt = context.currentTime;
      [0, 0.38, 0.76].forEach((offset, index) => {
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        const at = startAt + offset;
        oscillator.type = 'sine';
        oscillator.frequency.setValueAtTime(index === 1 ? 660 : 880, at);
        gain.gain.setValueAtTime(0.0001, at);
        gain.gain.exponentialRampToValueAtTime(0.22, at + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.3);
        oscillator.connect(gain);
        gain.connect(context.destination);
        oscillator.start(at);
        oscillator.stop(at + 0.32);
      });
    };
    playPattern();
    const intervalId = window.setInterval(playPattern, 1800);
    return () => window.clearInterval(intervalId);
  }, [activeAlarm]);

  React.useEffect(() => () => {
    if (alarmSnoozeTimeoutRef.current !== null) {
      window.clearTimeout(alarmSnoozeTimeoutRef.current);
    }
    const context = alarmAudioContextRef.current;
    if (context && context.state !== 'closed') {
      void context.close()
        .then(() => {
          if (alarmAudioContextRef.current === context) alarmAudioContextRef.current = null;
        })
        .catch((error) => console.warn('Could not close alarm audio:', error));
    }
  }, []);

  const stopAlarm = () => {
    if (activeAlarmRef.current) {
      void cancelScheduledNotificationById(`task2goal-alarm-${activeAlarmRef.current.id}`)
        .catch((error) => console.error('Could not dismiss alarm notification:', error));
    }
    activeAlarmRef.current = null;
    setActiveAlarm(null);
  };

  const snoozeAlarm = () => {
    if (!activeAlarm) return;
    const snoozedAlarm = activeAlarm;
    void cancelScheduledNotificationById(`task2goal-alarm-${snoozedAlarm.id}`)
      .catch((error) => console.error('Could not dismiss snoozed alarm notification:', error));
    activeAlarmRef.current = null;
    setActiveAlarm(null);
    if (alarmSnoozeTimeoutRef.current !== null) {
      window.clearTimeout(alarmSnoozeTimeoutRef.current);
    }
    const ringSnoozedAlarm = () => {
      if (activeAlarmRef.current) {
        alarmSnoozeTimeoutRef.current = window.setTimeout(ringSnoozedAlarm, 1000);
        return;
      }
      activeAlarmRef.current = snoozedAlarm;
      setActiveAlarm(snoozedAlarm);
      alarmSnoozeTimeoutRef.current = null;
      void showNowNotification(
        settingsState.language === 'vi' ? 'Báo lại sau 5 phút' : 'Snoozed alarm',
        snoozedAlarm.label,
        `task2goal-alarm-snooze-${snoozedAlarm.id}`
      ).catch((error) => console.error('Could not show snoozed alarm notification:', error));
    };
    alarmSnoozeTimeoutRef.current = window.setTimeout(ringSnoozedAlarm, 5 * 60 * 1000);
  };

  const togglePomodoro = () => {
    if (pomodoroRunning) {
      if (pomodoroDeadline !== null) {
        setPomodoroSecondsLeft(calculatePomodoroRemainingSeconds(pomodoroDeadline, Date.now()));
      }
      setPomodoroRunning(false);
      setPomodoroDeadline(null);
      lastPomodoroMusicTrackRef.current = null;
      audioRef.current?.pause();
      youtubePlayerRef.current?.pauseVideo?.();
      setIsMusicPlaying(false);
      persistMusicState(selectedMusicId, musicPlaybackMode, false);
      return;
    }

    const remainingSeconds = Math.max(1, pomodoroSecondsLeft || POMODORO_DURATIONS[pomodoroMode]);
    setPomodoroSecondsLeft(remainingSeconds);
    setPomodoroDeadline(Date.now() + remainingSeconds * 1000);
    setPomodoroRunning(true);
    setPomodoroHasStarted(true);
    if (pomodoroSoundEnabled) {
      const trackId = selectedMusicId ?? playlistTracks[0]?.id;
      if (trackId) {
        if (!settingsState.musicEnabled) {
          handleUpdateSettings({ musicEnabled: true });
        }
        lastPomodoroMusicTrackRef.current = trackId;
        if (!isMusicPlaying) {
          toggleMusic();
        }
      }
    }
  };

  const resetPomodoro = () => {
    setPomodoroRunning(false);
    setPomodoroDeadline(null);
    setPomodoroSecondsLeft(POMODORO_DURATIONS[pomodoroMode]);
    setPomodoroHasStarted(false);
    lastPomodoroMusicTrackRef.current = null;
    audioRef.current?.pause();
    youtubePlayerRef.current?.pauseVideo?.();
    setIsMusicPlaying(false);
    persistMusicState(selectedMusicId, musicPlaybackMode, false);
  };

  const toggleCosmicPomodoro = () => {
    if (pomodoroRunning) {
      if (pomodoroDeadline !== null) {
        setPomodoroSecondsLeft(calculatePomodoroRemainingSeconds(pomodoroDeadline, Date.now()));
      }
      setPomodoroRunning(false);
      setPomodoroDeadline(null);
      return;
    }
    const remainingSeconds = Math.max(1, pomodoroSecondsLeft || POMODORO_DURATIONS[pomodoroMode]);
    setPomodoroSecondsLeft(remainingSeconds);
    setPomodoroDeadline(Date.now() + remainingSeconds * 1000);
    setPomodoroRunning(true);
    setPomodoroHasStarted(true);
  };

  const resetCosmicPomodoro = () => {
    setPomodoroRunning(false);
    setPomodoroDeadline(null);
    setPomodoroSecondsLeft(POMODORO_DURATIONS[pomodoroMode]);
    setPomodoroHasStarted(false);
  };

  const switchCosmicPomodoroMode = (mode: PomodoroMode) => {
    setPomodoroMode(mode);
    setPomodoroSecondsLeft(POMODORO_DURATIONS[mode]);
    setPomodoroDeadline(null);
    setPomodoroRunning(false);
    setPomodoroHasStarted(false);
  };
  const switchPomodoroMode = (mode: PomodoroMode) => {
    setPomodoroMode(mode);
    setPomodoroSecondsLeft(POMODORO_DURATIONS[mode]);
    setPomodoroDeadline(null);
    setPomodoroRunning(false);
    setPomodoroHasStarted(false);
    lastPomodoroMusicTrackRef.current = null;
    audioRef.current?.pause();
    youtubePlayerRef.current?.pauseVideo?.();
    setIsMusicPlaying(false);
    persistMusicState(selectedMusicId, musicPlaybackMode, false);
  };

  const firedNotificationIdsRef = React.useRef<Set<string>>(new Set());
  const notificationScannerRef = React.useRef<number | null>(null);

  const clearAllScheduledNotifications = React.useCallback(async () => {
    if (notificationScannerRef.current !== null) {
      window.clearInterval(notificationScannerRef.current);
      notificationScannerRef.current = null;
    }
    await clearAllWorkerNotifications();
  }, []);

  const queueWeekMetaCloudSave = React.useCallback((key: string, meta: Record<string, any>, immediate = false) => {
    if (!activeUid) return;

    const save = () => {
      delete weekMetaSaveTimersRef.current[key];
      void cloudStorage.saveWeekMeta(activeUid, key, meta)
        .then(() => storage.setPendingSync(activeUid, 'week_meta', false))
        .catch(() => storage.setPendingSync(activeUid, 'week_meta', true));
    };

    const pendingTimer = weekMetaSaveTimersRef.current[key];
    if (pendingTimer !== undefined) window.clearTimeout(pendingTimer);

    if (immediate) {
      save();
      return;
    }

    weekMetaSaveTimersRef.current[key] = window.setTimeout(save, 700);
  }, [activeUid]);

  const queueSettingsCloudSave = React.useCallback((
    uid: string,
    settings: AppSettings,
    baseSettings: AppSettings,
    revision: number,
  ) => {
    if (settingsSaveTimerRef.current !== null) window.clearTimeout(settingsSaveTimerRef.current);
    settingsSaveTimerRef.current = window.setTimeout(() => {
      settingsSaveTimerRef.current = null;
      void cloudStorage.saveSettings(uid, settings, baseSettings)
        .then((savedSettings) => {
          if (settingsEditRevisionRef.current !== revision) {
            storage.setPendingSync(uid, 'settings', true);
            return;
          }
          const persistedSettings = normalizeSettings(savedSettings);
          settingsRef.current = persistedSettings;
          setSettings(persistedSettings);
          storage.saveSettings(persistedSettings, uid, false);
          storage.setPendingSync(uid, 'settings', false);
          recordSyncSuccess();
        })
        .catch((error) => {
          storage.setPendingSync(uid, 'settings', true);
          recordSyncError(error);
          console.warn('Cloud settings save failed:', error);
        });
    }, 700);
  }, [recordSyncError, recordSyncSuccess]);

  const handleUpdateSettings = React.useCallback((newSettings: Partial<AppSettings>) => {
    const currentSettings = settingsRef.current;
    const updated = normalizeSettings({
      ...currentSettings,
      ...newSettings,
      updatedAt: new Date().toISOString(),
    });
    settingsRef.current = updated;
    setSettings(updated);

    storage.saveSettings(updated, activeUid, true);

    if (currentSettings.notificationsEnabled && !updated.notificationsEnabled) {
      void clearAllScheduledNotifications();
    }

    if (activeUid) {
      settingsEditRevisionRef.current += 1;
      queueSettingsCloudSave(activeUid, updated, currentSettings, settingsEditRevisionRef.current);
    }
  }, [activeUid, clearAllScheduledNotifications, queueSettingsCloudSave]);

  React.useEffect(() => {
    const alarms = (settingsState.alarms ?? []).filter((alarm) => alarm.id === CLOCK_TIMER_ID);
    const storageKey = `task2goal_fired_alarms_${activeUid ?? 'guest'}`;
    const checkAlarms = () => {
      if (activeAlarmRef.current) return;
      const now = new Date();
      const dueAlarm = alarms.find((alarm) => {
        if (!isAlarmDueAt(alarm, now)) return false;
        return !firedAlarmKeysRef.current.has(getAlarmOccurrenceKey(alarm, now));
      });
      if (!dueAlarm) return;

      const occurrenceKey = getAlarmOccurrenceKey(dueAlarm, now);
      firedAlarmKeysRef.current.add(occurrenceKey);
      try {
        window.localStorage.setItem(storageKey, JSON.stringify([...firedAlarmKeysRef.current]));
      } catch (error) {
        console.error('Could not save fired alarm record:', error);
      }

      activeAlarmRef.current = dueAlarm;
      setActiveAlarm(dueAlarm);
      if (dueAlarm.oneTimeAt) {
        handleUpdateSettings({
          alarms: alarms.map((alarm) => alarm.id === dueAlarm.id ? { ...alarm, enabled: false } : alarm),
        });
      }
      const title = settingsState.language === 'vi' ? 'Đến giờ báo thức!' : 'Alarm time!';
      void showNowNotification(title, dueAlarm.label, `task2goal-alarm-${dueAlarm.id}`)
        .catch((error) => console.error('Could not show alarm notification:', error));
    };

    checkAlarms();
    const intervalId = window.setInterval(checkAlarms, 1000);
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') checkAlarms();
    };
    window.addEventListener('focus', checkAlarms);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', checkAlarms);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [activeUid, handleUpdateSettings, settingsState.alarms, settingsState.language]);

  const hasUnsavedBackgroundChanges = React.useCallback(() => {
    const baseline = scheduleDraftBackgroundBaselineRef.current;
    const currentBackground = scheduleDraft.backgroundConfig;
    const originalBackground = baseline.backgroundConfig;
    return currentBackground?.type !== originalBackground?.type
      || currentBackground?.value !== originalBackground?.value
      || (currentBackground?.opacity ?? 1) !== (originalBackground?.opacity ?? 1)
      || (scheduleDraft.boardOpacity ?? 1) !== (baseline.boardOpacity ?? 1);
  }, [scheduleDraft.backgroundConfig, scheduleDraft.boardOpacity]);

  const saveScheduleDraft = React.useCallback(() => {
    scheduleDraftBackgroundBaselineRef.current = {
      backgroundConfig: scheduleDraft.backgroundConfig,
      boardOpacity: scheduleDraft.boardOpacity,
    };
    handleUpdateSettings(scheduleDraft);
    toast.success(translations[settingsRef.current.language].settingsSaved);
  }, [handleUpdateSettings, scheduleDraft]);

  const handleSettingsOpenChange = React.useCallback((open: boolean) => {
    if (open) {
      const current = settingsRef.current;
      const nextDraft = {
        startHour: current.startHour,
        endHour: current.endHour,
        showLunarCalendar: current.showLunarCalendar,
        weekTransitionEffect: current.weekTransitionEffect,
        backgroundConfig: current.backgroundConfig,
        boardOpacity: current.boardOpacity,
      };
      scheduleDraftBackgroundBaselineRef.current = {
        backgroundConfig: nextDraft.backgroundConfig,
        boardOpacity: nextDraft.boardOpacity,
      };
      setScheduleDraft(nextDraft);
    } else if (hasUnsavedBackgroundChanges()) {
      setIsSettingsCloseConfirmOpen(true);
      return;
    }
    setIsSettingsOpen(open);
  }, [hasUnsavedBackgroundChanges]);

  const [playlistTracks, setPlaylistTracks] = React.useState<MusicTrack[]>(PRESET_TRACKS);
  const [selectedMusicId, setSelectedMusicId] = React.useState<string | null>(null);
  const [isMusicPlaying, setIsMusicPlaying] = React.useState(false);
  const [isMusicPopoverOpen, setIsMusicPopoverOpen] = React.useState(false);
  const [musicPlaybackMode, setMusicPlaybackMode] = React.useState<MusicPlaybackMode>('loop_all');
  const [musicInputUrl, setMusicInputUrl] = React.useState('');
  const [musicError, setMusicError] = React.useState<string | null>(null);
  const [isMusicLoading, setIsMusicLoading] = React.useState(false);
  const audioRef = React.useRef<HTMLAudioElement | null>(null);
  const selectedTrackRef = React.useRef<MusicTrack | null>(null);
  const youtubePlayerRef = React.useRef<any>(null);
  const youtubeContainerRef = React.useRef<HTMLDivElement | null>(null);
  const youtubeApiPromiseRef = React.useRef<Promise<void> | null>(null);

  const stopYoutubePlayer = React.useCallback(() => {
    if (!youtubePlayerRef.current) return;
    try {
      youtubePlayerRef.current.stopVideo?.();
      youtubePlayerRef.current.destroy?.();
    } catch (error) {
      console.warn('Failed to destroy YouTube player', error);
    } finally {
      youtubePlayerRef.current = null;
    }
  }, []);

  const stopAudioPlayback = React.useCallback(() => {
    if (!audioRef.current) return;
    audioRef.current.pause();
    audioRef.current.currentTime = 0;
    audioRef.current.src = '';
    audioRef.current.load();
  }, []);

  const ensureYouTubeApi = React.useCallback(() => {
    if (typeof window === 'undefined') return Promise.resolve();
    if ((window as any).YT?.Player) return Promise.resolve();
    if (youtubeApiPromiseRef.current) return youtubeApiPromiseRef.current;

    youtubeApiPromiseRef.current = new Promise<void>((resolve) => {
      const existingScript = document.querySelector('script[src="https://www.youtube.com/iframe_api"]');
      if (existingScript) {
        const poll = () => {
          if ((window as any).YT?.Player) {
            resolve();
            return;
          }
          window.setTimeout(poll, 100);
        };
        poll();
        return;
      }

      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      (window as any).onYouTubeIframeAPIReady = () => resolve();
      document.body.appendChild(script);
    });

    return youtubeApiPromiseRef.current;
  }, []);

  const getYouTubeConfig = React.useCallback((url: string) => {
    try {
      const parsed = new URL(url);
      const videoId = parsed.searchParams.get('v') || parsed.pathname.split('/').filter(Boolean).pop() || null;
      const playlistId = parsed.searchParams.get('list') || null;
      return { videoId, playlistId };
    } catch {
      return { videoId: null, playlistId: null };
    }
  }, []);

  React.useEffect(() => {
    const persisted = loadMusicPlayerState();
    setSelectedMusicId(persisted.currentTrackId ?? settingsState.musicTrackId ?? null);
    setMusicPlaybackMode(persisted.playbackMode ?? settingsState.musicPlaybackMode ?? 'loop_all');
    setIsMusicPlaying(false);
  }, []);

  React.useEffect(() => {
    let active = true;
    void listCustomTracks().then((tracks) => {
      if (!active) return;
      setPlaylistTracks([...PRESET_TRACKS, ...tracks]);
      if (!selectedMusicId) {
        const persisted = loadMusicPlayerState();
        if (persisted.currentTrackId) {
          const exists = tracks.some((track) => track.id === persisted.currentTrackId);
          if (exists) {
            setSelectedMusicId(persisted.currentTrackId);
          }
        }
      }
    }).catch(() => {
      setPlaylistTracks(PRESET_TRACKS);
    });
    return () => { active = false; };
  }, []);

  React.useEffect(() => {
    if (!selectedMusicId) {
      return;
    }
    const track = playlistTracks.find((item) => item.id === selectedMusicId);
    if (!track) {
      setSelectedMusicId(null);
      setIsMusicPlaying(false);
      return;
    }
    selectedTrackRef.current = track;
  }, [playlistTracks, selectedMusicId]);

  const persistMusicState = React.useCallback((nextTrackId: string | null, nextPlaybackMode: MusicPlaybackMode, nextIsPlaying: boolean) => {
    saveMusicPlayerState({
      currentTrackId: nextTrackId,
      playbackMode: nextPlaybackMode,
      volume: settingsState.musicVolume ?? 0.3,
      isPlaying: nextIsPlaying,
    });
  }, [settingsState.musicVolume]);

  const handleYouTubeEnded = React.useCallback(() => {
    if (musicPlaybackMode === 'play_once') {
      setIsMusicPlaying(false);
      persistMusicState(selectedMusicId, musicPlaybackMode, false);
      return;
    }
    if (!selectedMusicId) {
      return;
    }
    const currentIndex = playlistTracks.findIndex((track) => track.id === selectedMusicId);
    const nextId = getNextTrackId({ tracks: playlistTracks, currentTrackId: selectedMusicId, playbackMode: musicPlaybackMode, currentIndex });
    if (nextId) {
      void playTrack(nextId, true, true);
    }
  }, [musicPlaybackMode, persistMusicState, playlistTracks, selectedMusicId]);

  const playTrack = React.useCallback(async (trackId: string | null, shouldPlay = true, forcePlay = false) => {
    if (!trackId) {
      stopAudioPlayback();
      stopYoutubePlayer();
      setIsMusicPlaying(false);
      setSelectedMusicId(null);
      persistMusicState(null, musicPlaybackMode, false);
      return;
    }

    const track = playlistTracks.find((item) => item.id === trackId);
    if (!track) {
      return;
    }

    setSelectedMusicId(track.id);
    const shouldActuallyPlay = shouldPlay && (forcePlay || settingsState.musicEnabled);

    if (track.provider === 'youtube') {
      stopAudioPlayback();
      await ensureYouTubeApi();
      const { videoId, playlistId } = getYouTubeConfig(track.url);
      if (!youtubeContainerRef.current) {
        setIsMusicPlaying(false);
        return;
      }

      if (!youtubePlayerRef.current) {
        const player = new (window as any).YT.Player(youtubeContainerRef.current, {
          height: '0',
          width: '0',
          videoId: videoId ?? undefined,
          playerVars: {
            autoplay: shouldActuallyPlay ? 1 : 0,
            controls: 0,
            rel: 0,
            modestbranding: 1,
            playsinline: 1,
            ...(playlistId ? { listType: 'playlist', list: playlistId } : {}),
          },
          events: {
            onReady: () => {
              if (shouldActuallyPlay) {
                youtubePlayerRef.current?.playVideo?.();
              } else {
                youtubePlayerRef.current?.pauseVideo?.();
              }
            },
            onStateChange: (event: any) => {
              if (event.data === (window as any).YT.PlayerState.PLAYING) {
                setIsMusicPlaying(true);
                persistMusicState(track.id, musicPlaybackMode, true);
              } else if (event.data === (window as any).YT.PlayerState.PAUSED) {
                setIsMusicPlaying(false);
                persistMusicState(track.id, musicPlaybackMode, false);
              } else if (event.data === (window as any).YT.PlayerState.ENDED) {
                handleYouTubeEnded();
              }
            },
          },
        });
        youtubePlayerRef.current = player;
      } else {
        if (videoId) {
          youtubePlayerRef.current.loadVideoById(videoId);
        } else if (playlistId) {
          youtubePlayerRef.current.loadPlaylist({ listType: 'playlist', list: playlistId });
        }
      }

      if (youtubePlayerRef.current) {
        youtubePlayerRef.current.setVolume?.(Math.round((settingsState.musicVolume ?? 0.3) * 100));
        if (shouldActuallyPlay) {
          youtubePlayerRef.current.playVideo?.();
        } else {
          youtubePlayerRef.current.pauseVideo?.();
        }
      }
      setIsMusicPlaying(shouldActuallyPlay);
      handleUpdateSettings({ musicTrackId: track.id, musicPlaybackMode, musicVolume: settingsState.musicVolume ?? 0.3 });
      persistMusicState(track.id, musicPlaybackMode, shouldActuallyPlay);
      return;
    }

    stopYoutubePlayer();
    if (!audioRef.current) {
      audioRef.current = new Audio(track.url);
      audioRef.current.preload = 'auto';
    } else {
      audioRef.current.src = track.url;
    }
    audioRef.current.volume = settingsState.musicVolume ?? 0.3;
    audioRef.current.onerror = () => {
      setIsMusicPlaying(false);
      setMusicError(`Không thể tải bài nhạc: ${track.name}`);
    };
    audioRef.current.load();

    if (shouldActuallyPlay) {
      void audioRef.current.play().then(() => {
        setIsMusicPlaying(true);
      }).catch(() => {
        setIsMusicPlaying(false);
      });
    } else {
      audioRef.current.pause();
      setIsMusicPlaying(false);
    }

    handleUpdateSettings({ musicTrackId: track.id, musicPlaybackMode, musicVolume: settingsState.musicVolume ?? 0.3 });
    persistMusicState(track.id, musicPlaybackMode, shouldActuallyPlay);
  }, [ensureYouTubeApi, getYouTubeConfig, handleYouTubeEnded, handleUpdateSettings, musicPlaybackMode, persistMusicState, playlistTracks, settingsState.musicEnabled, settingsState.musicVolume, stopAudioPlayback, stopYoutubePlayer]);

  React.useEffect(() => {
    if (isCosmicOpen) return;
    const trackId = selectedMusicId ?? playlistTracks[0]?.id;
    if (!shouldStartPomodoroMusic({
      pomodoroRunning,
      pomodoroSoundEnabled,
      isMusicPlaying,
      targetTrackId: trackId,
      lastStartedTrackId: lastPomodoroMusicTrackRef.current,
    })) {
      return;
    }

    if (!settingsState.musicEnabled) {
      handleUpdateSettings({ musicEnabled: true });
    }
    lastPomodoroMusicTrackRef.current = trackId;
    void playTrack(trackId, true, true);
  }, [handleUpdateSettings, isCosmicOpen, isMusicPlaying, playlistTracks, playTrack, pomodoroRunning, pomodoroSoundEnabled, selectedMusicId, settingsState.musicEnabled]);

  React.useEffect(() => {
    if (!audioRef.current) return;
    audioRef.current.volume = settingsState.musicVolume ?? 0.3;
    if (selectedMusicId && settingsState.musicEnabled && isMusicPlaying) {
      void audioRef.current.play().catch(() => {
        setIsMusicPlaying(false);
      });
    }
  }, [settingsState.musicVolume, selectedMusicId, settingsState.musicEnabled, isMusicPlaying]);

  React.useEffect(() => {
    if (isCosmicOpen) {
      stopAudioPlayback();
      stopYoutubePlayer();
      setIsMusicPlaying(false);
      persistMusicState(selectedMusicId, musicPlaybackMode, false);
    }
  }, [isCosmicOpen, musicPlaybackMode, persistMusicState, selectedMusicId, stopAudioPlayback, stopYoutubePlayer]);

  React.useEffect(() => {
    if (!settingsState.musicEnabled) {
      stopAudioPlayback();
      if (youtubePlayerRef.current) {
        youtubePlayerRef.current.pauseVideo?.();
      }
      setIsMusicPlaying(false);
      persistMusicState(selectedMusicId, musicPlaybackMode, false);
    }
  }, [musicPlaybackMode, persistMusicState, selectedMusicId, settingsState.musicEnabled, stopAudioPlayback]);

  React.useEffect(() => {
    if (!youtubePlayerRef.current) return;
    youtubePlayerRef.current.setVolume?.(Math.round((settingsState.musicVolume ?? 0.3) * 100));
  }, [settingsState.musicVolume]);

  React.useEffect(() => {
    return () => {
      stopAudioPlayback();
      stopYoutubePlayer();
    };
  }, [stopAudioPlayback, stopYoutubePlayer]);

  const toggleMusic = () => {
    if (!selectedMusicId) {
      const firstTrack = playlistTracks[0];
      if (firstTrack) {
        handleUpdateSettings({ musicEnabled: true });
        void playTrack(firstTrack.id, true, true);
      }
      return;
    }

    if (isMusicPlaying) {
      if (selectedTrackRef.current?.provider === 'youtube') {
        youtubePlayerRef.current?.pauseVideo?.();
      } else {
        audioRef.current?.pause();
      }
      setIsMusicPlaying(false);
      persistMusicState(selectedMusicId, musicPlaybackMode, false);
    } else {
      handleUpdateSettings({ musicEnabled: true });
      if (selectedTrackRef.current?.provider === 'youtube') {
        if (youtubePlayerRef.current) {
          youtubePlayerRef.current.playVideo?.();
        } else {
          void playTrack(selectedMusicId, true, true);
        }
      } else if (audioRef.current) {
        void audioRef.current.play().then(() => setIsMusicPlaying(true)).catch(() => setIsMusicPlaying(false));
      } else {
        void playTrack(selectedMusicId, true, true);
      }
      persistMusicState(selectedMusicId, musicPlaybackMode, true);
    }
  };

  const handleMusicVolumeChange = React.useCallback((value: number | number[]) => {
    const nextVolume = Array.isArray(value) ? value[0] : value;
    if (typeof nextVolume !== 'number' || !Number.isFinite(nextVolume)) return;
    const clampedVolume = Math.min(1, Math.max(0, nextVolume));
    handleUpdateSettings({ musicVolume: clampedVolume });
    if (audioRef.current) {
      audioRef.current.volume = clampedVolume;
    }
    youtubePlayerRef.current?.setVolume?.(Math.round(clampedVolume * 100));
    persistMusicState(selectedMusicId, musicPlaybackMode, isMusicPlaying);
  }, [handleUpdateSettings, isMusicPlaying, musicPlaybackMode, persistMusicState, selectedMusicId]);

  const togglePomodoroSound = () => {
    const nextEnabled = !pomodoroSoundEnabled;
    setPomodoroSoundEnabled(nextEnabled);
    handleUpdateSettings({ musicEnabled: nextEnabled });

    if (nextEnabled) {
      const trackId = selectedMusicId ?? playlistTracks[0]?.id;
      if (trackId) {
        void playTrack(trackId, true, true);
      }
      return;
    }

    if (isMusicPlaying) {
      toggleMusic();
    }
  };

  const playNextTrack = () => {
    if (!playlistTracks.length) return;
    if (!selectedMusicId) {
      void playTrack(playlistTracks[0].id, true, true);
      return;
    }
    const currentIndex = playlistTracks.findIndex((track) => track.id === selectedMusicId);
    const nextId = getNextTrackId({ tracks: playlistTracks, currentTrackId: selectedMusicId, playbackMode: musicPlaybackMode, currentIndex });
    if (nextId) {
      void playTrack(nextId, true, true);
    }
  };

  const playPreviousTrack = () => {
    if (!playlistTracks.length) return;
    if (!selectedMusicId) {
      void playTrack(playlistTracks[playlistTracks.length - 1].id, true, true);
      return;
    }
    const currentIndex = playlistTracks.findIndex((track) => track.id === selectedMusicId);
    const previousIndex = currentIndex <= 0 ? playlistTracks.length - 1 : currentIndex - 1;
    void playTrack(playlistTracks[previousIndex].id, true, true);
  };

  React.useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const handleEnded = () => {
      if (musicPlaybackMode === 'play_once') {
        setIsMusicPlaying(false);
        persistMusicState(selectedMusicId, musicPlaybackMode, false);
        return;
      }
      if (!selectedMusicId) {
        return;
      }
      const currentIndex = playlistTracks.findIndex((track) => track.id === selectedMusicId);
      const nextId = getNextTrackId({ tracks: playlistTracks, currentTrackId: selectedMusicId, playbackMode: musicPlaybackMode, currentIndex });
      if (nextId) {
        void playTrack(nextId, true, true);
      }
    };

    audio.addEventListener('ended', handleEnded);
    return () => audio.removeEventListener('ended', handleEnded);
  }, [musicPlaybackMode, playTrack, persistMusicState, playlistTracks, selectedMusicId]);

  const t = React.useCallback((key: keyof typeof translations.en, params: Record<string, string> = {}) => {
    const locale = translations[settingsState.language] ?? translations.en;
    let text = locale[key] ?? translations.en[key] ?? key;
    Object.entries(params).forEach(([k, v]) => {
      text = text.replace(`{${k}}`, v);
    });
    return text;
  }, [settingsState.language]);

  const handleAddMusicUrl = React.useCallback(async () => {
    const trimmed = musicInputUrl.trim();
    if (!trimmed) {
      setMusicError(t('enterMusicUrl'));
      return;
    }
    try {
      new URL(trimmed);
    } catch {
      setMusicError(t('enterMusicUrl'));
      return;
    }

    setIsMusicLoading(true);
    setMusicError(null);
    try {
      const customTrack = await saveCustomTrack({
        id: `custom-url-${Date.now()}`,
        name: `Custom ${new Date().toLocaleTimeString()}`,
        url: trimmed,
        isCustom: true,
        source: 'url',
      });
      const nextTracks = [...playlistTracks.filter((track) => track.id !== customTrack.id), customTrack];
      setPlaylistTracks(nextTracks);
      playTrack(customTrack.id, true, true);
    } catch (error) {
      setMusicError(error instanceof Error ? error.message : 'Could not add music URL');
    } finally {
      setIsMusicLoading(false);
      setMusicInputUrl('');
    }
  }, [musicInputUrl, playTrack, playlistTracks, t]);

  const handleRemoveTrack = React.useCallback(async (trackId: string) => {
    const track = playlistTracks.find((item) => item.id === trackId);
    if (!track?.isCustom) return;
    try {
      await removeCustomTrack(trackId);
      const nextTracks = playlistTracks.filter((item) => item.id !== trackId);
      setPlaylistTracks(nextTracks);
      if (selectedMusicId === trackId) {
        const fallbackTrack = nextTracks[0];
        if (fallbackTrack) {
          playTrack(fallbackTrack.id, isMusicPlaying);
        } else {
          playTrack(null, false);
        }
      }
    } catch (error) {
      setMusicError(error instanceof Error ? error.message : 'Could not remove track');
    }
  }, [isMusicPlaying, playTrack, playlistTracks, selectedMusicId]);

  const [selectedWeekStart, setSelectedWeekStart] = React.useState(() => 
    startOfWeek(new Date(), { weekStartsOn: 1 })
  );
  const previousWeekStartRef = React.useRef<Date>(selectedWeekStart);

  const weekTransitionDirection = React.useMemo(() => {
    const previous = previousWeekStartRef.current;
    if (previous.getTime() === selectedWeekStart.getTime()) return 'forward';
    return isAfter(selectedWeekStart, previous) ? 'forward' : 'backward';
  }, [selectedWeekStart]);

  React.useEffect(() => {
    previousWeekStartRef.current = selectedWeekStart;
  }, [selectedWeekStart]);

  const actualWeekTransitionEffect: WeekTransitionEffect = React.useMemo(() => {
    if (prefersReducedMotion && settingsState.weekTransitionEffect === 'slide') {
      return 'fade';
    }
    return settingsState.weekTransitionEffect ?? 'slide';
  }, [prefersReducedMotion, settingsState.weekTransitionEffect]);

  const [loginLoading, setLoginLoading] = React.useState(false);
  const syncInFlightRef = React.useRef(false);
  const startRealtimeSubscriptionsRef = React.useRef<(() => void) | null>(null);

  const syncPendingUserData = React.useCallback(async (uid: string) => {
    if (typeof window === 'undefined' || !('navigator' in window) || !navigator.onLine) {
      return;
    }
    if (syncInFlightRef.current) return;
    syncInFlightRef.current = true;

    const pendingPlans = storage.hasPendingSyncFor(uid, 'plans') || hasQueuedOperations(uid);
    const pendingWeekMeta = storage.hasPendingSyncFor(uid, 'week_meta');
    const pendingSettings = storage.hasPendingSyncFor(uid, 'settings');

    if (!pendingPlans && !pendingWeekMeta && !pendingSettings) {
      try {
        const [cloudPlanSnapshot, cloudMetas, cloudSettings] = await Promise.all([
          cloudStorage.getPlans(uid),
          cloudStorage.getWeekMetas(uid),
          cloudStorage.getSettings(uid),
        ]);
        let localPlans = storage.getPlans(uid);
        let cloudPlans = cloudPlanSnapshot;
        if (shouldMigrateGuestPlansToAccount(localPlans, cloudPlans)) {
          const guestPlans = storage.getPlans();
          if (guestPlans.length > 0) {
            await cloudStorage.savePlans(uid, guestPlans);
            storage.savePlans(guestPlans, uid, false);
            localPlans = guestPlans;
            cloudPlans = guestPlans;
          }
        }
        const cloudPlansWithLocalRecovery = await uploadUnconfirmedLocalPlans(uid, localPlans, cloudPlans);
        const mergedPlans = reconcilePlans(
          localPlans,
          cloudPlansWithLocalRecovery,
          getPendingPlanSyncOperations(uid),
        );
        const mergedMetas = { ...cloudMetas, ...storage.getWeekMetas(uid) };
        const localSettings = storage.getSettings(uid);
        const mergedSettings = mergeSettingsForSync(localSettings, cloudSettings);

        plansRef.current = mergedPlans;
        setPlans(mergedPlans);
        setWeekMetas(mergedMetas);
        setSettings(mergedSettings);
        storage.savePlans(mergedPlans, uid, false);
        storage.saveSettings(mergedSettings, uid, false);
        recordSyncSuccess();
      } catch (error) {
        recordSyncError(error);
        console.warn('Cloud refresh failed; keeping local data:', error);
      } finally {
        syncInFlightRef.current = false;
      }
      return;
    }

    setSyncing(true);
    let syncedAny = false;
    try {
      await flushSyncQueue(
        uid,
        (plan, basePlan) => cloudStorage.savePlan(uid, plan, basePlan),
        (planId) => cloudStorage.deletePlan(uid, planId),
        (error) => recordSyncError(error),
      );

      // Do not merge cloud data while a delete/update is still queued.
      // A failed delete would otherwise be reintroduced from the cloud.
      if (hasQueuedOperations(uid)) {
        setSyncing(false);
        syncInFlightRef.current = false;
        return;
      }

      const [localAccountPlans, localMetas, localSettings, cloudAccountPlans, cloudMetas, cloudSettings] = await Promise.all([
        Promise.resolve(storage.getPlans(uid)),
        Promise.resolve(storage.getWeekMetas(uid)),
        Promise.resolve(storage.getSettings(uid)),
        cloudStorage.getPlans(uid),
        cloudStorage.getWeekMetas(uid),
        cloudStorage.getSettings(uid),
      ]);

      let localPlans = localAccountPlans;
      let cloudPlans = cloudAccountPlans;
      if (shouldMigrateGuestPlansToAccount(
        localPlans,
        cloudPlans,
        storage.hasPendingSyncFor(uid, 'plans') || hasQueuedOperations(uid),
      )) {
        const guestPlans = storage.getPlans();
        if (guestPlans.length > 0) {
          await cloudStorage.savePlans(uid, guestPlans);
          storage.savePlans(guestPlans, uid, false);
          localPlans = guestPlans;
          cloudPlans = guestPlans;
        }
      }

      const cloudPlansWithLocalRecovery = await uploadUnconfirmedLocalPlans(uid, localPlans, cloudPlans);
      const mergedPlans = reconcilePlans(localPlans, cloudPlansWithLocalRecovery, getPendingPlanSyncOperations(uid));
      const mergedMetas = { ...cloudMetas, ...localMetas };
      const mergedSettings = mergeSettingsForSync(localSettings, cloudSettings);

      const cloudPlansById = new Map(cloudPlansWithLocalRecovery.map((plan) => [plan.id, plan]));
      const plansToUpload = mergedPlans.filter((plan) => {
        const cloudPlan = cloudPlansById.get(plan.id);
        if (!cloudPlan) return true;
        const planTimestamp = new Date(plan.updatedAt || plan.createdAt || 0).getTime();
        const cloudTimestamp = new Date(cloudPlan.updatedAt || cloudPlan.createdAt || 0).getTime();
        return planTimestamp > cloudTimestamp
          || (planTimestamp === cloudTimestamp && (plan.version ?? 0) > (cloudPlan.version ?? 0));
      });
      const savedPlans = await Promise.all(
        plansToUpload.map((plan) => cloudStorage.savePlan(uid, plan, cloudPlansById.get(plan.id)))
      );
      const syncedPlans = mergePlans(mergedPlans, savedPlans);
      await setDoc(doc(db, "users", uid, "meta", "weekMetas"), mergedMetas);
      const syncedSettings = await cloudStorage.saveSettings(uid, mergedSettings, cloudSettings);

      storage.savePlans(syncedPlans, uid, false);
      Object.entries(mergedMetas).forEach(([weekStart, meta]) => storage.saveWeekMeta(weekStart, meta, uid, false));
      storage.saveSettings(syncedSettings, uid, false);

      storage.clearPendingSync(uid, 'plans');
      storage.clearPendingSync(uid, 'week_meta');
      storage.clearPendingSync(uid, 'settings');

      setPlans(syncedPlans);
      setWeekMetas(mergedMetas);
      setSettings(normalizeSettings(syncedSettings));
      syncedAny = true;

      if (syncedAny) {
        recordSyncSuccess();
        toast.success(t('offlineSyncRestored'));
      }
    } catch (error) {
      recordSyncError(error);
      console.warn('Pending sync failed:', error);
    } finally {
      setSyncing(false);
      syncInFlightRef.current = false;
    }
  }, [recordSyncError, recordSyncSuccess, t]);

  const resetAppStateForGuest = React.useCallback((options?: { preserveAnonymousStorage?: boolean }) => {
    const preserveAnonymousStorage = options?.preserveAnonymousStorage ?? false;

    setPlans([]);
    setWeekMetas({});
    setIsSummaryOpen(false);
    setIsSettingsOpen(false);
    setGymRestOpen(false);
    setGymRestRunning(false);
    setGymRestRemaining(60);
    setGymRestEndAt(null);
    setGymRestRound(1);
    setGymRestSets(4);
    setGymRestMessage('');
    setGymRestCustomOpen(false);
    setActiveSettingsTab('general');
    setIsCalendarOpen(false);
    setSelectedWeekStart(startOfWeek(new Date(), { weekStartsOn: 1 }));
    previousWeekStartRef.current = startOfWeek(new Date(), { weekStartsOn: 1 });
    setIsPomodoroOpen(false);
    setPomodoroMode('work');
    setPomodoroSecondsLeft(POMODORO_DURATIONS.work);
    setPomodoroRunning(false);
    setPomodoroSessions(0);
    setShowCelebration(0);
    setStreakSplash(false);
    setCatMoodOverride(null);
    setSpeechBubble(null);
    setCatPosition(null);
    setPlaylistTracks(PRESET_TRACKS);
    setSelectedMusicId(null);
    selectedTrackRef.current = null;
    setIsMusicPlaying(false);
    setMusicPlaybackMode('loop_all');
    setMusicInputUrl('');
    setMusicError(null);
    setIsMusicLoading(false);
    setLoginLoading(false);

    stopYoutubePlayer();
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current.volume = 0.3;
      audioRef.current.src = '';
      audioRef.current.load();
    }
    firedNotificationIdsRef.current = new Set();

    const guestSettings = normalizeSettings(defaultSettings);
    plansRef.current = [];
    weekMetasRef.current = {};
    settingsRef.current = guestSettings;
    setSettings(guestSettings);
    if (!preserveAnonymousStorage) {
      storage.resetUserData();
      resetMusicPlayerState();
    }

    if (!preserveAnonymousStorage) {
      document.documentElement.classList.remove('dark');
      document.documentElement.style.colorScheme = 'light';
    }
  }, [POMODORO_DURATIONS.work]);

  React.useEffect(() => {
    if (!user) return;
    let lastForegroundSync = 0;
    const refreshOnForeground = () => {
      if (document.visibilityState !== 'visible' || !navigator.onLine) return;
      const now = Date.now();
      if (now - lastForegroundSync < 1500) return;
      lastForegroundSync = now;
      startRealtimeSubscriptionsRef.current?.();
      void syncPendingUserData(user.uid);
    };
    document.addEventListener('visibilitychange', refreshOnForeground);
    window.addEventListener('focus', refreshOnForeground);
    return () => {
      document.removeEventListener('visibilitychange', refreshOnForeground);
      window.removeEventListener('focus', refreshOnForeground);
    };
  }, [recordSyncError, recordSyncSuccess, user, syncPendingUserData]);

  React.useEffect(() => {
    const handleOnline = async () => {
      setIsOnline(true);
      if (user) {
        startRealtimeSubscriptionsRef.current?.();
        await syncPendingUserData(user.uid);
      }
    };
    const handleOffline = () => {
      setIsOnline(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [user, syncPendingUserData]);

  React.useEffect(() => {
    if (!user || !isOnline) return;

    const retryPendingSync = () => {
      if (!storage.hasPendingSync(user.uid) && !hasQueuedOperations(user.uid)) return;
      void syncPendingUserData(user.uid);
    };
    const timer = window.setInterval(retryPendingSync, 15_000);
    return () => window.clearInterval(timer);
  }, [isOnline, syncPendingUserData, user]);

  // Data Migration / Initial Fetch
  React.useEffect(() => {
     settleRedirectAuth()
       .then(res => { if (res?.user) setUser(res.user); })
       .catch(err => {
         console.error("Initial redirect result error:", err);
         toast.error(t('loginFailed'));
       });

     let unsubPlans: (() => void) | null = null;
     let unsubSettings: (() => void) | null = null;
    let unsubWeekMetas: (() => void) | null = null;
    let unsubSharedLinks: (() => void) | null = null;
     const startRealtimeSubscriptions = (firebaseUser: User) => {
       if (!navigator.onLine || unsubPlans) return;

       unsubPlans = subscribePlans(firebaseUser.uid, p => {
         const mergedPlans = reconcilePlans(
           storage.getPlans(firebaseUser.uid),
           p,
           getPendingPlanSyncOperations(firebaseUser.uid),
         );

         plansRef.current = mergedPlans;
         setPlans(mergedPlans);
         storage.savePlans(mergedPlans, firebaseUser.uid, false);
         recordSyncSuccess();
         setSyncing(false);
       }, (error) => {
         recordSyncError(error);
         console.warn('Realtime plans subscription failed:', error);
         setSyncing(false);
       });
       unsubSettings = subscribeSettings(firebaseUser.uid, cloudSettingsSnapshot => {
         const localSettings = storage.getSettings(firebaseUser.uid);
         const pendingSettings = storage.hasPendingSyncFor(firebaseUser.uid, 'settings');
         const nextSettings = mergeSettingsForSync(localSettings, cloudSettingsSnapshot);
         const remoteTimestamp = getSettingsTimestamp(cloudSettingsSnapshot);
         const localTimestamp = getSettingsTimestamp(localSettings);
         if (!pendingSettings && localTimestamp > remoteTimestamp) {
           storage.setPendingSync(firebaseUser.uid, 'settings', true);
           queueSettingsCloudSave(
             firebaseUser.uid,
             nextSettings,
             normalizeSettings(cloudSettingsSnapshot),
             settingsEditRevisionRef.current,
           );
         }
         settingsRef.current = nextSettings;
         setSettings(nextSettings);
         storage.saveSettings(nextSettings, firebaseUser.uid, false);
       }, (error) => {
         recordSyncError(error);
         console.warn('Realtime settings subscription failed:', error);
       });
       unsubWeekMetas = subscribeWeekMetas(firebaseUser.uid, cloudWeekMetasSnapshot => {
         const localMetas = storage.getWeekMetas(firebaseUser.uid);
         const nextMetas = storage.hasPendingSyncFor(firebaseUser.uid, 'week_meta')
           ? { ...cloudWeekMetasSnapshot, ...localMetas }
           : cloudWeekMetasSnapshot;
         setWeekMetas(nextMetas);
         Object.entries(nextMetas).forEach(([weekStart, meta]) => {
           storage.saveWeekMeta(weekStart, meta, firebaseUser.uid, false);
         });
       }, (error) => {
         recordSyncError(error);
         console.warn('Realtime week metadata subscription failed:', error);
       });
       unsubSharedLinks = subscribeSharedScheduleLinks(firebaseUser.uid, (links) => {
         const ownerLabel = firebaseUser.displayName
           || firebaseUser.email
           || firebaseUser.providerData.find((provider) => provider.email)?.email
           || 'Google account';
         setSharedLinks(links.map((link) => ({ ...link, ownerLabel: link.ownerLabel || ownerLabel })));
         links.filter((link) => !link.ownerLabel).forEach((link) => {
           void updateSharedScheduleOwnerLabel(firebaseUser.uid, link.id, ownerLabel).catch((error) => {
             console.warn('Unable to backfill shared link owner label:', error);
           });
         });
         void deleteExpiredSharedSchedules(firebaseUser.uid).catch((error) => {
           console.warn('Unable to clean expired shared links:', error);
         });
       }, (error) => {
         recordSyncError(error);
         console.warn('Realtime shared links subscription failed:', error);
       });
     };
     const unsubscribeAuth = onAuthChanged(async (firebaseUser) => {
        if (unsubPlans) {
          unsubPlans();
          unsubPlans = null;
        }
        if (unsubSettings) {
          unsubSettings();
          unsubSettings = null;
        }
        if (unsubWeekMetas) {
          unsubWeekMetas();
          unsubWeekMetas = null;
        }
        if (unsubSharedLinks) {
          unsubSharedLinks();
          unsubSharedLinks = null;
        }

        setUser(firebaseUser);
        setAuthLoading(false);
        startRealtimeSubscriptionsRef.current = firebaseUser
          ? () => startRealtimeSubscriptions(firebaseUser)
          : null;

        if (!firebaseUser) {
          setSharedLinks([]);
          const anonymousPlans = storage.getPlans();
          const anonymousWeekMetas = storage.getWeekMetas();
          const anonymousSettings = normalizeSettings(storage.getSettings());
          setPlans(anonymousPlans);
          setWeekMetas(anonymousWeekMetas);
          setSettings(anonymousSettings);
          setSyncing(false);
          return;
        }

        const anonymousPlans = storage.getPlans();
        const anonymousWeekMetas = storage.getWeekMetas();
        const anonymousSettings = normalizeSettings(storage.getSettings());

        const localPlansForUid = firebaseUser ? storage.getPlans(firebaseUser.uid) : [];
        const localMetasForUid = firebaseUser ? storage.getWeekMetas(firebaseUser.uid) : {};
        const rawLocalSettingsForUid = firebaseUser && storage.hasStoredSettings(firebaseUser.uid)
          ? storage.getSettings(firebaseUser.uid)
          : undefined;
        const anonymousSettingsFromStorage = storage.hasStoredSettings() ? storage.getSettings() : undefined;
        let hasPendingSync = firebaseUser
          ? storage.hasPendingSync(firebaseUser.uid) || hasQueuedOperations(firebaseUser.uid)
          : false;
        const hasExistingLocalData = anonymousPlans.length > 0 || Object.keys(anonymousWeekMetas).length > 0 || storage.hasStoredSettings() || (firebaseUser ? storage.hasStoredSettings(firebaseUser.uid) : false);
        const currentPlansFallback = firebaseUser ? localPlansForUid : anonymousPlans;
        const currentWeekMetasFallback = firebaseUser ? (Object.keys(localMetasForUid).length > 0 ? localMetasForUid : anonymousWeekMetas) : anonymousWeekMetas;
        const currentSettingsFallback = firebaseUser
          ? (rawLocalSettingsForUid ? rawLocalSettingsForUid : (anonymousSettingsFromStorage ?? anonymousSettings))
          : anonymousSettings;

        if (firebaseUser) {
           const mergedWeekMetas = Object.keys(localMetasForUid).length > 0 ? { ...anonymousWeekMetas, ...localMetasForUid } : anonymousWeekMetas;
           const weekMetaChanged = Object.keys(mergedWeekMetas).some((key) => {
             const existing = localMetasForUid[key];
             const incoming = anonymousWeekMetas[key];
             return incoming && JSON.stringify(existing) !== JSON.stringify(incoming);
           });
           if (weekMetaChanged) {
             Object.entries(anonymousWeekMetas).forEach(([weekStart, meta]) => {
               storage.saveWeekMeta(weekStart, meta, firebaseUser.uid);
             });
             storage.setPendingSync(firebaseUser.uid, 'week_meta', true);
           }

           const mergedSettings = mergeSettingsForSync(rawLocalSettingsForUid ?? anonymousSettingsFromStorage ?? {}, anonymousSettingsFromStorage ?? rawLocalSettingsForUid ?? {});
           const settingsFromUidExist = storage.hasStoredSettings(firebaseUser.uid);
           const settingsFromAnonExist = storage.hasStoredSettings();
           if (settingsFromAnonExist) {
             storage.saveSettings(mergedSettings, firebaseUser.uid);
             storage.setPendingSync(firebaseUser.uid, 'settings', true);
           }

           hasPendingSync = storage.hasPendingSync(firebaseUser.uid) || hasQueuedOperations(firebaseUser.uid);
           const initialPlans = localPlansForUid.length > 0 ? localPlansForUid : currentPlansFallback;
           const initialWeekMetas = Object.keys(mergedWeekMetas).length > 0 ? mergedWeekMetas : currentWeekMetasFallback;
           const initialSettings = normalizeSettings({ ...currentSettingsFallback, ...mergedSettings });
           setPlans(initialPlans);
           setWeekMetas(initialWeekMetas);
           setSettings(initialSettings);
           setSyncing(true);

           // Start from the device backup immediately when offline. Firebase
           // synchronization is retried by the online event handler.
           if (!navigator.onLine) {
             setSharedLinks([]);
             setSyncing(false);
             return;
           }

           if (navigator.onLine && hasPendingSync) {
             void syncPendingUserData(firebaseUser.uid);
           }

           try {
             console.log("Starting cloud sync for user:", firebaseUser.uid);

             if (!auth.currentUser) {
               await new Promise(r => setTimeout(r, 500));
             }

             if (!auth.currentUser) {
               throw new Error("Authentication state not ready.");
             }

             const [cloudPlans, cloudWeekMetas, cloudSettings] = await Promise.all([
               cloudStorage.getPlans(firebaseUser.uid),
               cloudStorage.getWeekMetas(firebaseUser.uid),
               cloudStorage.getSettings(firebaseUser.uid)
             ]);
             recordSyncSuccess();

             if (cloudPlans.length === 0) {
               const shouldImportGuestPlans = shouldMigrateGuestPlansToAccount(
                 localPlansForUid,
                 cloudPlans,
                 storage.hasPendingSyncFor(firebaseUser.uid, 'plans') || hasQueuedOperations(firebaseUser.uid),
               );
               const plansToMigrate = localPlansForUid.length > 0
                 ? localPlansForUid
                 : shouldImportGuestPlans ? anonymousPlans : [];
               if (plansToMigrate.length > 0) {
                 await cloudStorage.savePlans(firebaseUser.uid, plansToMigrate);
                 storage.savePlans(plansToMigrate, firebaseUser.uid, false);
                 toast.success(t('dataSynced'));
               }
             }
             const cloudPlansForInitialState = cloudPlans.length === 0
               ? cloudPlans
               : await uploadUnconfirmedLocalPlans(
                 firebaseUser.uid,
                 storage.getPlans(firebaseUser.uid),
                 cloudPlans,
               );

             if (Object.keys(cloudWeekMetas).length === 0) {
               const metasToMigrate = Object.keys(localMetasForUid).length > 0 ? localMetasForUid : anonymousWeekMetas;
               if (Object.keys(metasToMigrate).length > 0) {
                 await setDoc(doc(db, "users", firebaseUser.uid, "meta", "weekMetas"), metasToMigrate);
                 Object.entries(metasToMigrate).forEach(([weekStart, meta]) => {
                   storage.saveWeekMeta(weekStart, meta, firebaseUser.uid, false);
                 });
               }
             }

               if (Object.keys(cloudSettings).length === 0 && Object.keys(rawLocalSettingsForUid ?? {}).length === 0 && Object.keys(anonymousSettingsFromStorage ?? {}).length > 0) {
               await cloudStorage.saveSettings(firebaseUser.uid, anonymousSettingsFromStorage!);
               storage.saveSettings(anonymousSettingsFromStorage!, firebaseUser.uid, false);
             }

             const localInitialPlans = storage.getPlans(firebaseUser.uid);
             const initialPlans = cloudPlans.length === 0
               ? mergePlans([], localInitialPlans)
               : reconcilePlans(localInitialPlans, cloudPlansForInitialState, getPendingPlanSyncOperations(firebaseUser.uid));
             plansRef.current = initialPlans;
             setPlans(initialPlans);

             const initialMetas = hasPendingSync
               ? localMetasForUid
               : Object.keys(cloudWeekMetas).length > 0
                 ? cloudWeekMetas
                 : (Object.keys(localMetasForUid).length > 0 ? localMetasForUid : currentWeekMetasFallback);
             setWeekMetas(initialMetas);

             if (!hasPendingSync && Object.keys(cloudSettings).length > 0) {
               setSettings(prev => mergeSettingsForSync(prev, cloudSettings));
             } else if (hasExistingLocalData) {
               setSettings(prev => mergeSettingsForSync(prev, currentSettingsFallback));
             }

             if (navigator.onLine) {
               startRealtimeSubscriptions(firebaseUser);
             } else {
               setSharedLinks([]);
               setSyncing(false);
             }
           } catch (e) {
             recordSyncError(e);
             console.error("Failed to sync/migrate data:", e);
             toast.error(t('syncError'));
             setSyncing(false);
             const fallbackPlans = localPlansForUid.length > 0 ? localPlansForUid : (plansRef.current.length > 0 ? plansRef.current : anonymousPlans);
             const fallbackMetas = Object.keys(localMetasForUid).length > 0 ? localMetasForUid : (Object.keys(weekMetasRef.current).length > 0 ? weekMetasRef.current : anonymousWeekMetas);
             const fallbackSettings = normalizeSettings({ ...currentSettingsFallback, ...(rawLocalSettingsForUid ?? {}) });
             setPlans(fallbackPlans);
             setWeekMetas(fallbackMetas);
             setSettings(fallbackSettings);
             setSharedLinks([]);
             startRealtimeSubscriptions(firebaseUser);
           }
        } else {
           const fallbackPlans = anonymousPlans;
           const fallbackMetas = anonymousWeekMetas;
           const fallbackSettings = anonymousSettings;
           setPlans(fallbackPlans);
           setWeekMetas(fallbackMetas);
           setSettings(fallbackSettings);
           setSharedLinks([]);
           setSyncing(false);
        }
     });

     return () => {
       unsubscribeAuth();
       startRealtimeSubscriptionsRef.current = null;
       if (unsubPlans) {
         unsubPlans();
       }
       if (unsubSettings) {
         unsubSettings();
       }
       if (unsubWeekMetas) {
         unsubWeekMetas();
       }
       if (unsubSharedLinks) {
         unsubSharedLinks();
       }
     };
  }, []);

  const stopNotifications = React.useCallback(() => {
    void clearAllScheduledNotifications();
  }, [clearAllScheduledNotifications]);

  const handleLogout = React.useCallback(async () => {
    try {
      await signOutUser();
    } catch (error) {
      console.warn('Sign out failed', error);
    } finally {
      setUser(null);
      resetAppStateForGuest();
      resetMusicPlayerState();
    }
  }, [resetAppStateForGuest]);

  React.useEffect(() => {
    if (settingsState.theme === 'dark') document.documentElement.classList.add('dark');
    else document.documentElement.classList.remove('dark');
  }, [settingsState.theme]);

  const makeNotificationId = React.useCallback((plan: Plan) => {
    return `scheduly-${plan.id}-${plan.startHour}-${plan.startMinute ?? 0}-${plan.date}`;
  }, []);

  const makeLegacyNotificationId = React.useCallback((plan: Plan) => {
    const title = plan.title?.trim() || 'nhiệm vụ';
    const nameToken = title.replace(/[\s\W]+/g, '_').toLowerCase();
    return `scheduly-${nameToken}-${plan.startHour}-${plan.startMinute ?? 0}-${plan.date}`;
  }, []);

  const getEventDate = React.useCallback((plan: Plan) => {
    return getPlanStartDate({
      date: plan.date,
      startHour: plan.startHour,
      startMinute: plan.startMinute,
    });
  }, []);

  const getMinutesUntilStart = React.useCallback((plan: Plan) => {
    const now = Date.now();
    return (getEventDate(plan).getTime() - now) / 60_000;
  }, [getEventDate]);

  React.useEffect(() => {
    firedNotificationIdsRef.current = new Set(storage.getFiredNotificationIds(user?.uid));
  }, [user]);

  const showCatSpeechBubble = React.useCallback((
    text: string,
    status: SchedulyStatus = 'complete',
    id: string = crypto.randomUUID(),
    resumeNews = true,
    action?: { label: string; onClick: () => void },
  ) => {
    if (settingsRef.current.catEnabled === false) return;
    setSpeechBubble({
      id,
      text,
      status,
      resumeNews: resumeNews
        && settingsRef.current.catNewsEnabled !== false,
      action,
    });
  }, []);

  React.useEffect(() => {
    speechBubbleRef.current = speechBubble;
  }, [speechBubble]);

  const showSpeechBubbleText = React.useCallback((status: SchedulyStatus, taskName?: string, id?: string) => {
    const text = getSchedulyMessage(status, taskName, settingsRef.current.displayName);
    showCatSpeechBubble(text, status, id);
  }, [showCatSpeechBubble]);

  const showStreakSpeechBubble = React.useCallback((text: string) => {
    showCatSpeechBubble(text, 'complete', `streak-${Date.now()}`);
  }, [showCatSpeechBubble]);

  const showAppGreeting = React.useCallback((returning: boolean) => {
    if (settingsRef.current.catEnabled === false || speechBubbleRef.current) return;
    let guideTipAcknowledged = false;
    try {
      guideTipAcknowledged = window.localStorage.getItem(CAT_GUIDE_TIP_ACKNOWLEDGED_KEY) === 'true';
    } catch (error) {
      console.warn('Unable to read the cat guide tip acknowledgement:', error);
    }
    if (!guideTipAcknowledged) {
      const now = Date.now();
      try {
        window.localStorage.setItem(CAT_APP_VISITED_KEY, 'true');
      } catch (error) {
        console.warn('Unable to save the cat guide visit marker:', error);
      }
      const isVietnamese = settingsRef.current.language === 'vi';
      showCatSpeechBubble(
        isVietnamese
          ? 'Vuốt ve mèo bằng cách chạm hai lần liên tiếp để mở hướng dẫn Task2Goal nhé!'
          : 'Pet me with two quick taps to open the Task2Goal guide!',
        'complete',
        `cat-guide-first-use-${now}`,
        false,
        {
          label: isVietnamese ? 'Mình biết rồi' : 'Got it',
          onClick: () => {
            try {
              window.localStorage.setItem(CAT_GUIDE_TIP_ACKNOWLEDGED_KEY, 'true');
            } catch (error) {
              console.warn('Unable to save the cat guide tip acknowledgement:', error);
            }
          },
        },
      );
      return;
    }
    if (!hasLoadedCatGreetingAtRef.current) {
      try {
        const savedTimestamp = window.localStorage.getItem(CAT_LAST_GREETING_AT_KEY);
        const parsedTimestamp = savedTimestamp === null ? null : Number(savedTimestamp);
        lastCatGreetingAtRef.current = Number.isFinite(parsedTimestamp) ? parsedTimestamp : null;
      } catch (error) {
        console.warn('Unable to read the cat greeting timestamp:', error);
      }
      hasLoadedCatGreetingAtRef.current = true;
    }

    const now = Date.now();
    if (
      returning
      && !shouldShowCatGreeting(lastCatGreetingAtRef.current, now)
    ) return;

    const greeting = getRandomCatGreeting(
      settingsRef.current.displayName,
      returning,
      lastCatGreetingIdRef.current,
    );
    lastCatGreetingIdRef.current = greeting.id;
    lastCatGreetingAtRef.current = now;
    try {
      window.localStorage.setItem(CAT_APP_VISITED_KEY, 'true');
      window.localStorage.setItem(CAT_LAST_GREETING_AT_KEY, String(now));
    } catch (error) {
      console.warn('Unable to save the cat greeting timestamp:', error);
    }
    showCatSpeechBubble(greeting.text, 'complete', `cat-greeting-${greeting.id}-${now}`, false);
  }, [showCatSpeechBubble]);

  const handleNewsPanelDismiss = React.useCallback(() => {
    const dialogue = getRandomNewsReopenPrompt(lastNewsReopenPromptIdRef.current);
    lastNewsReopenPromptIdRef.current = dialogue.id;
    showCatSpeechBubble(dialogue.text, 'complete', `news-dismissed-${Date.now()}`, false);
  }, [showCatSpeechBubble]);

  const handleNewsPanelReopen = React.useCallback(() => {
    const dialogue = getRandomNewsResumption(lastNewsResumptionIdRef.current);
    lastNewsResumptionIdRef.current = dialogue.id;
    showCatSpeechBubble(dialogue.text, 'complete', `news-reopened-${Date.now()}`, false);
  }, [showCatSpeechBubble]);

  React.useEffect(() => {
    if (settingsState.catEnabled === false) setSpeechBubble(null);
  }, [settingsState.catEnabled]);

  React.useEffect(() => {
    if (
      authLoading
      || settingsState.catEnabled === false
      || hasGreetedThisPageRef.current
      || document.visibilityState !== 'visible'
      || speechBubble
    ) return;

    let returning = false;
    try {
      returning = window.localStorage.getItem(CAT_APP_VISITED_KEY) === 'true';
    } catch (error) {
      console.warn('Unable to access the cat greeting visit marker:', error);
    }

    hasGreetedThisPageRef.current = true;
    showAppGreeting(returning);
  }, [authLoading, settingsState.catEnabled, showAppGreeting, speechBubble]);

  React.useEffect(() => {
    let wasHidden = document.visibilityState === 'hidden';
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        wasHidden = true;
        return;
      }
      if (!wasHidden) return;

      wasHidden = false;
      if (settingsRef.current.catEnabled === false) return;
      if (speechBubbleRef.current) {
        pendingReturnGreetingRef.current = true;
        return;
      }
      showAppGreeting(true);
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [showAppGreeting]);

  React.useEffect(() => {
    if (
      !pendingReturnGreetingRef.current
      || settingsState.catEnabled === false
      || speechBubble
      || document.visibilityState !== 'visible'
    ) return;

    pendingReturnGreetingRef.current = false;
    showAppGreeting(true);
  }, [settingsState.catEnabled, showAppGreeting, speechBubble]);

  React.useEffect(() => {
    if (
      settingsState.catEnabled === false
      || settingsState.catNewsEnabled !== false
    ) return;

    let lastShownAt = Date.now();
    let timer: number | null = null;
    const showReminder = () => {
      timer = null;
      const now = Date.now();
      if (!shouldShowCatNewsReminder(lastShownAt, now)) {
        scheduleNextReminder();
        return;
      }

      lastShownAt = now;
      if (document.visibilityState === 'visible' && !speechBubbleRef.current) {
        const dialogue = getRandomCatNewsReminder(lastNewsReminderDialogueIdRef.current);
        lastNewsReminderDialogueIdRef.current = dialogue.id;
        showCatSpeechBubble(dialogue.text, 'complete', `news-opt-in-reminder-${dialogue.id}-${now}`, false);
      }
      scheduleNextReminder();
    };
    const scheduleNextReminder = () => {
      if (document.visibilityState !== 'visible') return;
      timer = window.setTimeout(showReminder, CAT_NEWS_REMINDER_INTERVAL_MS);
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        if (timer !== null) window.clearTimeout(timer);
        timer = null;
        return;
      }

      lastShownAt = Date.now();
      scheduleNextReminder();
    };

    scheduleNextReminder();
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      if (timer !== null) window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [settingsState.catEnabled, settingsState.catNewsEnabled, showCatSpeechBubble]);

  const handleSpeechBubbleClose = React.useCallback(() => {
    if (
      speechBubble?.resumeNews
      && settingsRef.current.catEnabled !== false
      && settingsRef.current.catNewsEnabled !== false
    ) {
      const dialogue = getRandomNewsResumption(lastNewsResumptionIdRef.current);
      lastNewsResumptionIdRef.current = dialogue.id;
      setSpeechBubble({
        id: `news-resumption-${Date.now()}`,
        text: dialogue.text,
        status: 'complete',
        resumeNews: false,
      });
      return;
    }
    setSpeechBubble(null);
  }, [speechBubble]);

  const handleCatClick = React.useCallback(() => {
    if (catClickTimeoutRef.current !== null) {
      window.clearTimeout(catClickTimeoutRef.current);
    }

    catClickTimeoutRef.current = window.setTimeout(() => {
      setCatMoodOverride('celebrating');
      if (settingsState.catEnabled !== false) {
        playMeow();
      }
      window.setTimeout(() => setCatMoodOverride(null), 3000);
      const quote = getRandomCatQuote(lastCatQuoteIdRef.current);
      lastCatQuoteIdRef.current = quote.id;
      showCatSpeechBubble(quote.text, 'complete', `cat-quote-${quote.id}-${Date.now()}`);
      catClickTimeoutRef.current = null;
    }, 240);
  }, [settingsState.catEnabled, showCatSpeechBubble]);

  const handleCatDoubleClick = React.useCallback(() => {
    if (catClickTimeoutRef.current !== null) {
      window.clearTimeout(catClickTimeoutRef.current);
      catClickTimeoutRef.current = null;
    }
    setIsCatGuideOpen(true);
  }, []);

  const handleCatSwipeLeft = React.useCallback(() => {
    if (catClickTimeoutRef.current !== null) {
      window.clearTimeout(catClickTimeoutRef.current);
      catClickTimeoutRef.current = null;
    }
    setIsQuizOpen(true);
  }, []);

  const handleCheckLocalAI = React.useCallback(async () => {
    setLocalAIStatus('CHECKING');
    try {
      setLocalAIStatus(await checkLocalAI(settingsState.localAIModel ?? LOCAL_AI_MODEL));
    } catch {
      setLocalAIStatus('LOCAL_AI_UNAVAILABLE');
    }
  }, [settingsState.localAIModel]);

  const handlePrepareOnDeviceAI = React.useCallback(async () => {
    setOnDeviceAIError('');
    setOnDeviceAIProgress({ progress: 0, text: '' });
    try {
      await prepareOnDeviceAI(setOnDeviceAIProgress);
      setOnDeviceAIReady(true);
      setOnDeviceAIProgress({ progress: 1, text: '' });
    } catch (error) {
      setOnDeviceAIError(error instanceof Error ? error.message : 'Unable to load the on-device model.');
      setOnDeviceAIProgress(null);
    }
  }, []);

  React.useEffect(() => {
    if (settingsState.aiProvider !== 'device' || getOnDeviceAIUnavailableReason()) return;
    let cancelled = false;
    setOnDeviceAIModelCached(null);
    void isOnDeviceAIModelCached().then((cached) => {
      if (!cancelled) setOnDeviceAIModelCached(cached);
    }).catch((error: unknown) => {
      if (cancelled) return;
      console.warn('Unable to inspect the on-device AI model cache:', error);
      setOnDeviceAIModelCached(false);
      setOnDeviceAICacheError(t('onDeviceAICacheCheckFailed'));
    });
    return () => {
      cancelled = true;
    };
  }, [settingsState.aiProvider, t]);

  React.useEffect(() => {
    if (isSettingsOpen && localAIStatus === 'CHECKING') {
      void handleCheckLocalAI();
    }
  }, [handleCheckLocalAI, isSettingsOpen, localAIStatus]);

  const getNotificationPermission = React.useCallback(async (): Promise<NotificationPermission> => {
    return await requestUniversalNotificationPermission();
  }, []);

  const openNotificationSettings = React.useCallback(() => {
    if (typeof window === 'undefined') return false;

    const userAgent = navigator.userAgent.toLowerCase();
    if (userAgent.includes('edg')) {
      window.open('edge://settings/content/notifications', '_blank');
      return true;
    }
    if (userAgent.includes('chrome')) {
      window.open('chrome://settings/content/notifications', '_blank');
      return true;
    }
    if (userAgent.includes('firefox')) {
      window.open('about:preferences#privacy', '_blank');
      return true;
    }
    if (userAgent.includes('safari')) {
      window.open('https://support.apple.com/guide/safari/ibrw7f0d9b55/mac', '_blank');
      return true;
    }
    return false;
  }, []);

  const handleToggleNotifications = React.useCallback(async (enabled: boolean) => {
    if (notificationToggleInFlightRef.current || enabled === settingsRef.current.notificationsEnabled) {
      return;
    }
    notificationToggleInFlightRef.current = true;

    if (!enabled) {
      handleUpdateSettings({ notificationsEnabled: false });
      void clearAllScheduledNotifications().catch((error) => {
        console.error('Failed to disable scheduled notifications:', error);
        toast.error('Không thể hủy toàn bộ thông báo nền. Hãy kết nối mạng rồi thử lại.');
      });
      notificationToggleInFlightRef.current = false;
      return;
    }

    try {
      const permission = await getNotificationPermission();
      if (permission !== 'granted') {
        if (permission === 'denied') {
          openNotificationSettings();
          toast.error('Quyền thông báo đã bị chặn. Hãy bật lại trong cài đặt trình duyệt.');
        } else {
          toast.error('Chưa cấp quyền thông báo. Hãy cho phép khi trình duyệt hỏi.');
        }
        handleUpdateSettings({ notificationsEnabled: false });
        return;
      }

      const registration = await registerNotificationWorker();
      if (!registration) {
        toast.error('Could not register the notification service worker.');
        return;
      }
      handleUpdateSettings({ notificationsEnabled: true });
    } catch (error) {
      console.error('Failed to enable notifications:', error);
      toast.error(error instanceof Error ? error.message : 'Could not enable notifications.');
      handleUpdateSettings({ notificationsEnabled: false });
    } finally {
      notificationToggleInFlightRef.current = false;
    }
  }, [getNotificationPermission, openNotificationSettings, handleUpdateSettings, clearAllScheduledNotifications]);

  const sendReminderNotification = React.useCallback(async (plan: Plan) => {
    if (!settingsState.notificationsEnabled || plan.color === 'green' || plan.isSkipped) {
      return;
    }

    const today = new Date();
    if (!isPlanOnLocalDate(plan.date, today)) {
      return;
    }

    const notificationId = makeNotificationId(plan);
    const minutesUntilStart = getMinutesUntilStart(plan);
    if (!isReminderStillRelevant(minutesUntilStart)) {
      return;
    }

    if (firedNotificationIdsRef.current.has(notificationId)
      || firedNotificationIdsRef.current.has(makeLegacyNotificationId(plan))) {
      return;
    }

    // Mark before awaiting browser APIs so overlapping scans cannot repeat the reminder.
    firedNotificationIdsRef.current.add(notificationId);
    storage.addFiredNotificationId(notificationId, user?.uid);

    const taskName = plan.title?.trim() || 'công việc';
    if (settingsState.catEnabled !== false) {
      playMeow();
      showSpeechBubbleText('remind', taskName, notificationId);
      return;
    }

    void playNotificationSound(settingsState.notificationSound);
    try {
      await showNowNotification(buildNotificationTitle(), buildNotificationBody(taskName), notificationId);
    } catch (error) {
      console.error('Failed to schedule notification', error);
      if (settingsRef.current.notificationsEnabled) {
        showImmediateNotification(taskName);
      }
    }
  }, [makeLegacyNotificationId, makeNotificationId, user, showSpeechBubbleText, getMinutesUntilStart, settingsState]);

  const scanForMissedNotifications = React.useCallback(() => {
    if (!settingsState.notificationsEnabled || typeof window === 'undefined') {
      return;
    }

    plansRef.current.forEach((plan) => {
      if (plan.color === 'green' || plan.isSkipped) {
        return;
      }
      const notificationId = makeNotificationId(plan);
      if (firedNotificationIdsRef.current.has(notificationId)
        || firedNotificationIdsRef.current.has(makeLegacyNotificationId(plan))) {
        return;
      }

      const eventDate = getEventDate(plan);
      const minutesUntilStart = (eventDate.getTime() - Date.now()) / 60_000;
      if (isReminderStillRelevant(minutesUntilStart)) {
        void sendReminderNotification(plan);
      }
    });
  }, [getEventDate, makeLegacyNotificationId, makeNotificationId, sendReminderNotification, settingsState.notificationsEnabled]);

  const startNotifications = React.useCallback(async () => {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') {
      toast.error('Quyền thông báo chưa được cấp. Hãy bật lại trong cài đặt.');
      handleUpdateSettings({ notificationsEnabled: false });
      return;
    }

    const registration = await registerNotificationWorker();
    if (!registration) {
      toast.error('Could not register the notification service worker.');
      handleUpdateSettings({ notificationsEnabled: false });
      return;
    }
    await clearAllWorkerNotifications();
    if (notificationScannerRef.current !== null) {
      window.clearInterval(notificationScannerRef.current);
    }
    scanForMissedNotifications();
    notificationScannerRef.current = window.setInterval(scanForMissedNotifications, 30_000);
  }, [registerNotificationWorker, scanForMissedNotifications, handleUpdateSettings]);

  React.useEffect(() => {
    if (!settingsState.notificationsEnabled) {
      void clearAllScheduledNotifications();
      return;
    }

    void startNotifications();

    return () => {
      void clearAllScheduledNotifications();
    };
  }, [settingsState.notificationsEnabled, clearAllScheduledNotifications, startNotifications]);

  React.useEffect(() => {
    if (!settingsState.notificationsEnabled) return;

    const scanWhenForegrounded = () => {
      if (document.visibilityState === 'visible') scanForMissedNotifications();
    };
    document.addEventListener('visibilitychange', scanWhenForegrounded);
    window.addEventListener('focus', scanForMissedNotifications);
    window.addEventListener('pageshow', scanForMissedNotifications);
    return () => {
      document.removeEventListener('visibilitychange', scanWhenForegrounded);
      window.removeEventListener('focus', scanForMissedNotifications);
      window.removeEventListener('pageshow', scanForMissedNotifications);
    };
  }, [scanForMissedNotifications, settingsState.notificationsEnabled]);

  const formatSeconds = (seconds: number) => {
    const min = Math.floor(seconds / 60);
    const sec = seconds % 60;
    return `${min.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}`;
  };

  const settingsTabs = React.useMemo(() => [
    { value: 'general', label: t('general'), icon: <Settings className="w-4 h-4" /> },
    { value: 'schedule', label: t('schedule'), icon: <CalendarIcon className="w-4 h-4" /> },
    { value: 'sound', label: t('sound'), icon: <Volume2 className="w-4 h-4" /> },
    { value: 'contact', label: t('contact'), icon: <Mail className="w-4 h-4" /> },
    { value: 'account', label: t('account'), icon: <CloudIcon className="w-4 h-4" /> },
  ], [t]);

  const getSettingsPanelControls = React.useCallback(() => {
    const panel = document.getElementById('settings-panel');
    if (!panel) return [];
    return Array.from(panel.querySelectorAll<HTMLElement>(
      'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    )).filter((control) => control.getClientRects().length > 0 && control.getAttribute('aria-hidden') !== 'true');
  }, []);

  const focusSettingsPanelControl = React.useCallback((edge: 'first' | 'last') => {
    const controls = getSettingsPanelControls();
    const control = edge === 'first' ? controls[0] : controls[controls.length - 1];
    control?.focus();
    control?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [getSettingsPanelControls]);

  const moveSettingsTab = React.useCallback((direction: number) => {
    const currentIndex = settingsTabs.findIndex((tab) => tab.value === activeSettingsTab);
    const nextIndex = (currentIndex + direction + settingsTabs.length) % settingsTabs.length;
    setActiveSettingsTab(settingsTabs[nextIndex].value);
  }, [activeSettingsTab, settingsTabs]);

  const handleSettingsPanelKeyDown = React.useCallback((event: React.KeyboardEvent<HTMLElement>) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
    const target = event.target as HTMLElement;
    if (target.closest('input, textarea, select, [contenteditable="true"], [role="combobox"], [role="slider"], [role="listbox"]')) return;

    event.preventDefault();
    const controlSelector = 'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const currentControl = target.closest<HTMLElement>(controlSelector);
    if (!currentControl) {
      if (event.key === 'ArrowUp') {
        document.getElementById(`settings-tab-${activeSettingsTab}`)?.focus();
      } else {
        focusSettingsPanelControl('first');
      }
      return;
    }

    const currentRect = currentControl.getBoundingClientRect();
    const currentX = currentRect.left + currentRect.width / 2;
    const currentY = currentRect.top + currentRect.height / 2;
    let nearestControl: HTMLElement | undefined;
    let nearestScore = Infinity;
    for (const control of getSettingsPanelControls()) {
      if (control === currentControl) continue;
      const rect = control.getBoundingClientRect();
      const dx = rect.left + rect.width / 2 - currentX;
      const dy = rect.top + rect.height / 2 - currentY;
      const primary = event.key === 'ArrowLeft' ? -dx
        : event.key === 'ArrowRight' ? dx
          : event.key === 'ArrowUp' ? -dy : dy;
      if (primary <= 0) continue;
      const perpendicular = event.key === 'ArrowLeft' || event.key === 'ArrowRight' ? Math.abs(dy) : Math.abs(dx);
      const score = primary + perpendicular * 1.5;
      if (score < nearestScore) {
        nearestScore = score;
        nearestControl = control;
      }
    }

    if (nearestControl) {
      nearestControl.focus();
      nearestControl.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    } else if (event.key === 'ArrowUp') {
      document.getElementById(`settings-tab-${activeSettingsTab}`)?.focus();
    } else if (event.key === 'ArrowDown') {
      focusSettingsPanelControl('first');
    } else {
      moveSettingsTab(event.key === 'ArrowRight' ? 1 : -1);
      window.requestAnimationFrame(() => focusSettingsPanelControl('first'));
    }
  }, [activeSettingsTab, focusSettingsPanelControl, getSettingsPanelControls, moveSettingsTab]);

  const desktopFontClass = React.useMemo(() => {
    switch (settingsState.desktopFontSize) {
      case 'small':
        return 'text-sm';
      case 'large':
        return 'text-lg';
      default:
        return 'text-base';
    }
  }, [settingsState.desktopFontSize]);

  const startGymRest = () => {
    const duration = settingsState.gymRestDurationSeconds ?? 60;
    // Resume from paused remaining if available
    if (!gymRestRunning && gymRestEndAt === null && gymRestRemaining && gymRestRemaining < duration) {
      setGymRestEndAt(Date.now() + gymRestRemaining * 1000);
      setGymRestRunning(true);
      setGymRestMessage(t('gymRestNextRound', { nextRound: String(Math.min(gymRestRound + 1, gymRestSets)) }));
      return;
    }
    // Fresh start
    setGymRestRound(1);
    setGymRestEndAt(Date.now() + duration * 1000);
    setGymRestRemaining(duration);
    setGymRestRunning(true);
    setGymRestMessage(t('gymRestNextRound', { nextRound: '2' }));
  };

  const pauseGymRest = () => {
    if (gymRestEndAt === null) return;
    setGymRestRunning(false);
    const remaining = Math.max(0, Math.round((gymRestEndAt - Date.now()) / 1000));
    setGymRestRemaining(remaining);
    setGymRestEndAt(null);
  };

  const resetGymRest = () => {
    setGymRestRunning(false);
    setGymRestEndAt(null);
    setGymRestRound(1);
    setGymRestMessage('');
    setGymRestRemaining(settingsState.gymRestDurationSeconds ?? 60);
  };

  React.useEffect(() => {
    if (!gymRestRunning || gymRestEndAt === null) return;
    const duration = settingsState.gymRestDurationSeconds ?? 60;

    const tick = () => {
      const remaining = Math.max(0, Math.round((gymRestEndAt - Date.now()) / 1000));
      if (remaining <= 0) {
        if (gymRestRound < gymRestSets) {
          const nextRound = gymRestRound + 1;
          setGymRestRound(nextRound);
          setGymRestRemaining(duration);
          setGymRestEndAt(Date.now() + duration * 1000);
          setGymRestMessage(t('gymRestNextRound', { nextRound: String(nextRound) }));
        } else {
          setGymRestRunning(false);
          setGymRestEndAt(null);
          setGymRestMessage(t('gymRestComplete'));
        }
        if (settingsState.gymRestSoundEnabled) {
          playNotificationSound(settingsState.notificationSound);
        }
        if (settingsState.gymRestVibrationEnabled && navigator.vibrate) {
          navigator.vibrate(300);
        }
      }
    };
    tick();
    const intervalId = window.setInterval(tick, 1000);
    return () => window.clearInterval(intervalId);
  }, [gymRestRunning, gymRestEndAt, gymRestRound, gymRestSets, settingsState.gymRestSoundEnabled, settingsState.gymRestVibrationEnabled, settingsState.notificationSound, t]);

  const currentWeekPlans = React.useMemo(() => {
    return plans.filter(p => isSameWeek(new Date(p.date), selectedWeekStart, { weekStartsOn: 1 }));
  }, [plans, selectedWeekStart]);
  const leaderboardPeriodStartings = React.useMemo(
    () => Object.fromEntries(LEADERBOARD_PERIODS.map((period) => [
      period,
      getLeaderboardPeriodStarting(new Date(`${streakTodayKey}T12:00:00`), period),
    ])) as Record<LeaderboardPeriod, string>,
    [streakTodayKey]
  );
  const leaderboardScores = React.useMemo(
    () => Object.fromEntries(LEADERBOARD_PERIODS.map((period) => [
      period,
      getLeaderboardScore(plans, period, leaderboardPeriodStartings[period]),
    ])) as Record<LeaderboardPeriod, ReturnType<typeof getLeaderboardScore>>,
    [leaderboardPeriodStartings, plans]
  );
  const leaderboardPeriodStarting = leaderboardPeriodStartings[leaderboardPeriod];
  const rankedLeaderboardEntries = React.useMemo(
    () => rankLeaderboardEntries(leaderboardEntries),
    [leaderboardEntries]
  );

  React.useEffect(() => {
    if (!isLeaderboardOpen) return;

    setLeaderboardEntries([]);
    setLeaderboardError(null);
    setIsLeaderboardLoading(true);
    let active = true;
    void getWeeklyLeaderboardEntries(leaderboardPeriod, leaderboardPeriodStarting)
      .then((entries) => {
        if (active) {
          setLeaderboardEntries(entries);
          setIsLeaderboardLoading(false);
        }
      })
      .catch((error) => {
        console.warn(`${leaderboardPeriod} leaderboard load failed:`, error);
        if (active) {
          setLeaderboardError(getLeaderboardErrorKind(error));
          setIsLeaderboardLoading(false);
        }
      });
    return () => { active = false; };
  }, [isLeaderboardOpen, leaderboardPeriod, leaderboardPeriodStarting]);

  React.useEffect(() => {
    if (!user || authLoading || syncing || !isOnline) {
      setLeaderboardLoadedUserPeriods(null);
      return;
    }

    const cacheKey = `${user.uid}:${leaderboardPeriodStartings.week}:${leaderboardPeriodStartings.month}:${leaderboardPeriodStartings.year}`;
    let active = true;
    setLeaderboardLoadedUserPeriods(null);
    void Promise.all(LEADERBOARD_PERIODS.map(async (period) => {
      const entry = await getLeaderboardEntry(period, user.uid);
      return [period, entry
        ? JSON.stringify([entry.name, entry.periodStarting, entry.completed, entry.total, entry.score])
        : 'missing'] as const;
    }))
      .then((entries) => {
        if (!active) return;
        leaderboardLoadedUserScoresRef.current = Object.fromEntries(entries);
        setLeaderboardLoadedUserPeriods(cacheKey);
      })
      .catch((error) => {
        console.warn('Could not load the signed-in user leaderboard scores:', error);
        if (active) setLeaderboardError(getLeaderboardErrorKind(error));
      });

    return () => { active = false; };
  }, [authLoading, isOnline, leaderboardPeriodStartings, syncing, user]);

  React.useEffect(() => {
    if (!user || authLoading || syncing || !isOnline) return;
    const cacheKey = `${user.uid}:${leaderboardPeriodStartings.week}:${leaderboardPeriodStartings.month}:${leaderboardPeriodStartings.year}`;
    if (leaderboardLoadedUserPeriods !== cacheKey) return;

    const accountName = user.displayName?.trim() || user.email?.split('@')[0]?.trim();
    const name = (settingsState.displayName.trim() || accountName || `${t('leaderboardPlayer')} #${user.uid.slice(0, 4)}`)
      .slice(0, 40);
    const timers = LEADERBOARD_PERIODS.flatMap((period) => {
      const score = leaderboardScores[period];
      const previousSignature = leaderboardLoadedUserScoresRef.current[period];
      const entry: LeaderboardEntry = { uid: user.uid, name, ...score };
      const signature = JSON.stringify([entry.name, entry.periodStarting, entry.completed, entry.total, entry.score]);
      if (previousSignature === signature) return [];
      return [window.setTimeout(() => {
        void saveLeaderboardEntry(period, entry)
          .then(() => {
            leaderboardLoadedUserScoresRef.current[period] = signature;
            if (period === leaderboardPeriod) {
              setLeaderboardEntries((current) => [
                ...current.filter((item) => item.uid !== user.uid),
                entry,
              ]);
              setLeaderboardError(null);
            }
          })
          .catch((error) => {
            console.warn(`Could not update the ${period} leaderboard entry:`, error);
            setLeaderboardError(getLeaderboardErrorKind(error));
          });
      }, 2500)];
    });

    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [authLoading, isOnline, leaderboardLoadedUserPeriods, leaderboardPeriod, leaderboardPeriodStartings, leaderboardScores, settingsState.displayName, syncing, t, user]);

  const annualPlans = React.useMemo(() => {
    const selectedYear = selectedWeekStart.getFullYear();
    return plans.filter((plan) => new Date(plan.date).getFullYear() === selectedYear);
  }, [plans, selectedWeekStart]);

  const searchResults = React.useMemo(() => {
    const query = searchQuery.trim().toLocaleLowerCase();
    if (!query) return annualPlans;

    return annualPlans.filter((plan) => {
      const searchableText = [plan.title, plan.notes, ...(plan.tags ?? [])]
        .filter(Boolean)
        .join(' ')
        .toLocaleLowerCase();
      return searchableText.includes(query);
    });
  }, [annualPlans, searchQuery]);

  const keywordMatchCount = React.useMemo(() => {
    const query = searchQuery.trim().toLocaleLowerCase();
    if (!query) return 0;

    return searchResults.reduce((count, plan) => {
      const searchableText = [plan.title, plan.notes, ...(plan.tags ?? [])]
        .filter(Boolean)
        .join(' ')
        .toLocaleLowerCase();
      return count + searchableText.split(query).length - 1;
    }, 0);
  }, [searchQuery, searchResults]);

  const countableSearchResults = searchResults.filter((plan) => !plan.isSkipped);
  const searchCompletedCount = countableSearchResults.filter((plan) => plan.color === 'green').length;
  const searchCompletionRate = countableSearchResults.length === 0
    ? 0
    : Math.round((searchCompletedCount / countableSearchResults.length) * 100);

  React.useEffect(() => {
    const handleSearchShortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'f') {
        event.preventDefault();
        setIsSearchOpen(true);
      }
    };

    window.addEventListener('keydown', handleSearchShortcut);
    return () => window.removeEventListener('keydown', handleSearchShortcut);
  }, []);

  React.useEffect(() => {
    if (!isSearchOpen) return;
    const focusTimer = window.setTimeout(() => searchInputRef.current?.focus(), 50);
    return () => window.clearTimeout(focusTimer);
  }, [isSearchOpen]);

  // Cat auto-move: find empty schedule cells and teleport the cat there periodically
  React.useEffect(() => {
    if (isMobile || settingsState.catEnabled === false) return;

    let running = true;
    const moveCatToRandomEmptyCell = () => {
      try {
        const tds = Array.from(document.querySelectorAll('table tbody td')) as HTMLElement[];
        const empty = tds.filter(td => !td.classList.contains('sticky') && td.innerText.trim() === '');
        if (empty.length === 0) return;
        const choice = empty[Math.floor(Math.random() * empty.length)];
        const rect = choice.getBoundingClientRect();
        const left = rect.left + rect.width / 2 - 48; // center minus half cat
        const top = rect.top + rect.height / 2 - 48;
        setCatPosition({ left: Math.max(8, left), top: Math.max(8, top) });
      } catch (e) {
        // ignore
      }
    };

    const id = window.setInterval(() => { if (!running) return; moveCatToRandomEmptyCell(); }, 8000);
    // initial placement
    setTimeout(moveCatToRandomEmptyCell, 300);
    const onResize = () => { moveCatToRandomEmptyCell(); };
    window.addEventListener('resize', onResize);
    return () => { running = false; window.clearInterval(id); window.removeEventListener('resize', onResize); };
  }, [currentWeekPlans, isMobile, settingsState.catEnabled]);

  React.useEffect(() => {
    const timer = setTimeout(() => {
      const activeTab = document.getElementById('active-week-tab');
      const container = document.getElementById('week-tabs-container');
      if (activeTab && container) {
        const scrollPos = activeTab.offsetLeft - (container.offsetWidth / 2) + (activeTab.offsetWidth / 2);
        container.scrollTo({ left: scrollPos, behavior: 'smooth' });
      }
    }, 100);
    return () => clearTimeout(timer);
  }, [selectedWeekStart]);

  const handleUndo = React.useCallback(() => {
    const beforePlans = undoSnapshotRef.current;
    const afterPlans = undoAfterSnapshotRef.current;
    if (!beforePlans || !afterPlans) return;
    const currentPlans = plansRef.current;
    undoSnapshotRef.current = null;
    undoAfterSnapshotRef.current = null;
    const undoChanges = undoLatestPlanChanges(beforePlans, afterPlans, currentPlans, getDeviceId());

    setIsUndoSaving(true);
    isUndoingRef.current = true;
    plansRef.current = undoChanges.plans;
    React.startTransition(() => setPlans(undoChanges.plans));
    setCanUndo(false);
    if (undoHideTimerRef.current !== null) {
      window.clearTimeout(undoHideTimerRef.current);
      undoHideTimerRef.current = null;
    }
    isUndoingRef.current = false;
    toast.success(t('undoDone'));

    const persistUndo = () => {
      storage.savePlans(undoChanges.plans, activeUid, false);
      if (!activeUid) {
        setIsUndoSaving(false);
        return;
      }

      const currentPlansById = new Map<string, Plan>(currentPlans.map((plan) => [plan.id, plan]));

      if (!isOnline) {
        undoChanges.plansToSave.forEach(({ plan, basePlan }) => {
          enqueueSyncOperation(activeUid, 'update', plan, undefined, basePlan);
        });
        undoChanges.planIdsToDelete.forEach((id) => {
          const plan = currentPlansById.get(id);
          enqueueSyncOperation(activeUid, 'delete', plan, id);
        });
        storage.setPendingSync(activeUid, 'plans', true);
        setIsUndoSaving(false);
        return;
      }

      const syncUndoChanges = async () => {
        let hasSyncError = false;
        const operations = [
          ...undoChanges.plansToSave.map(({ plan, basePlan }) => ({ type: 'save' as const, plan, basePlan })),
          ...undoChanges.planIdsToDelete.map((id) => ({ type: 'delete' as const, id })),
        ];
        const queuedOperationIds = operations.map((operation) => {
          if (operation.type === 'save') {
            return enqueueSyncOperation(activeUid, 'update', operation.plan, undefined, operation.basePlan);
          }
          return enqueueSyncOperation(activeUid, 'delete', currentPlansById.get(operation.id), operation.id);
        });
        storage.setPendingSync(activeUid, 'plans', true);

        for (let index = 0; index < operations.length; index += 20) {
          const batch = operations.slice(index, index + 20);
          await Promise.all(batch.map(async (operation, batchIndex) => {
            try {
              if (operation.type === 'save') {
                await cloudStorage.savePlan(activeUid, operation.plan, operation.basePlan);
              } else {
                await cloudStorage.deletePlan(activeUid, operation.id);
              }
              recordSyncSuccess();
              clearQueuedOperation(
                activeUid,
                queuedOperationIds[index + batchIndex],
              );
            } catch (error) {
              hasSyncError = true;
              recordSyncError(error);
              if (operation.type === 'save') {
                enqueueSyncOperation(activeUid, 'update', operation.plan, undefined, operation.basePlan);
              } else {
                enqueueSyncOperation(activeUid, 'delete', currentPlansById.get(operation.id), operation.id);
              }
              console.warn('Undo cloud save failed, local change persisted:', error);
            }
          }));
        }

        storage.setPendingSync(activeUid, 'plans', hasSyncError || hasQueuedOperations(activeUid));
        setIsUndoSaving(false);
      };

      void syncUndoChanges();
    };

    persistUndo();
  }, [activeUid, isOnline, recordSyncError, recordSyncSuccess, t]);

  const handleUpdatePlan = React.useCallback(async (
    p: Partial<Plan> & Pick<Plan, 'id'>,
    options?: { suppressCompletionToast?: boolean; skipUndo?: boolean }
  ) => {
    if (!options?.skipUndo) captureUndoSnapshot();
    const oldPlan = plansRef.current.find(x => x.id === p.id);
    const isNewCompletion = Boolean(oldPlan && oldPlan.color !== 'green' && p.color === 'green');
    const isNewSkip = Boolean(oldPlan && !oldPlan.isSkipped && p.isSkipped === true);
    if (isNewSkip) {
      void cancelScheduledNotificationById(makeNotificationId({ ...oldPlan, ...p }));
    }

    let streakEncouragement: string | null = null;
    if (isNewCompletion) {
      void cancelScheduledNotificationById(makeNotificationId({ ...oldPlan, ...p }));
      void playNotificationSound(settingsRef.current.notificationSound);

      if (!options?.suppressCompletionToast && settingsRef.current.catEnabled === false) {
        const displayName = settingsRef.current.displayName.trim() || 'bạn';
        const motivators = [t('motivate1', { name: displayName }), t('motivate2', { name: displayName }), t('motivate3', { name: displayName }), t('motivate4', { name: displayName }), t('motivate5', { name: displayName })];
        const message = motivators[Math.floor(Math.random() * motivators.length)];
        toast.success(message, {
          icon: <Trophy className="w-4 h-4 text-yellow-500" />,
          duration: 3000
        });
      }
      setShowCelebration((trigger) => trigger + 1);

      const today = new Date();
      const todayKey = getLocalDateKey(today);
      const currentPlans = plansRef.current;
      const beforeStreak = calculateStreak(
        getCompletedDayKeys(currentPlans),
        today,
        settingsRef.current.streakDays
      );
      const completedDateKey = getPlanLocalDateKey(p.date);
      if (completedDateKey === todayKey) {
        const nextPlans = mergePlans(currentPlans, [{ ...oldPlan, ...p, color: 'green' }]);
        const afterStreak = calculateStreak(
          getCompletedDayKeys(nextPlans),
          today,
          settingsRef.current.streakDays
        );
        if (!beforeStreak.completedToday) {
          setStreakSplash(true);
        }
        if (afterStreak.current > beforeStreak.current) {
          streakEncouragement = [5, 7, 10, 30].includes(afterStreak.current)
            ? t('streakMilestoneEncouragement', {
                days: String(afterStreak.current),
                name: settingsRef.current.displayName.trim() || 'bạn',
              })
            : t('streakStartEncouragement', { name: settingsRef.current.displayName.trim() || 'bạn' });
        }
      }

      if (!activeUid && settingsRef.current.catEnabled !== false) {
        setSpeechBubble({
          id: `guest-login-${p.id}-${Date.now()}`,
          text: t('catLoginToSave'),
          status: 'complete',
          resumeNews: false,
          action: {
            label: t('login'),
            onClick: () => {
              setActiveSettingsTab('account');
              setIsSettingsOpen(true);
            },
          },
        });
      } else if (streakEncouragement) {
        showStreakSpeechBubble(streakEncouragement);
      } else {
        showSpeechBubbleText('complete', p.title || 'nhiệm vụ', p.id);
      }
    }

    const normalized = markPlanForSync({
      ...oldPlan,
      ...p,
      id: p.id,
      title: p.title ?? oldPlan?.title ?? '',
      date: p.date ?? oldPlan?.date ?? new Date().toISOString(),
      startHour: typeof p.startHour === 'number' ? p.startHour : oldPlan?.startHour ?? 0,
      duration: typeof p.duration === 'number' ? p.duration : oldPlan?.duration ?? 1,
      color: p.color ?? oldPlan?.color ?? 'yellow',
      cosmicStarAwardedAt: p.cosmicStarAwardedAt ?? oldPlan?.cosmicStarAwardedAt
        ?? (p.color === 'green' || oldPlan?.color === 'green' ? new Date().toISOString() : undefined),
      notes: 'notes' in p ? p.notes : oldPlan?.notes,
      applyMode: p.applyMode ?? oldPlan?.applyMode ?? 'none',
      applyDays: p.applyDays ?? oldPlan?.applyDays,
      applyWeekInterval: typeof p.applyWeekInterval === 'number' ? p.applyWeekInterval : oldPlan?.applyWeekInterval,
      applyWeekDays: p.applyWeekDays ?? oldPlan?.applyWeekDays,
      applyUntil: p.applyUntil ?? oldPlan?.applyUntil,
      reminderMinutes: typeof p.reminderMinutes === 'number' ? p.reminderMinutes : (oldPlan?.reminderMinutes ?? 0),
      createdAt: p.createdAt ?? oldPlan?.createdAt ?? new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      deviceId: p.deviceId || oldPlan?.deviceId || getDeviceId(),
      syncStatus: 'pending',
      version: (p.version ?? oldPlan?.version ?? 0) + 1,
    });

    const mergedPlans = mergePlans(plansRef.current, [normalized]);
    plansRef.current = mergedPlans;
    if (!options?.skipUndo) undoAfterSnapshotRef.current = mergedPlans;
    setPlans(mergedPlans);
    storage.savePlans(mergedPlans, activeUid, false);

    if (activeUid) {
      const queuedOperationId = enqueueSyncOperation(activeUid, 'update', normalized, undefined, oldPlan);
      storage.setPendingSync(activeUid, 'plans', true);
      if (isOnline) {
        try {
          const savedPlan = await cloudStorage.savePlan(activeUid, normalized, oldPlan);
          recordSyncSuccess();
          clearQueuedOperation(activeUid, queuedOperationId);
          const finalPlans = mergePlans(
            storage.getPlans(activeUid).filter((plan) => plan.id !== savedPlan.id),
            [savedPlan],
          );
          plansRef.current = finalPlans;
          setPlans(finalPlans);
          storage.savePlans(finalPlans, activeUid, false);
          storage.setPendingSync(activeUid, 'plans', hasQueuedOperations(activeUid));
        } catch (error) {
          storage.setPendingSync(activeUid, 'plans', true);
          recordSyncError(error);
          toast.error(t('syncError'));
          console.warn('Cloud save failed, local change persisted:', error);
        }
      }
    }
  }, [activeUid, captureUndoSnapshot, isOnline, makeNotificationId, recordSyncError, recordSyncSuccess, settingsState.notificationSound, t, showSpeechBubbleText, showStreakSpeechBubble]);

  React.useEffect(() => {
    if (authLoading || syncing) return;

    const grayExpiredPlans = () => {
      const now = new Date();
      plansRef.current.forEach((plan) => {
        if (plan.title.trim() && plan.color !== 'green' && plan.color !== 'gray'
          && isPlanPastEndGracePeriod(plan, now)) {
          void handleUpdatePlan({ ...plan, color: 'gray' }, { skipUndo: true });
        }
      });
    };

    grayExpiredPlans();
    const timer = window.setInterval(grayExpiredPlans, 60 * 1000);
    return () => window.clearInterval(timer);
  }, [authLoading, handleUpdatePlan, syncing]);

  const handleAddPlan = React.useCallback(async (p: Plan) => {
    captureUndoSnapshot();
    const normalized = markPlanForSync({
      ...p,
      id: p.id,
      cosmicStarAwardedAt: p.cosmicStarAwardedAt
        ?? (p.color === 'green' ? new Date().toISOString() : undefined),
      createdAt: p.createdAt ?? new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      deviceId: p.deviceId || getDeviceId(),
      syncStatus: 'pending',
      version: (p.version ?? 0) + 1,
    });

    const mergedPlans = mergePlans(plansRef.current, [normalized]);
    plansRef.current = mergedPlans;
    undoAfterSnapshotRef.current = mergedPlans;
    setPlans(mergedPlans);
    storage.savePlans(mergedPlans, activeUid, false);

    if (activeUid) {
      const queuedOperationId = enqueueSyncOperation(activeUid, 'create', normalized);
      storage.setPendingSync(activeUid, 'plans', true);
      if (isOnline) {
        try {
          const savedPlan = await cloudStorage.savePlan(activeUid, normalized);
          recordSyncSuccess();
          clearQueuedOperation(activeUid, queuedOperationId);
          const finalPlans = mergePlans(
            storage.getPlans(activeUid).filter((plan) => plan.id !== savedPlan.id),
            [savedPlan],
          );
          plansRef.current = finalPlans;
          setPlans(finalPlans);
          storage.savePlans(finalPlans, activeUid, false);
          storage.setPendingSync(activeUid, 'plans', hasQueuedOperations(activeUid));
        } catch (error) {
          storage.setPendingSync(activeUid, 'plans', true);
          recordSyncError(error);
          toast.error(t('syncError'));
          console.warn('Cloud save failed, local change persisted:', error);
        }
      }
    }
  }, [activeUid, captureUndoSnapshot, isOnline, recordSyncError, recordSyncSuccess, t]);

  const handleDeletePlan = React.useCallback(async (id: string) => {
    captureUndoSnapshot();
    const current = plansRef.current.find((x) => x.id === id);
    const nextPlans = plansRef.current.filter((x) => x.id !== id);
    plansRef.current = nextPlans;
    undoAfterSnapshotRef.current = nextPlans;
    setPlans(nextPlans);
    storage.savePlans(nextPlans, activeUid, false);

    if (activeUid) {
      const queuedOperationId = enqueueSyncOperation(activeUid, 'delete', current, id);
      storage.setPendingSync(activeUid, 'plans', true);
      if (isOnline) {
        try {
          await cloudStorage.deletePlan(activeUid, id);
          recordSyncSuccess();
          clearQueuedOperation(activeUid, queuedOperationId);
          storage.setPendingSync(activeUid, 'plans', hasQueuedOperations(activeUid));
          storage.clearSyncedDeletedPlans(activeUid, true);
        } catch (error) {
          storage.setPendingSync(activeUid, 'plans', true);
          recordSyncError(error);
          toast.error(t('syncError'));
          console.warn('Cloud delete failed, local change persisted:', error);
        }
      }
    }

    void cancelScheduledNotificationById(id);
  }, [activeUid, captureUndoSnapshot, isOnline, recordSyncError, recordSyncSuccess, t]);

  const handleCreateShare = React.useCallback(async (
    startWeek: Date,
    endWeek: Date,
    sourcePlans: Plan[],
    scheduleViewMode: 'hourly' | 'professional',
  ) => {
    if (!activeUid) throw new Error('Bạn cần đăng nhập để chia sẻ lịch.');
    const startKey = format(startWeek, 'yyyy-MM-dd');
    const endKey = format(endWeek, 'yyyy-MM-dd');
    const selectedPlans = sourcePlans.filter((plan) => {
      const date = new Date(plan.date);
      return date >= startWeek && date < addWeeks(endWeek, 1);
    });
    const shareId = await createSharedSchedule({
      ownerUid: activeUid,
      ownerLabel: user?.displayName
        || user?.email
        || auth.currentUser?.displayName
        || auth.currentUser?.email
        || auth.currentUser?.providerData.find((provider) => provider.email)?.email
        || 'Google account',
      startWeek: startKey,
      endWeek: endKey,
      plans: selectedPlans,
      startHour: settingsState.startHour,
      endHour: settingsState.endHour,
      scheduleViewMode,
      language: settingsState.language,
      createdAt: new Date().toISOString(),
      expiresAt: Timestamp.fromMillis(Date.now() + (24 * 60 * 60 * 1000)),
    });
    return { id: shareId, url: `${window.location.origin}/?share=${encodeURIComponent(shareId)}` };
  }, [activeUid, settingsState.endHour, settingsState.language, settingsState.startHour, user]);

  const handleCancelShare = React.useCallback(async (shareId: string) => {
    await deleteSharedSchedule(shareId);
  }, []);

  const handlePlanTurnGreen = React.useCallback((p: Plan) => {
    setCatMoodOverride('celebrating');
    playNotificationSound(settingsState.notificationSound);
    if (settingsState.catEnabled !== false) {
      playMeow();
    }
    window.setTimeout(() => setCatMoodOverride(null), 3000);
  }, [settingsState.catEnabled, settingsState.notificationSound]);

  const countableWeekPlans = currentWeekPlans.filter((plan) => !plan.isSkipped);
  const totalPlansCount = countableWeekPlans.length;
  const completedPlansCount = countableWeekPlans.filter((plan) => plan.color === 'green').length;
  const planStarCount = React.useMemo(() => countUnlockedStars(plans), [plans]);
  const cosmicStarCount = Math.min(999_999, Math.max(settingsState.cosmicStarsEarned ?? 0, planStarCount));
  const catLevel = getCatLevel(cosmicStarCount);
  const catLevelProgress = getCatLevelProgress(cosmicStarCount);
  const catLevelExperience = getCatLevelProgressDetails(cosmicStarCount);
  const earnedLevelStars = Array.from({ length: catLevel }, (_, index) => getLevelStar(catLevel - index));
  const weeklyProgressPercent = totalPlansCount > 0
    ? Math.round((completedPlansCount / totalPlansCount) * 100)
    : 0;
  const completedStreakDays = React.useMemo(() => getCompletedDayKeys(plans), [plans]);
  const streakStats = React.useMemo(
    () => calculateStreak(completedStreakDays, new Date(`${streakTodayKey}T12:00:00`), settingsState.streakDays),
    [completedStreakDays, settingsState.streakDays, streakTodayKey]
  );

  React.useEffect(() => {
    if (authLoading || syncing) return;

    if (lastObservedCatLevelUidRef.current !== activeUid) {
      lastObservedCatLevelUidRef.current = activeUid;
      lastObservedCatLevelRef.current = catLevel;
      return;
    }

    const previousLevel = lastObservedCatLevelRef.current;
    lastObservedCatLevelRef.current = catLevel;
    if (previousLevel === null || catLevel <= previousLevel) return;

    const levelStar = getLevelStar(catLevel);
    if (settingsState.catEnabled === false) return;

    setCatMoodOverride('celebrating');
    playMeow();
    void playStarSparkleSound();
    window.setTimeout(() => setCatMoodOverride(null), 3000);
    const name = settingsState.displayName.trim() || (settingsState.language === 'vi' ? 'bạn' : 'there');
    const isVietnamese = settingsState.language === 'vi';
    setSpeechBubble({
      id: `level-star-${catLevel}-${Date.now()}`,
      text: isVietnamese
        ? `${name} ơi, chúc mừng bạn lên level ${catLevel} và nhận được ${levelStar.name}! Hãy vào vũ trụ để xem thành quả nhé.`
        : `Congratulations, ${name}! You reached level ${catLevel} and earned the ${levelStar.nameEn}. Visit the universe to see it!`,
      status: 'complete',
      resumeNews: false,
      action: {
        label: isVietnamese ? 'Vào vũ trụ' : 'Open universe',
        onClick: () => setIsCosmicOpen(true),
      },
    });
  }, [activeUid, authLoading, catLevel, settingsState.catEnabled, settingsState.displayName, settingsState.language, syncing]);

  React.useEffect(() => {
    if (authLoading || syncing) return;
    const storedStars = settingsState.cosmicStarsEarned ?? 0;
    if (planStarCount > storedStars) {
      handleUpdateSettings({ cosmicStarsEarned: planStarCount });
    }
  }, [authLoading, handleUpdateSettings, planStarCount, settingsState.cosmicStarsEarned, syncing]);

  React.useEffect(() => {
    const timer = window.setInterval(() => {
      setStreakTodayKey(getLocalDateKey(new Date()));
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  React.useEffect(() => {
    if (authLoading || syncing) return;

    const savedDays = settingsState.streakDays ?? [];
    const daysChanged = savedDays.length !== streakStats.completedDayKeys.length
      || savedDays.some((day, index) => day !== streakStats.completedDayKeys[index]);
    if (daysChanged || streakStats.best !== settingsState.streakBest) {
      handleUpdateSettings({
        streakBest: streakStats.best,
        streakDays: streakStats.completedDayKeys,
      });
    }
  }, [authLoading, handleUpdateSettings, settingsState.streakBest, settingsState.streakDays, streakStats.best, streakStats.completedDayKeys, syncing]);

  React.useEffect(() => {
    const previous = previousStreakSnapshotRef.current;
    if (previous && previous.dateKey !== streakTodayKey
      && previous.current > 0
      && streakStats.current === 0) {
      showStreakSpeechBubble(t('streakLostEncouragement', { name: settingsRef.current.displayName.trim() || 'bạn' }));
    }
    previousStreakSnapshotRef.current = { dateKey: streakTodayKey, current: streakStats.current };
  }, [showStreakSpeechBubble, streakStats.current, streakTodayKey, t]);

  const weekTabs = React.useMemo(() => {
    const today = startOfWeek(new Date(), { weekStartsOn: 1 });
    return Array.from({ length: 21 }, (_, i) => addWeeks(today, i - 10));
  }, []);

  // Determine cat mood based on current state
  const getCatMood = React.useCallback((): CatMood => {
    if (pomodoroRunning) {
      if (pomodoroMode === 'work') return 'gym';
      if (pomodoroMode === 'short') return 'shortBreak';
      if (pomodoroMode === 'long') return 'longBreak';
    }
    
    if (isSettingsOpen) return 'work';
    if (isSummaryOpen) return 'celebrating';
    
    if (completedPlansCount === totalPlansCount && totalPlansCount > 0) {
      return 'celebrating';
    }
    
    if (completedPlansCount > totalPlansCount * 0.7 && totalPlansCount > 0) {
      return 'happy';
    }
    
    if (completedPlansCount === 0 && totalPlansCount > 0) {
      return 'tired';
    }
    
    return 'idle';
  }, [pomodoroRunning, pomodoroMode, isSettingsOpen, isSummaryOpen, completedPlansCount, totalPlansCount]);

  const catMood = getCatMood();

  // Test hook: expose a global helper to open Settings from integration tests
  React.useEffect(() => {
    try {
      // eslint-disable-next-line @typescript-eslint/ban-ts-comment
      // @ts-ignore
      if (typeof window !== 'undefined') window.__openSettings = () => handleSettingsOpenChange(true);
    } catch (e) {
      // ignore
    }
    return () => {
      try {
        // eslint-disable-next-line @typescript-eslint/ban-ts-comment
        // @ts-ignore
        if (typeof window !== 'undefined' && window.__openSettings) delete window.__openSettings;
      } catch (e) {}
    };
  }, [handleSettingsOpenChange]);

  // Keep background opacity on its own layer so it does not fade app content.
  const getBackgroundStyle = React.useCallback((): React.CSSProperties => {
    if (!settingsState.backgroundConfig) {
      return {};
    }

    const { type, value } = settingsState.backgroundConfig;

    if (type === 'color') {
      return { backgroundColor: value };
    } else if (type === 'gradient') {
      return { background: value };
    } else if (type === 'image') {
      return {
        backgroundImage: `url(${value})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundRepeat: 'no-repeat',
      };
    }

    return {};
  }, [settingsState.backgroundConfig]);

  // Keyboard and touch navigation for week switching
  React.useEffect(() => {
    let touchStartX = 0;
    let scrollContainerStartX = 0;
    let touchStartedInPopup = false;
    const hasOpenPopup = isSettingsOpen || isSearchOpen || isSummaryOpen || isPomodoroOpen || gymRestOpen
      || isCalendarOpen;
    
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        const target = e.target as HTMLElement | null;
        const isEditingText = target?.matches('input, textarea, [contenteditable="true"]');
        if (!isEditingText) {
          e.preventDefault();
          handleUndo();
        }
        return;
      }

      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        const target = e.target as HTMLElement | null;
        const isInteractiveTarget = target?.closest(
          'input, textarea, select, button, [contenteditable="true"], [role="dialog"], [data-slot="dialog-content"], [data-slot="popover-content"], [data-slot="dropdown-menu-content"], [data-slot="select-content"]'
        );
        const hasMountedPopup = Boolean(document.querySelector(
          '[data-slot="dialog-content"], [data-slot="popover-content"], [data-slot="dropdown-menu-content"], [data-slot="select-content"]'
        ));
        const mainScrollContainer = document.getElementById('main-scroll-container');
        if (isInteractiveTarget || hasOpenPopup || hasMountedPopup || !mainScrollContainer) return;

        const scheduleRow = document.querySelector<HTMLElement>(
          '#schedule-scroll-container tbody tr[data-schedule-hour]'
        );
        const rowHeight = scheduleRow?.getBoundingClientRect().height || 48;
        e.preventDefault();
        mainScrollContainer.scrollBy({
          top: (e.key === 'ArrowDown' ? 1 : -1) * rowHeight,
          behavior: 'smooth',
        });
        return;
      }

      const hasMountedPopup = Boolean(document.querySelector(
        '[data-slot="dialog-content"], [data-slot="popover-content"], [data-slot="dropdown-menu-content"], [data-slot="select-content"]'
      ));
      if (hasOpenPopup || hasMountedPopup) return;

      // Left arrow = previous week, Right arrow = next week
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setSelectedWeekStart((weekStart) => subWeeks(weekStart, 1));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setSelectedWeekStart((weekStart) => addWeeks(weekStart, 1));
      }
    };

    const handleTouchStart = (e: TouchEvent) => {
      if (document.body.dataset.taskDragging === 'true') {
        touchStartedInPopup = true;
        return;
      }

      const target = e.target as Element | null;
      const hasMountedPopup = Boolean(document.querySelector(
        '[data-slot="dialog-content"], [data-slot="popover-content"], [data-slot="dropdown-menu-content"], [data-slot="select-content"]'
      ));
      touchStartedInPopup = hasOpenPopup || hasMountedPopup || Boolean(target?.closest(
        '[role="dialog"], [data-slot="dialog-content"], [data-slot="popover-content"], [data-slot="dropdown-menu-content"], button, input, textarea, select, [contenteditable="true"]'
      ));
      touchStartX = e.touches[0].clientX;
      const scrollContainer = document.getElementById('schedule-scroll-container');
      scrollContainerStartX = scrollContainer?.scrollLeft ?? 0;
    };

    const handleTouchEnd = (e: TouchEvent) => {
      if (document.body.dataset.taskDragging === 'true') {
        touchStartedInPopup = false;
        return;
      }

      if (touchStartedInPopup) {
        touchStartedInPopup = false;
        return;
      }
      const touchEndX = e.changedTouches[0].clientX;
      const diff = touchStartX - touchEndX;
      const threshold = 50;

      if (Math.abs(diff) <= threshold) {
        return;
      }

      const scrollContainer = document.getElementById('schedule-scroll-container');
      if (!scrollContainer) {
        return;
      }

      const maxScroll = Math.max(0, scrollContainer.scrollWidth - scrollContainer.clientWidth);
      const atLeftEdge = scrollContainer.scrollLeft <= 8;
      const atRightEdge = scrollContainer.scrollLeft >= maxScroll - 8;

      if (diff > 0) {
        // Swipe left = next week; only when already at the right edge of the table
        if (atRightEdge) {
          setSelectedWeekStart((weekStart) => addWeeks(weekStart, 1));
        }
      } else {
        // Swipe right = previous week; only when already at the left edge of the table
        if (atLeftEdge) {
          setSelectedWeekStart((weekStart) => subWeeks(weekStart, 1));
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('touchstart', handleTouchStart);
    document.addEventListener('touchend', handleTouchEnd);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('touchstart', handleTouchStart);
      document.removeEventListener('touchend', handleTouchEnd);
    };
  }, [gymRestOpen, handleUndo, isCalendarOpen, isPomodoroOpen, isSearchOpen, isSettingsOpen, isSummaryOpen, selectedWeekStart]);

  const visibleBoardOpacity = Number.isFinite(settingsState.boardOpacity)
    ? Math.min(1, Math.max(0, settingsState.boardOpacity))
    : 1;
  const boardSurfaceColor = `color-mix(in srgb, var(--card) ${Math.max(2, visibleBoardOpacity * 100)}%, transparent)`;
  const noteSurfaceColor = settingsState.theme === 'dark' ? 'var(--card)' : '#f5f5f5';
  const isCurrentWeek = isSameWeek(selectedWeekStart, new Date(), { weekStartsOn: 1 });
  const handleSelectSummaryWeek = React.useCallback((weekStart: Date) => {
    setSelectedWeekStart(weekStart);
    setIsSummaryOpen(false);
  }, []);
  const weekSummaryContent = (
    <div className="w-fit rounded-xl border border-border bg-card px-3 py-2 shadow-sm">
      <div className="flex items-center justify-between gap-1">
        <motion.button
          type="button"
          className="flex min-w-0 cursor-pointer items-baseline gap-2 rounded-lg px-2 py-1 text-left transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          onClick={() => setIsSummaryOpen(true)}
          whileTap={{ scale: 0.96, y: 1 }}
          transition={{ type: 'spring', stiffness: 500, damping: 24 }}
          aria-label={`${t('weekOf')} ${getISOWeek(selectedWeekStart)}, ${t('yearLabel', { year: String(getISOWeekYear(selectedWeekStart)) })}`}
        >
          <span className="whitespace-nowrap text-2xl font-black">{t('weekOf')} {getISOWeek(selectedWeekStart)}</span>
          <span className="whitespace-nowrap text-xs font-semibold text-muted-foreground">{t('yearLabel', { year: String(getISOWeekYear(selectedWeekStart)) })}</span>
        </motion.button>
        {isMobile && (
          <button
            type="button"
            onClick={() => setIsLeaderboardOpen((open) => !open)}
            className={cn(
              "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-background text-foreground transition-colors hover:bg-muted",
              isLeaderboardOpen && "border-yellow-500/60 bg-yellow-500/10"
            )}
            title={t('leaderboardTitle')}
            aria-label={t('leaderboardTitle')}
            aria-expanded={isLeaderboardOpen}
          >
            <Trophy className="h-4 w-4 text-yellow-500" />
          </button>
        )}
      </div>
      <div className="flex min-w-0 items-center justify-between gap-1">
        <p className="whitespace-nowrap text-sm text-muted-foreground">
          {format(selectedWeekStart, 'd MMMM', { locale: settingsState.language === 'vi' ? vi : enUS })} - {format(subDays(addWeeks(selectedWeekStart, 1), 1), 'd MMMM', { locale: settingsState.language === 'vi' ? vi : enUS })}
        </p>
        <Popover>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="subtle-hover-border h-7 shrink-0 gap-1 px-1 text-xs"
              aria-label={`${t('streakLabel')}: ${streakStats.current} ${t('streakDays')}`}
              title={`${t('streakLabel')}: ${streakStats.current} ${t('streakDays')}`}
              onClick={() => {
                if (!streakStats.completedToday) {
                  showStreakSpeechBubble(t('streakRiskEncouragement', { name: settingsRef.current.displayName.trim() || 'bạn' }));
                }
              }}
            >
              <span className={cn("text-sm", !streakStats.completedToday && "grayscale opacity-50")}>🔥</span>
              <span>{t('streakLabel')}: {streakStats.current} {t('streakDays')}</span>
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start" className="space-y-2">
            <button
              type="button"
              className="w-full rounded-md border border-border bg-background px-3 py-2 text-left font-semibold shadow-sm transition-shadow hover:bg-muted/50 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              onClick={() => setStreakSplash(true)}
            >
              {t('streakCurrent')}: {streakStats.current} {t('streakDays')}
            </button>
            <p className="text-muted-foreground">{t('streakBest')}: {streakStats.best} {t('streakDays')}</p>
          </PopoverContent>
        </Popover>
      </div>
    </div>
  );
  return (
    <div 
      className={cn(
        "h-screen flex flex-col transition-colors duration-300 overflow-hidden relative",
        settingsState.theme === 'dark' && "dark",
        "bg-background text-foreground",
        "font-vietnamese"
      )}
    >
      <div ref={youtubeContainerRef} className="hidden" />
      {!isCurrentWeek && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setSelectedWeekStart(startOfWeek(new Date(), { weekStartsOn: 1 }))}
          className="fixed bottom-28 left-4 z-[60] h-11 rounded-full border-border bg-card/95 px-4 shadow-lg backdrop-blur"
        >
          {t('currentWeek')}
        </Button>
      )}
      <Button
        type="button"
        variant="outline"
        size="sm"
        aria-label={t('undo')}
        title={`${t('undo')} (Ctrl+Z)`}
        disabled={!canUndo}
        onClick={handleUndo}
        className={cn(
          "fixed bottom-16 left-4 z-[60] h-11 rounded-full border-border bg-card/95 px-3 shadow-lg backdrop-blur disabled:opacity-40",
          isUndoSaving
            ? "hidden"
            : !canUndo && "hidden md:inline-flex"
        )}
      >
        <Undo2 className="h-5 w-5" />
        <span>{t('undo')}</span>
      </Button>
      {isUndoSaving && (
        <div className="fixed bottom-16 left-4 z-[59] flex min-h-11 items-center gap-2 rounded-full border border-border bg-card/95 px-3 pl-4 text-xs text-muted-foreground shadow-lg backdrop-blur">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
          <span>
            {undoSavingSeconds >= 5 ? t('undoSavingLong') : t('undoSaving')}
            {` (${undoSavingSeconds}s)`}
          </span>
        </div>
      )}
      {settingsState.backgroundConfig && (
        <div
          className="absolute inset-0 z-0 bg-background/40 dark:bg-background/60 pointer-events-none"
          style={{
            ...getBackgroundStyle(),
            opacity: Number.isFinite(settingsState.backgroundConfig.opacity)
              ? settingsState.backgroundConfig.opacity
              : 1,
          }}
        />
      )}

      <header className="border-b sticky top-0 z-50 bg-background/95 dark:bg-background/95 backdrop-blur border-border relative">
        <div className="container mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
             <Logo className="w-8 h-8" onClick={async () => { await playLogoClick(); }} />
             <h1 className="text-lg font-black">{t('appName')}</h1>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2">
             <Button
               variant="ghost"
               size="icon"
               className="subtle-hover-border h-9 w-9 shrink-0"
               onClick={() => { void handleToggleNotifications(!settingsState.notificationsEnabled); }}
               title={settingsState.notificationsEnabled ? 'Tắt nhắc nhở thông minh' : 'Bật nhắc nhở thông minh'}
               aria-label={settingsState.notificationsEnabled ? 'Disable smart reminders' : 'Enable smart reminders'}
             >
               {settingsState.notificationsEnabled ? <Bell className="w-4 h-4 text-[#107C41]" /> : <BellOff className="w-4 h-4" />}
             </Button>
             <Button
               variant="ghost"
               size="icon"
               className={cn("subtle-hover-border h-9 w-9 shrink-0", isSearchOpen && "text-blue-600")}
               onClick={() => setIsSearchOpen(true)}
               title={t('searchTasks')}
               aria-label={t('searchTasks')}
             >
               <Search className={cn("w-4 h-4 transition-colors", isSearchOpen && "text-blue-600")} />
             </Button>
             <Button
               variant="ghost"
               size="icon"
               className={cn("subtle-hover-border h-9 w-9 shrink-0", isQuizOpen && "text-emerald-600")}
               onClick={() => setIsQuizOpen(true)}
               title={settingsState.language === 'vi' ? 'Đố vui thế giới' : 'World quiz'}
               aria-label={settingsState.language === 'vi' ? 'Mở trò chơi đố vui' : 'Open world quiz'}
             >
               <Gamepad2 className="h-4 w-4" />
             </Button>
             <Popover open={isMusicPopoverOpen} onOpenChange={setIsMusicPopoverOpen}>
               <PopoverTrigger asChild>
                 <Button variant="ghost" size="icon" className={cn("subtle-hover-border h-9 w-9 shrink-0", (isMusicPopoverOpen || (pomodoroRunning && isMusicPlaying)) && "text-red-500")} title={t('music')} aria-label={t('music')}>
                    <Music className={cn("w-4 h-4 transition-all", (isMusicPopoverOpen || (pomodoroRunning && isMusicPlaying)) && "text-red-500", isMusicPlaying && "animate-spin-slow")} />
                 </Button>
               </PopoverTrigger>
               <PopoverContent className="w-80 p-4" align="end">
                 <div className="space-y-4">
                   <div className="flex items-center justify-between">
                     <h3 className="font-bold text-sm uppercase tracking-wider">{t('music')}</h3>
                     <span className="text-[10px] text-muted-foreground">{t('playlist')}</span>
                   </div>

                   <div className="flex items-center gap-2">
                     <Button variant="outline" size="icon" className="h-9 w-9" onClick={playPreviousTrack}>
                       <RotateCcw className="w-4 h-4 rotate-180" />
                     </Button>
                     <Button variant="secondary" size="icon" className="h-10 w-10" onClick={toggleMusic}>
                       {isMusicPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                     </Button>
                     <Button variant="outline" size="icon" className="h-9 w-9" onClick={playNextTrack}>
                       <RotateCcw className="w-4 h-4" />
                     </Button>
                   </div>

                   <div className="space-y-2">
                     <div className="flex items-center justify-between">
                       <span className="text-xs font-semibold">{t('playbackMode')}</span>
                       <Select value={musicPlaybackMode} onValueChange={(value: MusicPlaybackMode) => {
                         setMusicPlaybackMode(value);
                         if (selectedMusicId) {
                           persistMusicState(selectedMusicId, value, isMusicPlaying);
                         }
                         handleUpdateSettings({ musicPlaybackMode: value });
                       }}>
                         <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
                         <SelectContent>
                           <SelectItem value="play_once">{t('playOnce')}</SelectItem>
                           <SelectItem value="loop_one">{t('loopOne')}</SelectItem>
                           <SelectItem value="loop_all">{t('loopAll')}</SelectItem>
                           <SelectItem value="shuffle">{t('shuffle')}</SelectItem>
                         </SelectContent>
                       </Select>
                     </div>

                     <div className="space-y-1">
                       <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                         <span>{t('sound')}</span>
                         <span>{Math.round((settingsState.musicVolume ?? 0.3) * 100)}%</span>
                       </div>
                       <Slider
                         value={[settingsState.musicVolume ?? 0.3]}
                         onValueChange={handleMusicVolumeChange}
                         min={0}
                         max={1}
                         step={0.01}
                       />
                     </div>
                   </div>

                   <div className="max-h-44 overflow-auto rounded-xl border border-border p-2 space-y-1">
                     {playlistTracks.map((track) => (
                       <button
                         key={track.id}
                         className={cn(
                           'flex w-full items-center justify-between rounded-lg px-2 py-2 text-left text-xs transition-colors',
                           selectedMusicId === track.id ? 'bg-secondary text-secondary-foreground' : 'hover:bg-muted'
                         )}
                         onClick={() => {
                           handleUpdateSettings({ musicEnabled: true, musicTrackId: track.id });
                           void playTrack(track.id, true, true);
                         }}
                       >
                         <span className="truncate pr-2">{track.name}</span>
                         <span className="text-[10px] text-muted-foreground">{track.isCustom ? '★' : '•'}</span>
                       </button>
                     ))}
                   </div>

                   <div className="space-y-2 rounded-xl border border-dashed border-border p-3 text-[11px]">
                     <div className="flex items-center justify-between text-xs font-semibold">
                       <span>{t('customMusic')}</span>
                     </div>
                     <div className="flex items-center gap-2">
                       <Input value={musicInputUrl} onChange={(event) => setMusicInputUrl(event.target.value)} placeholder={t('enterMusicUrl')} className="h-8 text-[11px]" />
                       <Button variant="outline" size="sm" className="h-8" onClick={handleAddMusicUrl} disabled={isMusicLoading}>
                         {t('addMusicUrl')}
                       </Button>
                     </div>
                     <p className="text-[10px] text-muted-foreground">{t('customTrackHint')}</p>
                     {musicError ? <p className="text-[10px] text-red-500">{musicError}</p> : null}
                   </div>

                   <div className="flex items-center justify-between">
                     <span className="text-[10px] text-muted-foreground">{selectedMusicId ? t('musicTrack') : t('noCustomTracks')}</span>
                     {selectedMusicId && (
                       <Button variant="ghost" size="sm" className="h-7 px-2 text-[10px]" onClick={() => playTrack(null, false)}>
                         {t('removeMusic')}
                       </Button>
                     )}
                   </div>
                 </div>
               </PopoverContent>
             </Popover>

             <Button variant="ghost" size="icon" className={cn("subtle-hover-border h-9 w-9 shrink-0", gymRestOpen && "text-[#FF6B00]")} onClick={() => {
                // Toggle gym panel: second press closes it
                if (gymRestOpen) {
                  setGymRestOpen(false);
                  setCatMoodOverride(null);
                  return;
                }
                if (!settingsState.gymRestEnabled) {
                  handleUpdateSettings({ gymRestEnabled: true });
                }
                setGymRestOpen(true);
                // set cat to gym mood briefly
                setCatMoodOverride('gym');
                setTimeout(() => setCatMoodOverride(null), 5000);
              }}>
                <Dumbbell className={cn("w-4 h-4 transition-colors", gymRestOpen && "text-[#FF6B00]")} />
             </Button>
             <Button variant="ghost" size="icon" className={cn("subtle-hover-border h-9 w-9 shrink-0", isSettingsOpen && "text-yellow-500")} onClick={() => {
                handleSettingsOpenChange(true);
              }}>
                <Settings className={cn("w-4 h-4 transition-colors", isSettingsOpen && "text-yellow-500")} />
             </Button>
          </div>
        </div>
      </header>

      <main className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain scroll-auto px-4 pb-4 pt-0 md:px-8 md:pb-8 md:pt-0 relative z-10 [-webkit-overflow-scrolling:touch]" id="main-scroll-container">
        <div className="container mx-auto max-w-7xl">
           <div className="mb-2 flex items-start py-1">
             {weekSummaryContent}
           </div>
           <div className="bg-transparent dark:border-white/10 rounded-none border shadow-xl">
             <AnimatePresence mode="sync">
               <motion.div
                 key={format(selectedWeekStart, 'yyyy-MM-dd')}
                 initial={actualWeekTransitionEffect === 'slide'
                   ? { opacity: 0, x: weekTransitionDirection === 'forward' ? 40 : -40 }
                   : actualWeekTransitionEffect === 'fade'
                     ? { opacity: 0 }
                     : { opacity: 1, x: 0 }
                 }
                 animate={{ opacity: 1, x: 0 }}
                 exit={actualWeekTransitionEffect === 'slide'
                   ? { opacity: 0, x: weekTransitionDirection === 'forward' ? -40 : 40 }
                   : actualWeekTransitionEffect === 'fade'
                     ? { opacity: 0 }
                     : { opacity: 1, x: 0 }
                 }
                 transition={{ type: 'spring', stiffness: 260, damping: 28 }}
                 className="overflow-x-clip"
               >
                 <ScheduleGrid 
                    currentWeekStart={selectedWeekStart}
                    plans={isSearchOpen && searchQuery.trim() ? searchResults : currentWeekPlans}
                    allPlans={plans}
                    onAddPlan={handleAddPlan}
                    onUpdatePlan={handleUpdatePlan}
                    onDeletePlan={handleDeletePlan}
                    onPlanTurnGreen={handlePlanTurnGreen}
                    language={settingsState.language}
                    theme={settingsState.theme}
                    startHour={settingsState.startHour}
                    endHour={settingsState.endHour}
                    boardOpacity={Number.isFinite(settingsState.boardOpacity) ? settingsState.boardOpacity : 1}
                    showLunarCalendar={settingsState.showLunarCalendar ?? true}
                    quickEditEnabled={isMobile && quickTaskEditEnabled}
                    sharedLinks={sharedLinks}
                    onCreateShare={handleCreateShare}
                    onCancelShare={handleCancelShare}
                 />
                 <div className="p-4 border-t" style={{ backgroundColor: noteSurfaceColor }}>
               <Label className="text-[10px] font-bold uppercase mb-2 block opacity-50">{t('weekNote')}</Label>
               <WeekNoteEditor 
                  weekStart={selectedWeekStart}
                  initialNote={weekMetas[format(selectedWeekStart, 'yyyy-MM-dd')]?.note || ''}
                  theme={settingsState.theme}
                  placeholder={t('weekNotePlaceholder')}
                  surfaceColor={noteSurfaceColor}
                  btnSaveText={t('saveNote')}
                  btnSavedText={t('saved')}
                  onSave={(note) => {
                    const key = format(selectedWeekStart, 'yyyy-MM-dd');
                    const updated = { ...weekMetas, [key]: { ...weekMetas[key], note } };
                    setWeekMetas(updated);
                    storage.saveWeekMeta(key, { note }, user?.uid);
                    queueWeekMetaCloudSave(key, { note }, true);
                  }}
               />
             </div>

             {/* Copyright Footer - inside the card */}
             <div className="border-t p-3 text-center" style={{ backgroundColor: noteSurfaceColor }}>
               <p className="text-xs text-muted-foreground">{t('inspiredBy')}</p>
             </div>
           </motion.div>
         </AnimatePresence>
           </div>

           <div className="mt-8 rounded-xl border border-border bg-card p-6 text-foreground">
              <div className="flex items-center justify-between gap-4">
                 <div>
                    <h3 className="font-bold">{t('weeklyProgress')}</h3>
                    <p className="text-sm text-muted-foreground">{completedPlansCount}/{totalPlansCount} {t('tasksCompleted')}</p>
                 </div>
                 <div className="flex items-center gap-2 text-[#107C41]">
                    <span className="text-sm font-bold">{weeklyProgressPercent}%</span>
                    <CheckCircle2 className="h-8 w-8" aria-hidden="true" />
                 </div>
              </div>
              <div
                 className="mt-4 h-3 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700"
                 role="progressbar"
                 aria-label={t('weeklyProgress')}
                 aria-valuemin={0}
                 aria-valuemax={100}
                 aria-valuenow={weeklyProgressPercent}
              >
                 <div
                    className="h-full rounded-full bg-[#107C41] transition-[width] duration-500"
                    style={{ width: `${weeklyProgressPercent}%` }}
                 />
              </div>
           </div>

        </div>
      </main>

      <Dialog open={isLeaderboardOpen} onOpenChange={setIsLeaderboardOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Trophy className="h-5 w-5 text-yellow-500" />
              {t('leaderboardTitle')}
            </DialogTitle>
            <DialogDescription>{t('leaderboardDescription', { periodStarting: leaderboardPeriodStarting })}</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-3 gap-2" role="tablist" aria-label={t('leaderboardTitle')}>
            {LEADERBOARD_PERIODS.map((period) => (
              <button
                key={period}
                type="button"
                role="tab"
                aria-selected={leaderboardPeriod === period}
                onClick={() => setLeaderboardPeriod(period)}
                className={cn(
                  "rounded-md border px-3 py-2 text-sm font-semibold transition-colors",
                  leaderboardPeriod === period
                    ? "border-[#107C41] bg-[#107C41] text-white"
                    : "border-border bg-background text-muted-foreground hover:bg-muted"
                )}
              >
                {t(period === 'week' ? 'leaderboardWeek' : period === 'month' ? 'leaderboardMonth' : 'leaderboardYear')}
              </button>
            ))}
          </div>
          <div className="h-[260px] overflow-hidden">
            {leaderboardError ? (
              <div className="flex h-full items-center justify-center rounded-lg bg-muted px-3 py-4 text-sm text-muted-foreground">
                {t(leaderboardError === 'index'
                  ? 'leaderboardIndexRequired'
                  : leaderboardError === 'permission'
                    ? 'leaderboardRulesRequired'
                    : 'leaderboardUnavailable')}
              </div>
            ) : isLeaderboardLoading ? (
              <div className="flex h-full items-center justify-center rounded-lg bg-muted px-3 py-4 text-sm text-muted-foreground">
                {t('leaderboardLoading')}
              </div>
            ) : rankedLeaderboardEntries.length === 0 ? (
              <div className="flex h-full items-center justify-center rounded-lg bg-muted px-3 py-4 text-sm text-muted-foreground">
                {user ? t('leaderboardNoEntries') : t('leaderboardSignIn')}
              </div>
            ) : (
              <ol className="space-y-2">
                {rankedLeaderboardEntries.slice(0, 5).map((entry) => (
                  <li
                    key={entry.uid}
                    className={cn(
                      "flex h-11 items-center justify-between gap-3 rounded-lg border border-border px-3",
                      entry.uid === user?.uid && "border-[#107C41]/50 bg-[#107C41]/5"
                    )}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="w-7 shrink-0 text-center text-sm font-bold text-muted-foreground">#{entry.rank}</span>
                      <span className="truncate text-sm font-semibold">{entry.name}</span>
                    </div>
                    <span className="shrink-0 text-sm font-bold text-[#107C41]">
                      {entry.completionRate}% <span className="font-normal text-muted-foreground">({entry.completed}/{entry.total})</span>
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <footer className="p-2 border-t sticky bottom-0 z-50 bg-background/95 border-border backdrop-blur relative">
         <div className="container mx-auto flex items-center gap-2">
            <Button variant="ghost" size="icon" onClick={() => setSelectedWeekStart((weekStart) => subWeeks(weekStart, 1))}><ChevronLeft className="w-4 h-4"/></Button>
            <div className="flex-1 overflow-x-auto flex gap-1 scroll-smooth" id="week-tabs-container">
              {weekTabs.map((ws, i) => {
                const isActive = isSameWeek(ws, selectedWeekStart, { weekStartsOn: 1 });
                const key = format(ws, 'yyyy-MM-dd');
                const meta = weekMetas[key] || {};
                const colorValue = LEGACY_WEEK_COLOR_CLASSES[meta.color] || meta.color || 'bg-muted dark:bg-card';
                
                return (
                  <React.Fragment key={i}>
                    <Popover
                      open={openWeekPopoverKey === key}
                      onOpenChange={(open) => {
                        setOpenWeekPopoverKey(open ? key : null);
                        if (open) setSelectedWeekStart(ws);
                      }}
                    >
                      <PopoverTrigger asChild>
                        <button
                          id={isActive ? "active-week-tab" : undefined}
                          data-week-popover-trigger
                          className={cn(
                            "px-4 py-1.5 text-[11px] font-bold rounded-xl whitespace-nowrap transition-all border shrink-0",
                            colorValue,
                            isActive
                              ? "shadow-lg scale-105 border-2 border-[#107C41]"
                              : "text-muted-foreground border-border hover:border-primary/30"
                          )}
                        >
                          {t('week')} {getISOWeek(ws)}
                          {meta.note && <span className="ml-1 opacity-50">✎</span>}
                        </button>
                      </PopoverTrigger>
                      <PopoverContent data-week-popover-content className="w-64 p-4 space-y-4 rounded-2xl shadow-2xl border bg-popover" side="top" align="center" sideOffset={10}>
                         <div className="space-y-3">
                            <div className="flex items-center justify-between">
                               <Label className="text-[10px] font-black uppercase tracking-widest opacity-50">{t('weekColor')}</Label>
                               {meta.color && (
                                  <Button variant="ghost" size="sm" className="h-6 text-[9px]" onClick={() => {
                                     const updated = { ...weekMetas, [key]: { ...weekMetas[key], color: undefined } };
                                     setWeekMetas(updated);
                                     storage.saveWeekMeta(key, { color: null }, user?.uid);
                                     queueWeekMetaCloudSave(key, { color: null }, true);
                                  }}>Reset</Button>
                               )}
                            </div>
                            <div className="flex flex-wrap gap-2">
                               {WEEK_COLORS.map(c => (
                                  <button
                                     key={c.value}
                                     onClick={() => {
                                        const updated = { ...weekMetas, [key]: { ...weekMetas[key], color: c.value } };
                                        setWeekMetas(updated);
                                        storage.saveWeekMeta(key, { color: c.value }, user?.uid);
                                        queueWeekMetaCloudSave(key, { color: c.value }, true);
                                     }}
                                     className={cn(
                                        "w-7 h-7 rounded-lg border-2 transition-all hover:scale-110",
                                        c.value,
                                        meta.color === c.value ? "ring-2 ring-offset-2 ring-[#107C41] border-white" : "border-transparent"
                                     )}
                                     title={c.name}
                                  />
                               ))}
                            </div>
                         </div>
                         
                         <div className="space-y-2">
                            <Label className="text-[10px] font-black uppercase tracking-widest opacity-50">{t('weekNote')}</Label>
                            <Textarea 
                               value={meta.note || ''}
                               onChange={(e) => {
                                  const updated = { ...weekMetas, [key]: { ...weekMetas[key], note: e.target.value } };
                                  setWeekMetas(updated);
                                  storage.saveWeekMeta(key, { note: e.target.value }, user?.uid);
                                  queueWeekMetaCloudSave(key, { note: e.target.value });
                               }}
                               placeholder={t('weekNotePlaceholder')}
                               className="text-xs min-h-[100px] resize-none rounded-xl border-border placeholder:text-muted-foreground"
                               style={{ backgroundColor: noteSurfaceColor, color: 'var(--foreground)' }}
                            />
                         </div>
                         
                         <div className="flex gap-2">
                            <Button size="sm" className="flex-1 bg-[#107C41] hover:bg-[#0d6435] text-white rounded-xl shadow-lg border-none" onClick={() => {
                               const updated = { ...weekMetas, [key]: { ...weekMetas[key] } };
                               setWeekMetas(updated);
                               storage.saveWeekMeta(key, updated[key], user?.uid);
                               queueWeekMetaCloudSave(key, updated[key], true);
                            }}>
                               {t('save')}
                            </Button>
                         </div>
                      </PopoverContent>
                    </Popover>
                  </React.Fragment>
                );
              })}
            </div>
            <Button variant="ghost" size="icon" onClick={() => setSelectedWeekStart((weekStart) => addWeeks(weekStart, 1))}><ChevronRight className="w-4 h-4"/></Button>
            
            <Popover open={isTodayPopoverOpen} onOpenChange={setIsTodayPopoverOpen}>
              <PopoverTrigger asChild>
                <Button variant="link" size="sm" onClick={() => setIsTodayPopoverOpen((open) => !open)}>
                  <CalendarIcon className="w-4 h-4 mr-2 sm:inline hidden" />
                  {t('today')}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0 flex flex-col" align="end" side="top">
                <CalendarUI
                  mode="single"
                  selected={selectedWeekStart}
                  onSelect={(date) => {
                    if (date) {
                      setSelectedWeekStart(startOfWeek(date, { weekStartsOn: 1 }));
                      setIsTodayPopoverOpen(false);
                    }
                  }}
                  initialFocus
                />
                <div className="p-3 border-t bg-muted/50">
                  <Button 
                    variant="secondary" 
                    size="sm" 
                    className="w-full text-[11px] font-bold h-7 rounded-lg"
                    onClick={() => {
                      const now = new Date();
                      setSelectedWeekStart(startOfWeek(now, { weekStartsOn: 1 }));
                      setIsTodayPopoverOpen(false);
                    }}
                  >
                    {t('currentDay')}
                  </Button>
                </div>
              </PopoverContent>
            </Popover>
         </div>
      </footer>

      {/* Floating UI Group */}
      <div className="fixed inset-x-0 bottom-0 z-50 pointer-events-none">
        <div className="fixed bottom-20 right-4 z-[9999] flex flex-col items-end gap-3 pointer-events-auto">
          <button
            type="button"
            onPointerDown={(event) => event.stopPropagation()}
            onClick={() => setIsCosmicOpen(true)}
            className="flex h-12 w-12 items-center justify-center rounded-full border border-cyan-300/45 bg-background text-cyan-300 shadow-[0_0_22px_rgba(34,211,238,0.2)] transition-all hover:scale-110 hover:border-cyan-200 active:scale-95"
            title={settingsState.language === 'vi' ? 'Mở vũ trụ 3D' : 'Open 3D universe'}
            aria-label={settingsState.language === 'vi' ? 'Mở vũ trụ 3D' : 'Open 3D universe'}
          >
            <Orbit className="h-5 w-5" />
          </button>
          <QuickNoteEditor
            uid={user?.uid ?? null}
            isMobile={isMobile}
            isOpen={isQuickNoteOpen}
            onOpenChange={setIsQuickNoteOpen}
            t={t}
          />
          {isMobile && (
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => setQuickTaskEditEnabled((value) => !value)}
              className={cn(
                "w-12 h-12 rounded-full shadow-2xl flex items-center justify-center border transition-all hover:scale-110 active:scale-95",
                quickTaskEditEnabled ? "bg-[#107C41] text-white border-[#107C41] shadow-[0_0_18px_rgba(16,124,65,0.45)]" : "bg-background text-foreground border-border"
              )}
              title={quickTaskEditEnabled ? 'Khóa chỉnh sửa task' : 'Bật chỉnh sửa nhanh task'}
              aria-label={quickTaskEditEnabled ? 'Khóa chỉnh sửa task' : 'Bật chỉnh sửa nhanh task'}
            >
              <Pencil className={cn("w-5 h-5 transition-transform", quickTaskEditEnabled && "scale-110 rotate-[-8deg]")} />
            </button>
          )}

          {!isMobile && (
            <button
              type="button"
              onPointerDown={(event) => event.stopPropagation()}
              onClick={() => setIsLeaderboardOpen((open) => !open)}
              className={cn(
                "h-12 w-12 rounded-full border shadow-2xl transition-all hover:scale-110 active:scale-95",
                isLeaderboardOpen
                  ? "border-[#107C41] bg-[#107C41] text-white shadow-[0_0_18px_rgba(16,124,65,0.45)]"
                  : "border-border bg-background text-foreground"
              )}
              title={t('leaderboardTitle')}
              aria-label={t('leaderboardTitle')}
              aria-expanded={isLeaderboardOpen}
            >
              <Trophy className={cn("mx-auto h-5 w-5", isLeaderboardOpen ? "text-white" : "text-yellow-500")} />
            </button>
          )}

          <HealthTipPanel theme={settingsState.theme} isSettingsOpen={isSettingsOpen} t={t} lang={settingsState.language} onActivate={(m) => { setCatMoodOverride(m); setTimeout(() => setCatMoodOverride(null), 4000); }} />

          {/* Pomodoro button grouped with other floating controls */}
          <div className="relative inline-block pointer-events-auto">
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => setIsPomodoroOpen(v => !v)}
              className={cn(
                "w-12 h-12 rounded-full border shadow-2xl flex items-center justify-center transition-all hover:scale-110 active:scale-95",
                isPomodoroOpen
                  ? "border-[#107C41] bg-[#107C41] text-white shadow-[0_0_18px_rgba(16,124,65,0.45)]"
                  : "border-border bg-background text-foreground",
                pomodoroRunning && "animate-pulse"
              )}
              title={t('pomodoro')}
              aria-label={t('pomodoro')}
              aria-expanded={isPomodoroOpen}
            >
              <Timer className={cn("w-6 h-6 transition-colors", isPomodoroOpen && "text-white")} />
            </button>

            <AnimatePresence>
              {isPomodoroOpen && (
                <motion.div
                  drag
                  dragMomentum={false}
                  dragElastic={0.08}
                  dragPropagation={false}
                  dragConstraints={false}
                  dragTransition={{ bounceStiffness: 500, bounceDamping: 32 }}
                  initial={{ opacity: 0, scale: 0.9, y: 10 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.9, y: 10 }}
                  style={{ touchAction: 'none' }}
                  onPointerDown={(e) => e.stopPropagation()}
                  className="absolute z-40 right-0 bottom-16 h-[calc(min(65vh,30rem)+3.75rem)] w-[min(22rem,calc(100vw-2rem))] border shadow-2xl rounded-xl overflow-hidden cursor-move bg-card"
                >
                  <Tabs value={activeTimerTab} onValueChange={setActiveTimerTab} className="h-full w-full flex-col gap-0">
                      <div className="px-3 pt-3">
                        <TabsList className="grid h-11 w-full grid-cols-2 gap-1 rounded-none border-b border-border bg-muted/50 p-1">
                          <TabsTrigger
                            value="pomodoro"
                            className="h-full rounded-t-lg rounded-b-none border border-transparent text-xs data-active:border-border data-active:border-b-card data-active:bg-card data-active:text-foreground data-active:shadow-none after:hidden"
                          >
                            {t('pomodoro')}
                          </TabsTrigger>
                          <TabsTrigger
                            value="alarm"
                            className="h-full rounded-t-lg rounded-b-none border border-transparent text-xs data-active:border-border data-active:border-b-card data-active:bg-card data-active:text-foreground data-active:shadow-none after:hidden"
                          >
                            {t('timer')}
                          </TabsTrigger>
                        </TabsList>
                      </div>
                      <TabsContent value="pomodoro" className="h-[min(65vh,30rem)] space-y-4 overflow-y-auto overscroll-contain p-3">
                        <div className="flex items-center gap-2">
                          <h3 className="font-bold text-sm uppercase tracking-wider">{t('pomodoro')}</h3>
                          <Badge variant="outline">{pomodoroSessions} {t('sessions')}</Badge>
                        </div>
                    
                    <div className={cn(
                      "flex min-h-[12rem] flex-col justify-center rounded-2xl py-6 text-center transition-colors duration-500",
                      pomodoroMode === 'work'
                        ? "bg-red-500/10 text-red-600 dark:text-red-400" 
                        : "bg-teal-500/10 text-teal-600 dark:text-teal-400"
                    )}>
                      <div className="text-6xl font-black font-mono tracking-tighter sm:text-7xl">
                      <CountdownText
                        deadline={pomodoroDeadline}
                        running={pomodoroRunning}
                        seconds={pomodoroSecondsLeft}
                      />
                      </div>
                      <p className="text-[10px] uppercase opacity-70 mt-1 font-bold tracking-widest">
                        {t(
                          pomodoroMode === 'short'
                            ? 'shortBreak'
                            : pomodoroMode === 'long'
                              ? 'longBreak'
                              : 'work'
                        )}
                      </p>
                    </div>

                    <div className="flex gap-1.5 p-1 bg-muted rounded-xl">
                      {(['work', 'short', 'long'] as PomodoroMode[]).map(m => (
                        <Button 
                          key={m}
                          variant={pomodoroMode === m ? 'secondary' : 'ghost'} 
                          size="xs" 
                          className={cn(
                            "flex-1 text-[10px] rounded-lg transition-all",
                            pomodoroMode === m && (
                              pomodoroMode === 'work'
                                ? "bg-background text-red-600 shadow-sm" 
                                : "bg-background text-teal-600 shadow-sm"
                            )
                          )}
                          onClick={() => switchPomodoroMode(m)}
                        >
                          {t(m === 'work' ? 'work' : m === 'short' ? 'shortBreak' : 'longBreak')}
                        </Button>
                      ))}
                    </div>

                    <div className="flex items-center justify-between rounded-xl border border-border bg-muted/40 px-3 py-2">
                      <div className="flex items-center gap-2 text-xs font-semibold">
                        {pomodoroSoundEnabled ? <Volume2 className="h-4 w-4 text-[#107C41]" /> : <VolumeX className="h-4 w-4 text-muted-foreground" />}
                        <span>{t('focusMusic')}</span>
                      </div>
                      <Button
                        type="button"
                        variant={pomodoroSoundEnabled ? 'secondary' : 'ghost'}
                        size="icon"
                        className="h-8 w-8 rounded-lg"
                        onClick={togglePomodoroSound}
                        aria-label={t(pomodoroSoundEnabled ? 'disableFocusMusic' : 'enableFocusMusic')}
                        title={t(pomodoroSoundEnabled ? 'disableFocusMusic' : 'enableFocusMusic')}
                      >
                        {pomodoroSoundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
                      </Button>
                    </div>

                    <div className="flex gap-2 pt-2">
                      <Button 
                        className={cn(
                          "flex-1 h-10 rounded-xl font-bold transition-all",
                          pomodoroRunning 
                            ? "bg-secondary text-secondary-foreground hover:bg-secondary/80" 
                            : (pomodoroMode === 'work' ? "bg-red-600 hover:bg-red-700 text-white" : "bg-teal-600 hover:bg-teal-700 text-white")
                        )}
                        onClick={togglePomodoro}
                      >
                        {pomodoroRunning ? <Pause className="w-4 h-4 mr-2" /> : <Play className="w-4 h-4 mr-2" />}
                        {pomodoroRunning ? t('pause') : pomodoroHasStarted ? t('resume') : t('start')}
                      </Button>
                      <Button 
                        variant="outline" 
                        size="icon" 
                        className="h-10 w-10 rounded-xl"
                        onClick={resetPomodoro}
                      >
                        <RotateCcw className="w-4 h-4" />
                      </Button>
                    </div>
                      </TabsContent>
                      <TabsContent value="alarm" className="h-[min(65vh,30rem)] overflow-y-auto overscroll-contain p-3">
                        <ClockTimerTab
                          alarms={settingsState.alarms ?? []}
                          language={settingsState.language}
                          onChange={(alarms) => handleUpdateSettings({ alarms })}
                          onRequestNotification={requestAlarmNotification}
                        />
                      </TabsContent>
                  </Tabs>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          
        </div>
        {gymRestOpen && (
          <AnimatePresence>
            <motion.div
              drag
              dragMomentum={false}
              dragElastic={0.08}
              dragPropagation={false}
              dragConstraints={false}
              dragTransition={{ bounceStiffness: 500, bounceDamping: 32 }}
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              style={{ touchAction: 'none' }}
              onPointerDown={(e) => e.stopPropagation()}
              className="fixed bottom-24 right-4 z-40 w-[min(95vw,22rem)] border shadow-2xl rounded-3xl overflow-hidden cursor-move bg-card border-border pointer-events-auto"
            >
              <Card className="border-0 shadow-none bg-transparent">
                <CardContent className="p-0">
                  <div className="flex items-center justify-between gap-2 px-4 py-3 bg-gradient-to-r from-orange-500 to-rose-500 text-white">
                    <div>
                      <h3 className="text-xs font-bold uppercase tracking-widest">{t('gymRestTimer')}</h3>
                      <p className="text-[10px] opacity-90">{t('gymRestDuration')} {formatSeconds(settingsState.gymRestDurationSeconds ?? 60)}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleUpdateSettings({ gymRestSoundEnabled: !settingsState.gymRestSoundEnabled })}
                        className={cn(
                          "inline-flex h-9 w-9 items-center justify-center rounded-2xl border border-white/20 bg-white/10 transition",
                          settingsState.gymRestSoundEnabled ? 'text-white' : 'text-white/70'
                        )}
                        title={t('gymRestSound')}
                      >
                        <Volume2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleUpdateSettings({ gymRestVibrationEnabled: !settingsState.gymRestVibrationEnabled })}
                        className={cn(
                          "inline-flex h-9 w-9 items-center justify-center rounded-2xl border border-white/20 bg-white/10 transition",
                          settingsState.gymRestVibrationEnabled ? 'text-white' : 'text-white/70'
                        )}
                        title={t('gymRestVibration')}
                      >
                        <Zap className="w-4 h-4" />
                      </button>
                      <X className="w-4 h-4 cursor-pointer" onClick={() => setGymRestOpen(false)} />
                    </div>
                  </div>
                  <div className="p-4 space-y-4">
                    <div className="grid grid-cols-3 gap-2">
                      {[30, 45, 60, 90, 120].map((sec) => (
                        <Button
                          key={sec}
                          size="sm"
                          variant={settingsState.gymRestDurationSeconds === sec ? 'secondary' : 'outline'}
                          className="h-9 rounded-2xl text-xs font-bold"
                          onClick={() => handleUpdateSettings({ gymRestDurationSeconds: sec })}
                        >
                          {sec}s
                        </Button>
                      ))}
                      <Button
                        size="sm"
                        variant={gymRestCustomOpen ? 'secondary' : 'outline'}
                        className="h-9 rounded-2xl text-xs font-bold col-span-3"
                        onClick={() => setGymRestCustomOpen((v) => !v)}
                      >
                        {t('custom')} ⚙️
                      </Button>
                    </div>

                    {gymRestCustomOpen && (
                      <div className="grid grid-cols-[1fr_auto] gap-2 items-center">
                        <Input
                          type="number"
                          min={5}
                          max={600}
                          value={settingsState.gymRestDurationSeconds ?? 60}
                          onChange={(e) => {
                            const value = Number(e.target.value);
                            handleUpdateSettings({ gymRestDurationSeconds: value });
                            if (!gymRestRunning) setGymRestRemaining(value);
                          }}
                          className="h-11 rounded-2xl border border-border bg-muted/70 text-center"
                        />
                        <span className="text-xs text-muted-foreground">{t('seconds')}</span>
                      </div>
                    )}

                    <div className="rounded-[32px] border border-border bg-background p-5 text-center">
                      <div className="text-[3rem] font-black leading-none tracking-tight text-[#FF6B00]">
                        <CountdownText
                          deadline={gymRestEndAt}
                          running={gymRestRunning}
                          seconds={gymRestRemaining}
                          rounding="round"
                        />
                      </div>
                      <p className="text-xs uppercase opacity-70 mt-2 tracking-[0.3em]">{t('gymRestTimer')}</p>
                      <p className="text-sm font-bold mt-3">{t('setProgress', { current: String(gymRestRound), total: String(gymRestSets) })}</p>
                      <p className="text-[11px] opacity-70 mt-1">{t('gymRestNextRound', { nextRound: String(Math.min(gymRestRound + 1, gymRestSets)) })}</p>
                    </div>

                    <div className="grid gap-2">
                      <Button
                        className={cn(
                          "h-12 rounded-2xl text-sm font-bold",
                          gymRestRunning ? 'bg-red-600 text-white hover:bg-red-700' : 'bg-[#FF6B00] text-white hover:bg-[#ff7f2f]'
                        )}
                        onClick={() => {
                          if (gymRestRunning) pauseGymRest();
                          else startGymRest();
                        }}
                      >
                        {gymRestRunning ? <><Pause className="w-4 h-4 mr-2 inline" />{t('pause')}</> : <><Play className="w-4 h-4 mr-2 inline" />{t('start')}</>}
                      </Button>
                      <div className="flex gap-2">
                        <Button variant="outline" className="flex-1 h-12 rounded-2xl" onClick={resetGymRest}>{t('reset')}</Button>
                        <Button variant="ghost" className="flex-1 h-12 rounded-2xl" onClick={() => setGymRestOpen(false)}>{t('close')}</Button>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          </AnimatePresence>
        )}
        
        {/* Celebration Cat - Fixed position */}
        {settingsState.catEnabled !== false && (
          <div className="fixed top-20 right-4 z-50 pointer-events-none">
            <div className="relative">
              {settingsState.catNewsEnabled !== false && (
                <NewsPanel
                  language={settingsState.language}
                  hidden={Boolean(speechBubble)}
                  onDismiss={handleNewsPanelDismiss}
                  onReopen={handleNewsPanelReopen}
                />
              )}
              {speechBubble && (
                <div className="absolute top-1/2 right-full mr-3 -translate-y-1/2">
                  <SpeechBubbleOverlay
                    key={speechBubble.id}
                    text={speechBubble.text}
                    duration={5000}
                    className=""
                    onClose={handleSpeechBubbleClose}
                    actionLabel={speechBubble.action?.label}
                    onAction={speechBubble.action?.onClick}
                  />
                </div>
              )}
              <motion.div
                initial={{ scale: 1 }}
                animate={catMoodOverride === 'celebrating' ? { scale: [1, 1.15, 0.95, 1.1, 1], rotate: [0, -10, 10, -8, 0] } : { scale: 1, rotate: 0 }}
                transition={{ duration: 2.5, ease: 'easeInOut' }}
                className="pointer-events-auto"
              >
                <button
                  type="button"
                  className="mb-1 ml-auto flex items-center gap-1 rounded-full border border-amber-200/30 bg-slate-950/85 px-2 py-1 text-[10px] font-bold text-amber-100 shadow-lg"
                  onClick={() => setIsLevelProgressOpen(true)}
                  aria-label={settingsState.language === 'vi' ? `Cấp mèo ${catLevel}, xem tiến độ và sao cấp độ` : `Cat level ${catLevel}, view progress and level stars`}
                  title={settingsState.language === 'vi' ? 'Cấp mèo' : 'Cat level'}
                  aria-haspopup="dialog"
                  aria-expanded={isLevelProgressOpen}
                >
                  <Sparkles className="h-3 w-3" />Lv. {catLevel}
                </button>
                <DynamicCat 
                  mood={catMoodOverride ?? catMood}
                  color={settingsState.catColor ?? 'yellow'}
                  size="sm"
                  onClick={handleCatClick}
                  onDoubleClick={handleCatDoubleClick}
                  onSwipeLeft={handleCatSwipeLeft}
                />
              </motion.div>
            </div>
          </div>
        )}
        
      </div>

      <CatGuide
        open={isCatGuideOpen}
        onClose={() => setIsCatGuideOpen(false)}
        theme={settingsState.theme}
        language={settingsState.language}
        catColor={settingsState.catColor ?? 'yellow'}
      />

      <CelebrationEffect trigger={showCelebration} count={20} />
      <Toaster position="top-center" className="stationary-toaster" />
      {activeAlarm && (
        <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" role="alertdialog" aria-modal="true" aria-labelledby="alarm-ring-title">
          <div className="w-full max-w-sm animate-in zoom-in-95 rounded-3xl border border-red-500/30 bg-card p-6 text-center shadow-[0_24px_100px_rgba(0,0,0,0.5)]">
            <div className="mx-auto mb-4 flex h-16 w-16 animate-pulse items-center justify-center rounded-full bg-red-500/10 text-red-600 dark:text-red-400">
              <BellRing className="h-8 w-8" />
            </div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-red-600 dark:text-red-400">
              {settingsState.language === 'vi' ? 'Đến giờ báo thức' : 'Alarm time'}
            </p>
            <h2 id="alarm-ring-title" className="mt-2 text-4xl font-black font-mono tracking-tight">{activeAlarm.time}</h2>
            <p className="mt-2 text-lg font-semibold">{activeAlarm.label}</p>
            <div className="mt-6 grid grid-cols-2 gap-3">
              <Button type="button" variant="outline" className="h-11 rounded-xl" onClick={snoozeAlarm}>
                {settingsState.language === 'vi' ? 'Báo lại sau 5 phút' : 'Snooze 5 min'}
              </Button>
              <Button type="button" className="h-11 rounded-xl bg-red-600 font-bold text-white hover:bg-red-700" onClick={stopAlarm}>
                {settingsState.language === 'vi' ? 'Tắt' : 'Stop'}
              </Button>
            </div>
          </div>
        </div>
      )}
      {streakSplash && (
        <StreakSplash
          open
          previousStreak={Math.max(0, streakStats.current - 1)}
          currentStreak={streakStats.current}
          catColor={settingsState.catColor ?? 'yellow'}
          language={settingsState.language}
          onClose={() => setStreakSplash(false)}
        />
      )}

      <Dialog open={isLevelProgressOpen} onOpenChange={setIsLevelProgressOpen}>
        {isLevelProgressOpen && <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-amber-400" />
              {settingsState.language === 'vi' ? 'Tiến trình cấp độ' : 'Level progress'}
            </DialogTitle>
            <DialogDescription>
              {settingsState.language === 'vi'
                ? `Bạn đã nhận ${catLevel} / 100 sao cấp độ`
                : `You have earned ${catLevel} / 100 level stars`}
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-xl border border-border/70 bg-muted/25 p-4">
            <div className="mb-2 flex items-center justify-between gap-3 text-sm">
              <span className="font-bold">Lv. {catLevel}</span>
              <span className="text-right text-xs text-muted-foreground">
                {catLevelExperience.maxed
                  ? settingsState.language === 'vi' ? 'Đã đạt cấp tối đa' : 'Maximum level reached'
                  : settingsState.language === 'vi'
                    ? `${catLevelExperience.current} / ${catLevelExperience.required} sao để lên cấp tiếp`
                    : `${catLevelExperience.current} / ${catLevelExperience.required} stars to next level`}
              </span>
            </div>
            <div
              className="h-2.5 overflow-hidden rounded-full bg-muted"
              role="progressbar"
              aria-label={settingsState.language === 'vi' ? 'Kinh nghiệm cấp độ' : 'Level experience'}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(catLevelProgress * 100)}
            >
              <div
                className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-amber-300 transition-[width]"
                style={{ width: `${Math.min(100, catLevelProgress * 100)}%` }}
              />
            </div>
          </div>
          <h3 className="text-sm font-semibold">
            {settingsState.language === 'vi' ? 'Sao đã nhận qua từng level' : 'Stars earned by level'}
          </h3>
          <div className="max-h-[min(38vh,20rem)] space-y-1 overflow-y-auto overscroll-contain pr-1">
            {earnedLevelStars.map((star) => (
              <div key={star.level} className="flex min-h-10 items-center gap-2 rounded-md border border-border/70 bg-muted/25 px-3 py-2 text-sm">
                <Sparkles className="h-4 w-4 shrink-0 text-amber-400" />
                <span className="w-14 shrink-0 font-mono text-xs text-muted-foreground">Lv. {star.level}</span>
                <span className="min-w-0 truncate font-medium">
                  {settingsState.language === 'vi' ? star.name : star.nameEn}
                </span>
              </div>
            ))}
          </div>
        </DialogContent>}
      </Dialog>

      <Dialog open={isSearchOpen} onOpenChange={setIsSearchOpen}>
        {isSearchOpen && <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Search className="w-4 h-4 text-[#107C41]" />
              {t('searchTasks')}
            </DialogTitle>
            <DialogDescription>{t('searchTaskHint')}</DialogDescription>
          </DialogHeader>

          <div className="relative">
            <Search className="absolute left-3 top-1/2 w-4 h-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              ref={searchInputRef}
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder={t('searchTasksPlaceholder')}
              className="h-11 pl-9 pr-3 text-base"
              aria-label={t('searchTasks')}
            />
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-lg border bg-muted/40 p-3">
              <p className="text-xl font-black">{countableSearchResults.length}</p>
              <p className="text-[11px] text-muted-foreground">{t('tasksFound')}</p>
            </div>
            <div className="rounded-lg border bg-muted/40 p-3">
              <p className="text-xl font-black">{searchCompletedCount}</p>
              <p className="text-[11px] text-muted-foreground">{t('tasksCompleted')}</p>
            </div>
            <div className="rounded-lg border bg-muted/40 p-3">
              <p className="text-xl font-black text-[#107C41]">{searchCompletionRate}%</p>
              <p className="text-[11px] text-muted-foreground">{t('completionRate')}</p>
            </div>
          </div>

          {searchQuery.trim() && (
            <p className="text-xs text-muted-foreground">
              {keywordMatchCount} {t('keywordMatches')}
            </p>
          )}

          <div className="max-h-52 overflow-y-auto rounded-lg border">
            {searchResults.length > 0 ? (
              <div className="divide-y">
                {searchResults.map((plan) => (
                  <button
                    key={plan.id}
                    type="button"
                    className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left transition-colors hover:bg-muted/60"
                    onClick={() => {
                      setSelectedWeekStart(startOfWeek(new Date(plan.date), { weekStartsOn: 1 }));
                      setIsSearchOpen(false);
                    }}
                  >
                    <div className="min-w-0">
                      <p className={cn("truncate text-sm font-semibold", plan.isSkipped && "line-through")}>{plan.title || t('enterTask')}</p>
                      <p className="text-[11px] text-muted-foreground">{format(new Date(plan.date), 'd MMMM yyyy')}</p>
                      {plan.tags && plan.tags.length > 0 && (
                        <p className="truncate text-[11px] text-muted-foreground">{plan.tags.join(', ')}</p>
                      )}
                    </div>
                    {plan.color === 'green' && !plan.isSkipped && <CheckCircle2 className="w-4 h-4 shrink-0 text-[#107C41]" />}
                  </button>
                ))}
              </div>
            ) : (
              <p className="p-6 text-center text-sm text-muted-foreground">{t('noMatchingTasks')}</p>
            )}
          </div>
        </DialogContent>}
      </Dialog>

      <Dialog open={isSettingsOpen} onOpenChange={handleSettingsOpenChange} disablePointerDismissal={false}>
        {isSettingsOpen && <DialogContent allowDrag={false} className={cn(
            "w-full max-w-[calc(100vw-64px)] md:max-w-6xl h-[90vh] sm:rounded-2xl bg-card dark:bg-card p-0 flex flex-col",
           desktopFontClass
         )}>
            <SettingsErrorBoundary
              onError={(message) => setSettingsError(message)}
              fallback={
                <div className="flex min-h-[20rem] items-center justify-center p-6">
                  <div className="rounded-3xl border border-red-200 bg-red-50 p-6 text-center">
                    <p className="text-sm font-semibold text-red-800">Failed to load settings.</p>
                    <p className="mt-2 text-xs text-red-700">{settingsError || 'Please refresh the page.'}</p>
                    <Button
                      variant="outline"
                      className="mt-4"
                      onClick={() => {
                        setSettingsError(null);
                        setSettings(normalizeSettings(storage.getSettings()));
                      }}
                    >
                      Retry
                    </Button>
                  </div>
                </div>
              }
            >
              <div className="flex h-[90vh] min-h-0 flex-col rounded-2xl bg-card shadow-xl">
                <aside className="shrink-0 border-b bg-muted/30 p-3 sm:p-4">
                  <DialogHeader draggable={false} className="p-0">
                    <DialogTitle className="text-sm md:text-base text-foreground">{t('settings')}</DialogTitle>
                  </DialogHeader>
                  <div className="mt-3 grid grid-cols-5 gap-1" role="tablist" aria-label={t('settings')}>
                    {settingsTabs.map((tab, tabIndex) => (
                      <button
                        key={tab.value}
                        id={`settings-tab-${tab.value}`}
                        type="button"
                        role="tab"
                        aria-label={tab.label}
                        aria-controls="settings-panel"
                        aria-selected={activeSettingsTab === tab.value}
                        title={tab.label}
                        onKeyDown={(event) => {
                          if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
                            event.preventDefault();
                            moveSettingsTab(event.key === 'ArrowRight' ? 1 : -1);
                            window.requestAnimationFrame(() => {
                              const nextTab = settingsTabs[(tabIndex + (event.key === 'ArrowRight' ? 1 : -1) + settingsTabs.length) % settingsTabs.length];
                              document.getElementById(`settings-tab-${nextTab.value}`)?.focus();
                            });
                          } else if (event.key === 'ArrowDown') {
                            event.preventDefault();
                            focusSettingsPanelControl('first');
                          }
                        }}
                        onClick={() => setActiveSettingsTab(tab.value)}
                        className={cn(
                          "flex h-10 items-center justify-center rounded-xl border border-transparent bg-background text-foreground transition hover:border-border hover:bg-muted",
                          activeSettingsTab === tab.value && "border-2 border-[#107C41] text-[#107C41] shadow-sm"
                        )}
                      >
                        {tab.icon}
                      </button>
                    ))}
                  </div>
                  <div className="mt-1 grid grid-cols-5 gap-1 text-center">
                    {settingsTabs.map((tab) => (
                      <span
                        key={tab.value}
                        className={cn(
                          "truncate px-0.5 text-[10px] font-medium text-muted-foreground sm:text-xs",
                          activeSettingsTab === tab.value && "font-semibold text-[#107C41]"
                        )}
                      >
                        {tab.label}
                      </span>
                    ))}
                  </div>
                </aside>

                <main
                  id="settings-panel"
                  role="tabpanel"
                  aria-labelledby={`settings-tab-${activeSettingsTab}`}
                  tabIndex={0}
                  onKeyDown={handleSettingsPanelKeyDown}
                  className="flex min-h-0 flex-1 justify-center overflow-y-auto p-3 sm:p-4 md:p-6"
                >
                  <div className="w-full max-w-2xl">
                  {activeSettingsTab === 'general' && (
                    <div className="space-y-4">
                      <div className="rounded-2xl border border-border bg-muted/60 dark:bg-muted/30 p-4">
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                          <div>
                            <p className="text-sm font-semibold text-foreground">{t('language')}</p>
                            <p className="text-xs text-muted-foreground">{t('language')}</p>
                          </div>
                          <Select value={settingsState.language} onValueChange={(v: Language) => handleUpdateSettings({ language: v })}>
                            <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="en">English</SelectItem>
                              <SelectItem value="vi">Tiếng Việt</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </div>

                      <div className="rounded-2xl border border-border bg-muted/60 dark:bg-muted/30 p-4">
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                          <div>
                            <p className="text-sm font-semibold text-foreground">{t('theme')}</p>
                            <p className="text-xs text-muted-foreground">{t('theme')}</p>
                          </div>
                          <div className="flex items-center gap-2 rounded-full bg-background p-1">
                            <Button variant={settingsState.theme === 'light' ? 'secondary' : 'ghost'} size="xs" onClick={() => handleUpdateSettings({ theme: 'light' })}>
                              <Sun className="w-3 h-3" />
                            </Button>
                            <Button variant={settingsState.theme === 'dark' ? 'secondary' : 'ghost'} size="xs" onClick={() => handleUpdateSettings({ theme: 'dark' })}>
                              <Moon className="w-3 h-3" />
                            </Button>
                          </div>
                        </div>
                      </div>

                      <div className="rounded-2xl border border-border bg-muted/60 dark:bg-muted/30 p-4">
                        <button
                          type="button"
                          aria-expanded={isAISettingsExpanded}
                          onClick={() => setIsAISettingsExpanded((expanded) => !expanded)}
                          className="flex w-full items-center justify-between text-left text-sm font-semibold text-foreground"
                        >
                          {t('aiProvider')}
                          <ChevronRight className={cn("h-4 w-4 transition-transform", isAISettingsExpanded && "rotate-90")} />
                        </button>
                        {isAISettingsExpanded && <div className="flex flex-col gap-4 pt-3">
                          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                            <div>
                              <p className="text-sm font-semibold text-foreground">{t('aiProvider')}</p>
                              {settingsState.aiProvider === 'local' && (
                                <p className="text-xs text-muted-foreground">{t('localAIModel')}: {settingsState.localAIModel ?? LOCAL_AI_MODEL}</p>
                              )}
                            </div>
                            <Select value={settingsState.aiProvider ?? 'auto'} onValueChange={(value: AIProvider) => handleUpdateSettings({ aiProvider: value })}>
                              <SelectTrigger className="w-full sm:w-52"><SelectValue /></SelectTrigger>
                              <SelectContent>
                                <SelectItem value="auto">{t('aiProviderAuto')}</SelectItem>
                                <SelectItem value="local">{t('aiProviderLocal')}</SelectItem>
                                <SelectItem value="device">{t('aiProviderDevice')}</SelectItem>
                                <SelectItem value="gemini">{t('aiProviderGemini')}</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          {settingsState.aiProvider === 'local' && (
                            <>
                              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                <div>
                                  <p className="text-sm font-semibold text-foreground">{t('localAIModel')}</p>
                                  <p className="text-xs text-muted-foreground">{t('localAIModelHelp')}</p>
                                </div>
                                <Select
                                  value={settingsState.localAIModel ?? LOCAL_AI_MODEL}
                                  onValueChange={(value: LocalAIModel) => handleUpdateSettings({ localAIModel: value })}
                                >
                                  <SelectTrigger className="w-full sm:w-52"><SelectValue /></SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="qwen3:1.7b">{t('localAIModelFast')}</SelectItem>
                                    <SelectItem value="qwen3:4b">{t('localAIModelBalanced')}</SelectItem>
                                  </SelectContent>
                                </Select>
                              </div>
                              <div className="flex flex-col gap-3 rounded-xl border border-border bg-background/70 p-3 sm:flex-row sm:items-center sm:justify-between">
                                <div className="flex items-center gap-2 text-xs">
                                  <span className={cn('h-2.5 w-2.5 rounded-full', localAIStatus === 'LOCAL_AI_AVAILABLE' ? 'bg-emerald-500' : localAIStatus === 'CHECKING' || localAIStatus === 'LOCAL_AI_MODEL_NOT_INSTALLED' ? 'animate-pulse bg-amber-500' : 'bg-red-500')} />
                                  <span>
                                    {localAIStatus === 'LOCAL_AI_AVAILABLE'
                                      ? t('localAIAvailable')
                                      : localAIStatus === 'CHECKING'
                                        ? t('checkingLocalAI')
                                        : localAIStatus === 'LOCAL_AI_MODEL_NOT_INSTALLED'
                                          ? t('localAIModelNotInstalled')
                                          : t('localAIUnavailable')}
                                  </span>
                                </div>
                                <Button type="button" variant="outline" size="sm" onClick={() => void handleCheckLocalAI()} disabled={localAIStatus === 'CHECKING'}>{t('checkLocalAI')}</Button>
                              </div>
                              <div className="space-y-2 rounded-xl border border-border bg-background/70 p-3 text-xs">
                                <p className="font-semibold text-foreground">{t('localAISetupTitle')}</p>
                                <p className="text-muted-foreground">
                                  {t('localAISetupStep1')}{' '}
                                  <a
                                    href="https://ollama.com/download"
                                    target="_blank"
                                    rel="noreferrer"
                                    className="font-medium text-primary underline underline-offset-2"
                                  >
                                    {t('downloadOllama')}
                                  </a>
                                </p>
                                <p className="text-muted-foreground">{t('localAISetupStep2')}</p>
                                <p className="text-muted-foreground">{t('localAISetupStep3')}</p>
                                <code className="block select-all rounded-md bg-muted px-3 py-2 font-mono text-foreground">
                                  ollama pull {settingsState.localAIModel ?? LOCAL_AI_MODEL}
                                </code>
                                <p className="text-muted-foreground">{t('localAISetupStep4')}</p>
                                <p className="text-muted-foreground">{t('localAISetupFreeNote')}</p>
                              </div>
                            </>
                          )}
                          {settingsState.aiProvider === 'device' && (
                            <div className="space-y-3 rounded-xl border border-border bg-background/70 p-3 text-xs">
                              <div>
                                <p className="font-semibold text-foreground">
                                  {t('onDeviceAIModel')}: {getOnDeviceAIModelName()}
                                </p>
                              </div>
                              <p className="text-muted-foreground">{t('onDeviceAIAndroidOnly')}</p>
                              {onDeviceAIModelCached && !onDeviceAIReady && (
                                <p className="font-medium text-emerald-600">{t('onDeviceAIModelCached')}</p>
                              )}
                              {onDeviceAICacheError && <p role="alert" className="text-destructive">{onDeviceAICacheError}</p>}
                              {onDeviceAIProgress && (
                                <div className="space-y-1.5" aria-live="polite">
                                  <div className="h-2 overflow-hidden rounded-full bg-muted">
                                    <div className="h-full bg-primary transition-[width]" style={{ width: `${Math.round(onDeviceAIProgress.progress * 100)}%` }} />
                                  </div>
                                  <p className="text-muted-foreground">
                                    {onDeviceAIReady
                                      ? t('onDeviceAIReady')
                                      : `${t('onDeviceAILoading')} ${Math.round(onDeviceAIProgress.progress * 100)}%`}
                                    {onDeviceAIProgress.text ? ` — ${onDeviceAIProgress.text}` : ''}
                                  </p>
                                </div>
                              )}
                              {onDeviceAIError && <p role="alert" className="text-destructive">{t('onDeviceAILoadError')} {onDeviceAIError}</p>}
                              {!onDeviceAIReady && (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => void handlePrepareOnDeviceAI()}
                                  disabled={onDeviceAIProgress !== null || onDeviceAIModelCached === null || getOnDeviceAIUnavailableReason() !== null}
                                >
                                  {onDeviceAIModelCached ? t('onDeviceAILoadCached') : t('onDeviceAIDownload')}
                                </Button>
                              )}
                              {onDeviceAIReady && <p className="font-medium text-emerald-600">{t('onDeviceAIReady')}</p>}
                              {getOnDeviceAIUnavailableReason() && !onDeviceAIError && (
                                <p className="text-amber-600">
                                  {getOnDeviceAIUnavailableReason() === 'https'
                                    ? t('onDeviceAIInsecure')
                                    : getOnDeviceAIUnavailableReason() === 'webgpu'
                                      ? t('onDeviceAINoWebGPU')
                                      : t('onDeviceAIUnavailable')}
                                </p>
                              )}
                            </div>
                          )}
                        </div>}
                      </div>

                      <div className="rounded-2xl border border-border bg-muted/60 dark:bg-muted/30 p-4 space-y-4">
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                          <div>
                            <p className="text-sm font-semibold text-foreground">{t('cat')}</p>
                            <p className="text-xs text-muted-foreground">{t('enableCat')}</p>
                          </div>
                          <Switch
                            checked={settingsState.catEnabled !== false}
                            onCheckedChange={(checked) => handleUpdateSettings({ catEnabled: checked })}
                          />
                        </div>
                        {settingsState.catEnabled !== false && (
                          <div className="space-y-3">
                            <div className="flex items-center justify-between gap-3">
                              <div>
                                <p className="text-sm font-semibold text-foreground">{t('catNews')}</p>
                                <p className="text-xs text-muted-foreground">{t('catNewsDescription')}</p>
                              </div>
                              <Switch
                                checked={settingsState.catNewsEnabled !== false}
                                onCheckedChange={(checked) => handleUpdateSettings({ catNewsEnabled: checked })}
                              />
                            </div>
                            <p className="text-sm font-semibold text-foreground">{t('catColor')}</p>
                            <p className="text-xs text-muted-foreground">{t('catColorDescription')}</p>
                            <div className="flex flex-wrap gap-2">
                              {(['yellow', 'orange', 'pink', 'blue', 'green', 'red', 'gray', 'black', 'white'] as CatColor[]).map((color) => (
                                <button
                                  key={color}
                                  type="button"
                                  onClick={() => handleUpdateSettings({ catColor: color })}
                                  className={cn(
                                    'relative h-12 w-12 overflow-hidden rounded-full border-2 bg-muted transition-transform duration-200 outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary',
                                    settingsState.catColor === color ? 'scale-110 border-white shadow-lg' : 'border-transparent hover:scale-105'
                                  )}
                                  title={`${color} cat`}
                                  aria-label={`Select ${color} cat`}
                                >
                                  <img src={getCatImage(color)} alt="" className="h-full w-full object-contain" draggable={false} />
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {activeSettingsTab === 'schedule' && (
                    <div className="w-full max-w-2xl space-y-4">
                      <div className="rounded-2xl border border-border bg-muted/60 p-4 dark:bg-muted/30 md:p-6">
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-sm text-foreground">{t('startHour')}</span>
                          <div className="flex items-center gap-3">
                            <Button variant="ghost" size="icon" className="h-9 w-9 rounded-xl bg-background" onClick={() => setScheduleDraft((draft) => ({ ...draft, startHour: Math.max(0, draft.startHour - 1) }))} disabled={scheduleDraft.startHour <= 0}>
                              <Minus className="w-3 h-3" />
                            </Button>
                            <span className="w-12 text-center font-black text-[#107C41]">{scheduleDraft.startHour}h</span>
                            <Button variant="ghost" size="icon" className="h-9 w-9 rounded-xl bg-background" onClick={() => setScheduleDraft((draft) => ({ ...draft, startHour: Math.min(draft.endHour - 1, draft.startHour + 1) }))} disabled={scheduleDraft.startHour >= scheduleDraft.endHour - 1}>
                              <Plus className="w-3 h-3" />
                            </Button>
                          </div>
                        </div>
                        <div className="my-3 border-t border-border" />
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-sm text-foreground">{t('endHour')}</span>
                          <div className="flex items-center gap-3">
                            <Button variant="ghost" size="icon" className="h-9 w-9 rounded-xl bg-background" onClick={() => setScheduleDraft((draft) => ({ ...draft, endHour: Math.max(draft.startHour + 1, draft.endHour - 1) }))} disabled={scheduleDraft.endHour <= scheduleDraft.startHour + 1}>
                              <Minus className="w-3 h-3" />
                            </Button>
                            <span className="w-12 text-center font-black text-[#107C41]">{scheduleDraft.endHour}h</span>
                            <Button variant="ghost" size="icon" className="h-9 w-9 rounded-xl bg-background" onClick={() => setScheduleDraft((draft) => ({ ...draft, endHour: Math.min(23, draft.endHour + 1) }))} disabled={scheduleDraft.endHour >= 23}>
                              <Plus className="w-3 h-3" />
                            </Button>
                          </div>
                        </div>
                        <div className="my-3 border-t border-border" />
                        <div className="flex items-center justify-between gap-3">
                          <div>
                            <p className="text-sm font-semibold text-foreground">{t('showLunarCalendar')}</p>
                            <p className="text-xs text-muted-foreground">{t('showLunarCalendarDescription')}</p>
                          </div>
                          <Switch
                            checked={scheduleDraft.showLunarCalendar !== false}
                            onCheckedChange={(checked) => setScheduleDraft((draft) => ({ ...draft, showLunarCalendar: checked }))}
                          />
                        </div>
                      </div>

                      <div className="rounded-2xl border border-border bg-muted/60 p-4 dark:bg-muted/30 md:p-6">
                        <div className="mb-4">
                          <p className="text-sm font-semibold text-foreground">{t('weekTransitionEffect')}</p>
                          <p className="text-xs text-muted-foreground">{t('weekTransitionEffectDescription')}</p>
                        </div>
                        <Select
                          value={scheduleDraft.weekTransitionEffect ?? 'slide'}
                          onValueChange={(value: WeekTransitionEffect) => setScheduleDraft((draft) => ({ ...draft, weekTransitionEffect: value }))}
                        >
                          <SelectTrigger className="w-full sm:w-80"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="slide">{t('transitionSlide')}</SelectItem>
                            <SelectItem value="fade">{t('transitionFade')}</SelectItem>
                            <SelectItem value="none">{t('transitionNone')}</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="rounded-2xl border border-border bg-muted/60 p-4 dark:bg-muted/30 md:p-6">
                        <BackgroundCustomizer
                          config={scheduleDraft.backgroundConfig}
                          onChange={(backgroundConfig) => setScheduleDraft((draft) => ({ ...draft, backgroundConfig }))}
                          boardOpacity={scheduleDraft.boardOpacity ?? 1}
                          onBoardOpacityChange={(boardOpacity) => setScheduleDraft((draft) => ({ ...draft, boardOpacity }))}
                          t={t}
                          theme={settingsState.theme}
                          showSaveButton={false}
                        />
                      </div>

                      <div className="flex justify-end">
                        <Button
                          className="min-w-28 bg-[#107C41] text-white hover:bg-[#0d6435]"
                          onClick={saveScheduleDraft}
                        >
                          {t('save')}
                        </Button>
                      </div>
                    </div>
                  )}

                  {activeSettingsTab === 'sound' && (
                    <div className="rounded-2xl border border-border bg-muted/60 dark:bg-muted/30 p-4 md:p-6 flex flex-col gap-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-sm font-semibold text-foreground">{t('notificationsLabel')}</p>
                        </div>
                        <div className="flex items-center gap-3">
                          <Switch checked={!!settingsState.notificationsEnabled} onCheckedChange={(v) => { void handleToggleNotifications(v); }} />
                        </div>
                      </div>

                      <p className="text-xs text-muted-foreground">{t('notificationPermissionNote')}</p>

                      <Button
                        variant="outline"
                        className="w-full sm:w-auto"
                        disabled={!settingsState.notificationsEnabled}
                        onClick={async () => {
                          try {
                            await showNowNotification(
                              buildNotificationTitle(),
                              buildNotificationBody('thông báo thử'),
                              'task2goal-test-notification'
                            );
                            toast.success('Test notification sent.');
                          } catch (error) {
                            toast.error(error instanceof Error ? error.message : 'Could not send the test notification.');
                          }
                        }}
                      >
                        <Bell className="mr-2 h-4 w-4" />
                        Send Test Notification
                      </Button>

                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <div className="space-y-1">
                          <Label className="text-foreground">{t('completionSoundLabel')}</Label>
                        </div>
                        <div className="flex items-center gap-2">
                          <Select value={settingsState.notificationSound} onValueChange={(v: NotificationSound) => handleUpdateSettings({ notificationSound: v })}>
                            <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="none">{t('none')}</SelectItem>
                              <SelectItem value="bird">{t('bird')}</SelectItem>
                              <SelectItem value="wind">{t('wind')}</SelectItem>
                              <SelectItem value="bell">{t('bell')}</SelectItem>
                              <SelectItem value="chime">{t('chime')}</SelectItem>
                            </SelectContent>
                          </Select>
                          <Button variant="outline" size="icon" className="h-9 w-9" disabled={settingsState.notificationSound === 'none'} onClick={() => playNotificationSound(settingsState.notificationSound)}>
                            <Volume2 className="w-4 h-4" />
                          </Button>
                        </div>
                      </div>

                    </div>
                  )}

                  {activeSettingsTab === 'contact' && (
                    <div className="rounded-2xl border border-border bg-muted/60 p-4 md:p-6 dark:bg-muted/30">
                      <p className="mb-3 text-sm font-semibold text-foreground">Thành (ThànhBicycle)</p>
                      <div className="space-y-3">
                        <a
                          href="https://www.facebook.com/ThanhBicycle2406"
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center gap-3 rounded-xl border border-border bg-background p-3 transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <Facebook className="h-5 w-5 text-[#1877F2]" aria-hidden="true" />
                          <span className="text-sm font-medium text-foreground">Facebook</span>
                        </a>
                        <a
                          href="https://mail.google.com/mail/?view=cm&fs=1&to=thanhbicycle2k5@gmail.com"
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center gap-3 rounded-xl border border-border bg-background p-3 transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <Mail className="h-5 w-5 text-[#EA4335]" aria-hidden="true" />
                          <span className="truncate text-sm font-medium text-foreground">thanhbicycle2k5@gmail.com</span>
                        </a>
                        <a
                          href="tel:0818657551"
                          className="flex items-center gap-3 rounded-xl border border-border bg-background p-3 transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <Phone className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
                          <span className="text-sm font-medium text-foreground">0818657551</span>
                        </a>
                      </div>
                    </div>
                  )}

                  {activeSettingsTab === 'account' && (
                    <div className="space-y-4">
                      <div className="rounded-2xl border border-border bg-muted/60 p-4 dark:bg-muted/30 md:p-6">
                        <div className="space-y-3">
                          <Label htmlFor="display-name" className="text-foreground">{t('displayName')}</Label>
                          <Input
                            id="display-name"
                            value={displayNameDraft}
                            maxLength={40}
                            onChange={(event) => setDisplayNameDraft(event.target.value)}
                          />
                          <p className="text-xs text-muted-foreground">{t('displayNameHelp')}</p>
                          <div className="flex justify-end">
                            <Button
                              type="button"
                              disabled={displayNameDraft.trim() === settingsState.displayName.trim()}
                              onClick={() => setIsDisplayNameSaveConfirmOpen(true)}
                            >
                              {t('save')}
                            </Button>
                          </div>
                        </div>
                      </div>

                      <div className="rounded-2xl border border-border bg-muted/60 p-4 dark:bg-muted/30 md:p-6">
                        {user ? (
                          <div className="flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-3">
                            <img src={user.photoURL || ''} className="w-12 h-12 rounded-full flex-shrink-0" />
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-semibold truncate">{user.displayName}</p>
                              <p className="text-xs opacity-70 dark:opacity-80 truncate">{user.email}</p>
                            </div>
                            <Button variant="outline" size="sm" onClick={() => { void handleLogout(); }} className="flex-shrink-0 whitespace-nowrap">{t('signOut')}</Button>
                          </div>
                        ) : (
                          <Button
                            disabled={loginLoading}
                            onClick={async () => {
                              setLoginLoading(true);
                              try {
                                await signInWithGoogle();
                              } catch (err: any) {
                                toast.error(err.message || "Đăng nhập thất bại");
                              } finally {
                                setLoginLoading(false);
                              }
                            }}
                            className="w-full bg-[#107C41] hover:bg-[#0d6435] text-white"
                          >
                            {loginLoading && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                            {t('signIn')}
                          </Button>
                        )}
                      </div>
                      {user && (
                        <section className="rounded-2xl border border-border bg-muted/40 p-4 text-xs dark:bg-muted/20" aria-label={t('syncDiagnostics')}>
                          <h3 className="mb-3 text-sm font-semibold text-foreground">{t('syncDiagnostics')}</h3>
                          <dl className="grid gap-2 sm:grid-cols-[10rem_1fr]">
                            <dt className="text-muted-foreground">{t('userId')}</dt>
                            <dd className="break-all font-mono">{activeUid || t('none')}</dd>
                            <dt className="text-muted-foreground">{t('networkStatus')}</dt>
                            <dd>{isOnline ? t('online') : t('offline')}</dd>
                            <dt className="text-muted-foreground">{t('pendingSync')}</dt>
                            <dd>{pendingSyncScopes.length ? pendingSyncScopes.join(', ') : t('none')}</dd>
                            <dt className="text-muted-foreground">{t('pendingPlanOperations')}</dt>
                            <dd>
                              {pendingPlanOperations.length} ({pendingOperationCounts.create} create · {pendingOperationCounts.update} update · {pendingOperationCounts.delete} delete)
                            </dd>
                            <dt className="text-muted-foreground">{t('lastSuccessfulSync')}</dt>
                            <dd>{lastSyncedAt ? new Date(lastSyncedAt).toLocaleString(settingsState.language === 'vi' ? 'vi-VN' : 'en-US') : t('none')}</dd>
                            <dt className="text-muted-foreground">{t('lastFirestoreError')}</dt>
                            <dd className="break-words text-destructive">
                              {lastFirestoreError
                                ? `${lastFirestoreErrorAt ? new Date(lastFirestoreErrorAt).toLocaleString(settingsState.language === 'vi' ? 'vi-VN' : 'en-US') : ''} ${lastFirestoreError}`
                                : t('none')}
                            </dd>
                          </dl>
                        </section>
                      )}
                    </div>
                  
                  )}
                  </div>
                </main>
              </div>
            </SettingsErrorBoundary>
        </DialogContent>}
      </Dialog>

      <Dialog
        open={isSettingsCloseConfirmOpen}
        onOpenChange={(open) => {
          if (!open) setIsSettingsCloseConfirmOpen(false);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t('unsavedBackgroundTitle')}</DialogTitle>
            <DialogDescription>{t('unsavedBackgroundDescription')}</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col-reverse justify-end gap-2 sm:flex-row">
            <Button
              type="button"
              variant="ghost"
              className="text-destructive hover:bg-destructive/10 hover:text-destructive"
              onClick={() => {
                setIsSettingsCloseConfirmOpen(false);
                setIsSettingsOpen(false);
              }}
            >
              {t('discardChanges')}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsSettingsCloseConfirmOpen(false)}
            >
              {t('continueEditing')}
            </Button>
            <Button
              type="button"
              className="bg-[#107C41] text-white hover:bg-[#0d6435]"
              onClick={() => {
                saveScheduleDraft();
                setIsSettingsCloseConfirmOpen(false);
                setIsSettingsOpen(false);
              }}
            >
              {t('saveAndClose')}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={isDisplayNameSaveConfirmOpen} onOpenChange={setIsDisplayNameSaveConfirmOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{t('confirmDisplayNameSaveTitle')}</DialogTitle>
            <DialogDescription>
              {t('confirmDisplayNameSaveDescription', { name: displayNameDraft.trim() || 'bạn' })}
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setDisplayNameDraft(settingsState.displayName);
                setIsDisplayNameSaveConfirmOpen(false);
              }}
            >
              {t('cancel')}
            </Button>
            <Button
              type="button"
              onClick={() => {
                handleUpdateSettings({ displayName: displayNameDraft.trim() });
                setIsDisplayNameSaveConfirmOpen(false);
                toast.success(t('displayNameSaved'));
              }}
            >
              {t('save')}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {isSummaryOpen && (
        <AnnualSummaryDialog
          open={isSummaryOpen}
          initialYear={getISOWeekYear(selectedWeekStart)}
          plans={plans}
          language={settingsState.language}
          noteSurfaceColor={noteSurfaceColor}
          onOpenChange={setIsSummaryOpen}
          onSelectWeek={handleSelectSummaryWeek}
        />
      )}
      {isCosmicOpen && (
        <React.Suspense fallback={<div className="fixed inset-0 z-[200] grid place-items-center bg-[#030615] text-sm text-cyan-100">{settingsState.language === 'vi' ? 'Đang mở vũ trụ...' : 'Opening universe...'}</div>}>
          <LazyCosmicJourney
            unlockedStars={cosmicStarCount}
            unlockedLevelStars={cosmicStarCount > 0 ? catLevel : 0}
            starProgressKey={activeUid ?? 'local'}
            catLevel={catLevel}
            levelProgress={catLevelProgress}
            language={settingsState.language}
            pomodoroRunning={pomodoroRunning}
            pomodoroHasStarted={pomodoroHasStarted}
            pomodoroSecondsLeft={pomodoroSecondsLeft}
            pomodoroMode={pomodoroMode}
            onTogglePomodoro={toggleCosmicPomodoro}
            onResetPomodoro={resetCosmicPomodoro}
            onSwitchPomodoroMode={switchCosmicPomodoroMode}
            onClose={closeCosmicJourney}
          />
        </React.Suspense>
      )}
      {isQuizOpen && (
        <React.Suspense fallback={<div className="fixed inset-0 z-[120] grid place-items-center bg-background text-sm font-semibold text-muted-foreground">{settingsState.language === 'vi' ? 'Đang mở trò chơi...' : 'Loading game...'}</div>}>
          <LazyQuizGame
            language={settingsState.language}
            catColor={settingsState.catColor ?? 'yellow'}
            onClose={() => setIsQuizOpen(false)}
          />
        </React.Suspense>
      )}
    </div>
  );
}
