export type Person = { name: string; avatar: string; color: string };
export type Message = { who: string; mine: boolean; time: string; minute: number; day: string; text?: string; photo?: string; album?: string[] };
/** One line: who (w - waxe, other letters - people), time, then text. @name - photo, @a+b+c - album, the words after it are the caption. */
export const talk = (days: [string, string][]): Message[] => days.flatMap(([day, lines]) => lines.trim().split('\n').map((line) => message(day, line)));
export function message(day: string, line: string): Message {
  const [, who, time, rest] = /^(\S) (\d\d:\d\d) (.+)$/.exec(line.trim())!, [h, m] = time.split(':').map(Number);
  const base = { who, mine: who === 'w', time, minute: h * 60 + m, day }, media = /^@([\w+]+) ?(.*)$/.exec(rest);
  if (!media) return { ...base, text: rest };
  const ids = media[1].split('+');
  return { ...base, ...(ids.length > 1 ? { album: ids } : { photo: ids[0] }), text: media[2] || undefined };
}

export const CHAT: { name: string; avatar: string; status: string; people?: Record<string, Person>; messages: Message[] } = {
  name: 'Leo Hart', avatar: 'leo', status: 'online', messages: talk([
    ['Today', `
      l 13:46 The second version of the menu is in the folder, have a look when you can
      w 13:52 Thanks, opening it now
      w 14:10 Much better. I left two notes on the last page
      l 14:16 I'll fix them today
      l 14:20 Is the review call still on?
      w 14:22 Yes, I just need to move it`]]),
};
/** Comes when the draft is already written. */
export const NEWS = "l 14:24 Fine, but I'm away on Monday";
export const DRAFT = 'Can we move the call to Monday or Tuesday morning please';
