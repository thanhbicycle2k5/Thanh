import * as React from 'react';
import { ChevronDown, X } from 'lucide-react';
import { DynamicCat } from './DynamicCat';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { CatColor, Language, Theme } from '../types';

interface CatGuideProps {
  open: boolean;
  onClose: () => void;
  theme: Theme;
  language: Language;
  catColor: CatColor;
}

const LEGACY_CHAT_CACHE_KEY = 'scheduly-ai-cache-v2';

const guideContent = {
  vi: {
    title: 'Mèo hướng dẫn',
    subtitle: 'Cùng khám phá cách sử dụng Task2Goal',
    intro: 'Chọn một mục để xem hướng dẫn từng bước.',
    categories: [
      {
        title: 'Hoàn thành task',
        steps: [
          'Nhấn đúp vào task để đánh dấu hoàn thành; task sẽ chuyển sang màu xanh.',
          'Nhấn đúp task màu xanh một lần nữa để đưa task về màu vàng.',
          'Với task quá hạn màu xám, nhấn đúp rồi chọn Hoàn thành hoặc Không thực hiện; chọn Không thực hiện sẽ gạch ngang task.',
        ],
      },
      {
        title: 'Tạo, sửa và xóa task',
        steps: [
          'Chọn một ô trống trên lịch để tạo task mới.',
          'Nhập tên task, thời gian và các thông tin cần thiết rồi lưu lại.',
          'Chạm task để mở phần chỉnh sửa; dùng biểu tượng thùng rác để xóa task.',
        ],
      },
      {
        title: 'Lặp lại task',
        steps: [
          'Mở phần chỉnh sửa task và chọn chế độ áp dụng.',
          'Chọn lặp theo ngày hoặc theo tuần, sau đó chọn ngày và khoảng thời gian áp dụng.',
          'Lưu thay đổi để tạo các task lặp trong lịch.',
        ],
      },
      {
        title: 'Xem và di chuyển lịch',
        steps: [
          'Dùng nút mũi tên để chuyển tuần; chọn “Hôm nay” để quay lại tuần hiện tại.',
          'Chọn chế độ xem lịch thường hoặc chuyên nghiệp để đổi cách hiển thị.',
          'Trên điện thoại, vuốt ngang lịch để chuyển giữa các tuần.',
        ],
      },
      {
        title: 'Pomodoro, đồng hồ và báo thức',
        steps: [
          'Mở biểu tượng đồng hồ để xem bộ đếm Pomodoro và đồng hồ.',
          'Chọn thời lượng rồi bắt đầu bộ đếm; có thể tạm dừng hoặc đặt lại.',
          'Tạo báo thức trong phần đồng hồ; khi báo thức reo, chọn báo lại nếu cần.',
        ],
      },
      {
        title: 'Nhắc nhở, âm thanh và giao diện',
        steps: [
          'Mở Cài đặt để bật nhắc nhở task và chọn âm thanh thông báo.',
          'Tùy chỉnh nhạc nền, giao diện sáng/tối, ngôn ngữ và màu mèo.',
          'Trong phần giao diện, bạn cũng có thể thay đổi hình nền lịch.',
        ],
      },
      {
        title: 'Tài khoản và đồng bộ',
        steps: [
          'Đăng nhập Google để đồng bộ task và cài đặt giữa các thiết bị.',
          'Khi lịch đã sẵn sàng, dùng chức năng chia sẻ để gửi lịch cho người khác.',
          'Task và ghi chú riêng tư chỉ được chia sẻ khi bạn chủ động tạo liên kết chia sẻ.',
        ],
      },
      {
        title: 'Ghi chú và tiện ích khác',
        steps: [
          'Dùng ghi chú nhanh hoặc ghi chú theo tuần để lưu ý tưởng và kế hoạch.',
          'Mở bảng xếp hạng để xem tiến độ; nhấn đúp mèo để mở hướng dẫn này.',
          'Vuốt mèo sang trái để mở trò đố vui.',
        ],
      },
    ],
    close: 'Đóng hướng dẫn',
  },
  en: {
    title: 'Cat Guide',
    subtitle: 'Learn how to use Task2Goal',
    intro: 'Choose a section to see step-by-step instructions.',
    categories: [
      {
        title: 'Complete a task',
        steps: [
          'Double-click a task to mark it complete; it turns green.',
          'Double-click a green task again to change it back to yellow.',
          'For an overdue gray task, double-click it and choose Completed or Not performed; choosing Not performed crosses it out.',
        ],
      },
      {
        title: 'Create, edit, and delete tasks',
        steps: [
          'Select an empty calendar cell to create a task.',
          'Enter the task name, time, and other details, then save.',
          'Click a task to edit it; use the trash icon to delete it.',
        ],
      },
      {
        title: 'Repeat a task',
        steps: [
          'Open a task for editing and choose an apply mode.',
          'Choose daily or weekly repetition, then select the days and date range.',
          'Save to add the repeated tasks to your schedule.',
        ],
      },
      {
        title: 'View and navigate your schedule',
        steps: [
          'Use the arrow buttons to change weeks; select “Today” to return to the current week.',
          'Switch between the normal and professional schedule views.',
          'On mobile, swipe horizontally across the schedule to change weeks.',
        ],
      },
      {
        title: 'Pomodoro, clock, and alarms',
        steps: [
          'Open the clock icon to access the Pomodoro timer and clock.',
          'Choose a duration and start the timer; you can pause or reset it.',
          'Create alarms in the clock section; choose snooze when an alarm rings.',
        ],
      },
      {
        title: 'Reminders, sounds, and appearance',
        steps: [
          'Open Settings to enable task reminders and choose a notification sound.',
          'Customize background music, light/dark mode, language, and cat color.',
          'You can also change the calendar background in Appearance settings.',
        ],
      },
      {
        title: 'Account and sync',
        steps: [
          'Sign in with Google to sync tasks and settings across devices.',
          'When your schedule is ready, use the sharing feature to send it to others.',
          'Private tasks and notes are shared only when you create a sharing link.',
        ],
      },
      {
        title: 'Notes and other tools',
        steps: [
          'Use quick notes or weekly notes to save ideas and plans.',
          'Open the leaderboard to review progress; double-click the cat to reopen this guide.',
          'Swipe the cat left to open the quiz.',
        ],
      },
    ],
    close: 'Close guide',
  },
} satisfies Record<Language, {
  title: string;
  subtitle: string;
  intro: string;
  categories: Array<{ title: string; steps: string[] }>;
  close: string;
}>;

export function CatGuide({ open, onClose, theme, language, catColor }: CatGuideProps) {
  const [expandedCategory, setExpandedCategory] = React.useState<number | null>(0);
  const content = guideContent[language];

  React.useEffect(() => {
    try {
      window.localStorage.removeItem(LEGACY_CHAT_CACHE_KEY);
    } catch (error) {
      console.warn('Unable to clear the retired Scheduly AI chat cache:', error);
    }
  }, []);

  React.useEffect(() => {
    if (open) setExpandedCategory(0);
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/45 p-2 backdrop-blur-[3px] sm:p-6"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="cat-guide-title"
        className={cn(
          'flex h-[min(720px,calc(100vh-1rem))] w-full max-w-2xl flex-col overflow-hidden rounded-[28px] border shadow-2xl sm:h-[min(720px,calc(100vh-3rem))]',
          theme === 'dark' ? 'border-white/10 bg-card text-card-foreground' : 'border-[#107C41]/15 bg-white text-slate-900',
        )}
      >
        <header className="flex items-center justify-between border-b border-white/15 bg-[#107C41] px-4 py-3.5 text-white sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <DynamicCat mood="happy" color={catColor} size="sm" className="h-11 w-11 shrink-0" />
            <div className="min-w-0">
              <h2 id="cat-guide-title" className="truncate text-base font-black">{content.title}</h2>
              <p className="truncate text-xs text-white/80">{content.subtitle}</p>
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={content.close}
            onClick={onClose}
            className="shrink-0 text-white hover:bg-white/15 hover:text-white"
          >
            <X className="h-5 w-5" />
          </Button>
        </header>

        <div className="flex-1 overflow-y-auto bg-gradient-to-b from-[#107C41]/[0.035] to-transparent p-4 sm:p-7">
          <p className="mb-5 text-sm opacity-65">{content.intro}</p>
          <ol className="space-y-3">
            {content.categories.map((category, index) => {
              const expanded = expandedCategory === index;
              const panelId = `cat-guide-section-${index + 1}`;

              return (
                <li key={category.title} className="overflow-hidden rounded-2xl border border-current/10 bg-background/70 shadow-sm">
                  <button
                    type="button"
                    aria-expanded={expanded}
                    aria-controls={panelId}
                    onClick={() => setExpandedCategory(expanded ? null : index)}
                    className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition hover:bg-[#107C41]/[0.06]"
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#107C41]/10 text-sm font-black text-[#107C41] dark:text-[#6ee7a5]">
                      {index + 1}
                    </span>
                    <span className="flex-1 text-sm font-bold">{category.title}</span>
                    <ChevronDown className={cn('h-4 w-4 shrink-0 opacity-60 transition-transform', expanded && 'rotate-180')} />
                  </button>
                  {expanded && (
                    <div id={panelId} className="border-t border-current/10 px-4 pb-4 pt-3 sm:pl-[3.75rem]">
                      <ol className="list-decimal space-y-2 pl-5 text-sm leading-6 opacity-80">
                        {category.steps.map((step) => <li key={step} className="pl-1">{step}</li>)}
                      </ol>
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        </div>
      </section>
    </div>
  );
}
