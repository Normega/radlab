import { useState, useCallback } from 'react';
import { categories } from '../data/categories';
import { logisticPercentile, FLUENCY_MIDPOINT, FLUENCY_K } from '../constants';
import { matchCategoryWord, normalize } from '../fluencyMatch';

function pickCategory() {
  const keys = Object.keys(categories);
  return keys[Math.floor(Math.random() * keys.length)];
}

export function useFluency() {
  const [categoryKey]   = useState(() => pickCategory());
  const [score, setScore]       = useState(0);
  const [submitted, setSubmitted] = useState([]); // canonical whitelist words accepted
  const [input, setInput]       = useState('');
  const [feedback, setFeedback] = useState(null); // null | 'valid' | 'invalid' | 'duplicate'

  const category = categories[categoryKey];
  const wordList = category?.words ?? [];

  const submit = useCallback((raw) => {
    const guess = normalize(raw);
    if (!guess) return null;

    const match = matchCategoryWord(guess, wordList);

    if (!match) {
      setFeedback('invalid');
      setTimeout(() => setFeedback(null), 1200);
      setInput('');
      return 'invalid';
    }

    // Check if canonical form already accepted
    if (submitted.includes(match)) {
      setFeedback('duplicate');
      setTimeout(() => setFeedback(null), 1200);
      setInput('');
      return 'duplicate';
    }

    setSubmitted(prev => [...prev, match]);
    setScore(s => s + 1);
    setFeedback('valid');
    setTimeout(() => setFeedback(null), 800);
    setInput('');
    return 'valid';
  }, [submitted, wordList]);

  const percentile = logisticPercentile(score, FLUENCY_MIDPOINT, FLUENCY_K);

  return {
    score, percentile,
    categoryKey,
    categoryLabel: category?.label ?? '',
    submitted,
    input, setInput,
    feedback,
    submit,
  };
}
