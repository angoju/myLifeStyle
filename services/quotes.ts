import { QuoteResponse } from '../types';

// Short public-domain sayings and proverbs. One is picked per day (and per part of day),
// so the card changes every day without any network call.
const QUOTES: Record<'morning' | 'afternoon' | 'evening' | 'night', QuoteResponse[]> = {
  morning: [
    { quote: 'Early to bed and early to rise makes a man healthy, wealthy, and wise.', author: 'Benjamin Franklin' },
    { quote: 'Well begun is half done.', author: 'Aristotle' },
    { quote: 'The journey of a thousand miles begins with a single step.', author: 'Lao Tzu' },
    { quote: 'Every morning we are born again. What we do today matters most.', author: 'Buddha' },
    { quote: 'Lose an hour in the morning, and you will spend all day looking for it.', author: 'Richard Whately' },
    { quote: 'An early-morning walk is a blessing for the whole day.', author: 'Henry David Thoreau' },
    { quote: 'Do what you can, with what you have, where you are.', author: 'Theodore Roosevelt' },
    { quote: 'Each morning sees some task begun, each evening sees it close.', author: 'Henry W. Longfellow' },
    { quote: 'It is health that is real wealth, and not pieces of gold and silver.', author: 'Mahatma Gandhi' },
    { quote: 'The secret of getting ahead is getting started.', author: 'Proverb' },
  ],
  afternoon: [
    { quote: 'We are what we repeatedly do.', author: 'after Aristotle' },
    { quote: 'Little by little, one travels far.', author: 'Spanish proverb' },
    { quote: 'It does not matter how slowly you go, as long as you do not stop.', author: 'Confucius' },
    { quote: 'Small deeds done are better than great deeds planned.', author: 'Peter Marshall' },
    { quote: 'Patience and perseverance have a magical effect.', author: 'John Quincy Adams' },
    { quote: 'Drop by drop is the water pot filled.', author: 'Buddha' },
    { quote: 'Energy and persistence conquer all things.', author: 'Benjamin Franklin' },
    { quote: 'Take care of your body. It is the only place you have to live.', author: 'Jim Rohn' },
    { quote: 'Action is the foundational key to all success.', author: 'Pablo Picasso' },
    { quote: 'The best time to plant a tree was twenty years ago. The second best time is now.', author: 'Proverb' },
  ],
  evening: [
    { quote: 'Finish each day and be done with it. You have done what you could.', author: 'Ralph Waldo Emerson' },
    { quote: 'Rest when you are weary. Refresh and renew yourself.', author: 'Ralph Marston' },
    { quote: 'What you do every day matters more than what you do once in a while.', author: 'Proverb' },
    { quote: 'Discipline is the bridge between goals and accomplishment.', author: 'Jim Rohn' },
    { quote: 'A good laugh and a long sleep are the best cures.', author: 'Irish proverb' },
    { quote: 'Success is the sum of small efforts, repeated day in and day out.', author: 'Robert Collier' },
    { quote: 'Be not afraid of growing slowly; be afraid only of standing still.', author: 'Chinese proverb' },
    { quote: 'Each day provides its own gifts.', author: 'Marcus Aurelius' },
    { quote: 'Gratitude turns what we have into enough.', author: 'Proverb' },
    { quote: 'He who has health has hope, and he who has hope has everything.', author: 'Arabian proverb' },
  ],
  night: [
    { quote: 'Sleep is the best meditation.', author: 'Dalai Lama' },
    { quote: 'Tomorrow is a new day; begin it well and serenely.', author: 'Ralph Waldo Emerson' },
    { quote: 'A well-spent day brings happy sleep.', author: 'Leonardo da Vinci' },
    { quote: 'Even the darkest night will end and the sun will rise.', author: 'Victor Hugo' },
    { quote: 'Calm mind brings inner strength and self-confidence.', author: 'Dalai Lama' },
    { quote: 'Rest is not idleness.', author: 'John Lubbock' },
    { quote: 'Let today’s effort be tomorrow’s habit.', author: 'Daily Coach' },
    { quote: 'Peace comes from within. Do not seek it without.', author: 'Buddha' },
  ],
};

export type DayPart = keyof typeof QUOTES;

export const dayPartOf = (d = new Date()): DayPart => {
  const h = d.getHours();
  if (h >= 4 && h < 12) return 'morning';
  if (h >= 12 && h < 17) return 'afternoon';
  if (h >= 17 && h < 21) return 'evening';
  return 'night';
};

// Auto theme: light from 6:00 AM, dark from 6:30 PM.
export const isNightNow = (d = new Date()) => {
  const m = d.getHours() * 60 + d.getMinutes();
  return m < 6 * 60 || m >= 18 * 60 + 30;
};

export const greetingFor = (part: DayPart) =>
  part === 'morning' ? 'Good morning' : part === 'afternoon' ? 'Good afternoon' : part === 'evening' ? 'Good evening' : 'Good night';

// Same quote all day for a given part of day; a different one tomorrow.
export const quoteOfTheDay = (d = new Date(), part: DayPart = dayPartOf(d)): QuoteResponse => {
  const list = QUOTES[part];
  const dayNumber = Math.floor(new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() / 86400000);
  return list[dayNumber % list.length];
};
