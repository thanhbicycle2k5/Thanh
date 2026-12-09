export interface CatGreeting {
  id: number;
  text: string;
}

export const CAT_GREETING_COOLDOWN_MS = 60 * 60 * 1000;

export function shouldShowCatGreeting(lastShownAt: number | null, now: number): boolean {
  return lastShownAt === null
    || !Number.isFinite(lastShownAt)
    || !Number.isFinite(now)
    || now - lastShownAt >= CAT_GREETING_COOLDOWN_MS;
}

const greetingOpeners = [
  {
    welcomeVi: 'Chào {name}, mình rất vui được gặp bạn hôm nay!',
    welcomeEn: 'Hi {name}, I am so happy to see you today!',
    returningVi: 'Mừng {name} quay lại, mình nhớ bạn đó!',
    returningEn: 'Welcome back, {name}! I missed you!',
  },
  {
    welcomeVi: 'Xin chào {name}, một ngày mới có bạn thật vui!',
    welcomeEn: 'Hello {name}, it is lovely to start a new day with you!',
    returningVi: 'Chào mừng {name} trở lại, góc nhỏ này vui hẳn lên!',
    returningEn: 'Welcome back, {name}! This little corner feels brighter!',
  },
  {
    welcomeVi: 'Chào {name}, Scheduly đã sẵn sàng đồng hành cùng bạn!',
    welcomeEn: 'Hi {name}, Scheduly is ready to keep you company!',
    returningVi: '{name} quay lại rồi! Mèo vui quá đi mất!',
    returningEn: '{name} is back! I could not be happier!',
  },
  {
    welcomeVi: 'Gặp bạn rồi, {name}! Mèo gửi bạn một cái meo thật thân thiện.',
    welcomeEn: 'There you are, {name}! Here is a friendly meow just for you.',
    returningVi: 'Mình chờ bạn nãy giờ đó, {name}. Mừng bạn quay lại!',
    returningEn: 'I have been waiting for you, {name}. Welcome back!',
  },
  {
    welcomeVi: 'Chào {name}, mong hôm nay sẽ dịu dàng với bạn nhé!',
    welcomeEn: 'Hello {name}, I hope today treats you kindly!',
    returningVi: 'Vui quá, {name} lại ghé thăm mình rồi!',
    returningEn: 'I am so glad you stopped by again, {name}!',
  },
  {
    welcomeVi: 'Chào bạn {name}, mình cùng bắt đầu theo nhịp riêng nhé!',
    welcomeEn: 'Hi {name}, let us begin at your own pace!',
    returningVi: 'Chào {name}, thật vui khi lại được gặp bạn!',
    returningEn: 'Hello {name}, it is wonderful to see you again!',
  },
  {
    welcomeVi: '{name} ơi, mèo đồng hành đã có mặt đây rồi!',
    welcomeEn: '{name}, your cat companion is right here!',
    returningVi: 'Bạn quay lại rồi, {name}! Mèo đã để dành chỗ cho bạn.',
    returningEn: 'You are back, {name}! I saved you a cozy spot.',
  },
  {
    welcomeVi: 'Một lời chào ấm áp gửi đến {name} nè!',
    welcomeEn: 'A warm hello is waiting here for you, {name}!',
    returningVi: '{name} trở lại làm mình vui cả ngày luôn!',
    returningEn: 'Having you back, {name}, just made my day!',
  },
  {
    welcomeVi: 'Chào {name}, mình cùng tạo một ngày thật dễ chịu nhé!',
    welcomeEn: 'Hi {name}, let us make today a little brighter!',
    returningVi: 'Mèo vui khi được gặp lại {name}. Chào mừng bạn!',
    returningEn: 'I am glad to see you again, {name}. Welcome back!',
  },
  {
    welcomeVi: 'Xin chào {name}, cảm ơn bạn đã ghé qua nhé!',
    welcomeEn: 'Hello {name}, thanks for stopping by!',
    returningVi: 'Lại được ở bên {name} rồi, mèo thích lắm!',
    returningEn: 'I get to spend time with you again, {name}—yay!',
  },
  {
    welcomeVi: 'Chào {name}, hôm nay mình sẽ cùng bạn đi từng bước nhỏ.',
    welcomeEn: 'Hi {name}, we can take today one small step at a time.',
    returningVi: 'Mừng bạn trở lại, {name}. Mình tiếp tục từ đây nhé!',
    returningEn: 'Welcome back, {name}. Let us pick up right here!',
  },
  {
    welcomeVi: 'Meo meo, {name} đến rồi! Chúc bạn có một ngày thật vui.',
    welcomeEn: 'Meow, {name} is here! I hope you have a lovely day.',
    returningVi: 'Meo mừng {name} quay lại! Mình vui lắm đó.',
    returningEn: 'A happy meow for your return, {name}! I am so glad!',
  },
] as const;

const greetingFollowUps = [
  {
    vi: 'Bạn muốn bắt đầu bằng việc gì hôm nay?',
    en: 'What would you like to start with today?',
  },
  {
    vi: 'Cứ thong thả nhé, mình luôn ở đây cổ vũ bạn.',
    en: 'Take your time; I am right here cheering you on.',
  },
  {
    vi: 'Một bước nhỏ cũng đủ để khởi động thật tốt rồi.',
    en: 'One small step is a lovely way to begin.',
  },
  {
    vi: 'Mình cùng xem lịch rồi chọn điều quan trọng nhất nhé.',
    en: 'Let us look at your schedule and choose what matters most.',
  },
  {
    vi: 'Nhớ dành cho bản thân một chút thời gian nghỉ ngơi nữa nha.',
    en: 'Remember to leave a little room for a break too.',
  },
  {
    vi: 'Mèo tin bạn sẽ tìm được nhịp phù hợp của mình.',
    en: 'I know you will find a rhythm that feels right for you.',
  },
  {
    vi: 'Hôm nay không cần hoàn hảo, chỉ cần bắt đầu thôi.',
    en: 'Today does not have to be perfect; just getting started is enough.',
  },
  {
    vi: 'Mình ở đây nếu bạn cần một lời động viên nho nhỏ.',
    en: 'I will be here if you need a little encouragement.',
  },
  {
    vi: 'Cùng biến kế hoạch hôm nay thành những bước thật nhẹ nhàng nhé.',
    en: 'Let us turn today’s plans into gentle, manageable steps.',
  },
  {
    vi: 'Uống một ngụm nước rồi mình bắt đầu cũng được đó.',
    en: 'You can take a sip of water before we get going.',
  },
  {
    vi: 'Mỗi lần bạn quay lại là một lần bạn đang tiếp tục cố gắng.',
    en: 'Every time you return, you are choosing to keep going.',
  },
  {
    vi: 'Mèo sẽ cùng bạn giữ cho ngày hôm nay thật cân bằng.',
    en: 'I will help you keep today feeling balanced.',
  },
] as const;

function buildGreetings(returning: boolean): CatGreeting[] {
  return greetingOpeners.flatMap((opener, openerIndex) => (
    greetingFollowUps.map((followUp, followUpIndex) => ({
      id: (returning ? greetingOpeners.length * greetingFollowUps.length : 0)
        + openerIndex * greetingFollowUps.length
        + followUpIndex,
      text: `${returning ? opener.returningVi : opener.welcomeVi}\n${followUp.vi}\n${returning ? opener.returningEn : opener.welcomeEn}\n${followUp.en}`,
    }))
  ));
}

export const catWelcomeDialogues = buildGreetings(false);
export const catReturnDialogues = buildGreetings(true);

export function getRandomCatGreeting(
  displayName: string,
  returning: boolean,
  lastId?: number,
): CatGreeting {
  const greetings = returning ? catReturnDialogues : catWelcomeDialogues;
  let greeting = greetings[Math.floor(Math.random() * greetings.length)];
  while (greeting.id === lastId) {
    greeting = greetings[Math.floor(Math.random() * greetings.length)];
  }

  const vietnameseName = displayName.trim() || 'bạn';
  const englishName = displayName.trim() || 'friend';
  const [vietnameseGreeting, vietnameseFollowUp, englishGreeting, englishFollowUp] = greeting.text.split('\n');
  return {
    ...greeting,
    text: `${vietnameseGreeting.replaceAll('{name}', vietnameseName)} ${vietnameseFollowUp}\n${englishGreeting.replaceAll('{name}', englishName)} ${englishFollowUp}`,
  };
}
