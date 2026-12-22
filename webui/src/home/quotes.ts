export const quotes = [
  { text: 'The readiness is all.', author: 'William Shakespeare', work: 'Hamlet' },
  { text: 'Brevity is the soul of wit.', author: 'William Shakespeare', work: 'Hamlet' },
  { text: 'We know what we are, but know not what we may be.', author: 'William Shakespeare', work: 'Hamlet' },
  { text: 'There is nothing either good or bad, but thinking makes it so.', author: 'William Shakespeare', work: 'Hamlet' },
  { text: 'Our doubts are traitors, and make us lose the good we oft might win, by fearing to attempt.', author: 'William Shakespeare', work: 'Measure for Measure' },
  { text: 'No legacy is so rich as honesty.', author: 'William Shakespeare', work: 'All’s Well That Ends Well' },
  { text: 'One touch of nature makes the whole world kin.', author: 'William Shakespeare', work: 'Troilus and Cressida' },
  { text: 'There is no charm equal to tenderness of heart.', author: 'Jane Austen', work: 'Emma' },
  { text: 'Know your own happiness.', author: 'Jane Austen', work: 'Sense and Sensibility' },
  { text: 'Nothing great was ever achieved without enthusiasm.', author: 'Ralph Waldo Emerson', work: 'Circles' },
  { text: 'The only way to have a friend is to be one.', author: 'Ralph Waldo Emerson', work: 'Friendship' },
  { text: 'Nothing can bring you peace but yourself.', author: 'Ralph Waldo Emerson', work: 'Self-Reliance' },
  { text: 'I am large, I contain multitudes.', author: 'Walt Whitman', work: 'Song of Myself' },
  { text: 'I dwell in Possibility —', author: 'Emily Dickinson', work: 'I dwell in Possibility' },
  { text: 'There is no frigate like a book', author: 'Emily Dickinson', work: 'There is no Frigate like a Book' },
  { text: 'Beauty is truth, truth beauty.', author: 'John Keats', work: 'Ode on a Grecian Urn' },
  { text: 'A thing of beauty is a joy for ever.', author: 'John Keats', work: 'Endymion' },
  { text: 'If Winter comes, can Spring be far behind?', author: 'Percy Bysshe Shelley', work: 'Ode to the West Wind' },
  { text: 'All that we see or seem is but a dream within a dream.', author: 'Edgar Allan Poe', work: 'A Dream Within a Dream' },
  { text: 'Beware of little expenses; a small leak will sink a great ship.', author: 'Benjamin Franklin', work: 'The Way to Wealth' },
] as const;

export function randomQuoteIndex(previous = -1, random = Math.random): number {
  if (previous < 0 || previous >= quotes.length) return Math.floor(random() * quotes.length);
  const next = Math.floor(random() * (quotes.length - 1));
  return next >= previous ? next + 1 : next;
}

export async function onlineQuote(signal: AbortSignal) {
  const response = await fetch('https://dummyjson.com/quotes/random', {
    signal, credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error', cache: 'no-store',
  });
  if (!response.ok) throw Error('Quote unavailable');
  const { quote, author } = await response.json();
  if (typeof quote !== 'string' || !quote.trim() || quote.length > 150 ||
      typeof author !== 'string' || !author.trim() || author.length > 60) throw Error('Invalid quote');
  return { text: quote.trim(), author: author.trim(), work: '' };
}
