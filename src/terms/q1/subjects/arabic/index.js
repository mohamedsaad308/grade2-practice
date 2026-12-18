import lettersData from './content/letters.json';
import soundsData from './content/sounds.json';
import shapesData from './content/shapes.json';
import wordsData from './content/words.json';
import { shuffle } from '../../../../utils/mathHelpers.js';
import { getItemOutcomes, getCurrentPlayer } from '../../../../player/playerStorage.js';

function sortByAdaptive(items, explicitPlayerId = null, termId = 'q1') {
  const playerId = explicitPlayerId || getCurrentPlayer()?.id;
  const outcomes = getItemOutcomes(playerId, termId, 'arabic');

  const missed = [];
  const unseen = [];
  const mastered = [];
  for (const q of items) {
    const stat = outcomes[q.id];
    if (!stat) {
      unseen.push(q);
    } else if (stat.lastOutcome === 'missed' || (stat.missed > 0 && !stat.firstTry)) {
      missed.push(q);
    } else {
      mastered.push(q);
    }
  }
  return [...shuffle(missed), ...shuffle(unseen), ...shuffle(mastered)];
}

/**
 * Sample adaptive practice questions from quiz.questions (optionally filtered by category),
 * prioritizing missed/unseen items under ('q1', 'arabic').
 */
export function selectArabicPracticeQuestions(quizConfig, practiceConfig, explicitPlayerId = null, termId = 'q1') {
  const allQuestions = Array.isArray(quizConfig?.questions) ? quizConfig.questions : [];
  const categoryPool = practiceConfig?.category
    ? allQuestions.filter((q) => q.category === practiceConfig.category)
    : allQuestions;

  const ordered = sortByAdaptive(categoryPool, explicitPlayerId, termId);
  const count = Math.min(practiceConfig?.questionCount || 10, ordered.length);
  const picked = shuffle(ordered.slice(0, count));

  return picked.map((q) => ({
    ...q,
    type: 'choice',
    topicId: practiceConfig.id,
    topicTitle: practiceConfig.title,
    topicIcon: practiceConfig.icon || '🌙',
    topicHint: q.hint || practiceConfig.hint,
    hint: q.hint || practiceConfig.hint,
    options: shuffle([...(q.options || [])]),
    showExplanationOnCorrect: true,
    explanation: q.explanation || `The correct answer is "${q.answer}".`
  }));
}

/**
 * Sample 10 stratified quiz questions balancing all categories in a section,
 * prioritizing missed/unseen items under ('q1', 'arabic').
 */
export function selectArabicQuizQuestions(quizConfig, categories = [], explicitPlayerId = null, termId = 'q1') {
  const allQuestions = Array.isArray(quizConfig?.questions) ? quizConfig.questions : [];
  const cats = categories.length > 0
    ? categories
    : [...new Set(allQuestions.map((q) => q.category).filter(Boolean))];

  const chosen = [];
  const chosenIds = new Set();

  if (cats.length > 0) {
    const perCategory = Math.max(1, Math.floor(10 / cats.length));
    for (const cat of cats) {
      const catPool = sortByAdaptive(
        allQuestions.filter((q) => q.category === cat),
        explicitPlayerId,
        termId
      );
      for (const q of catPool.slice(0, perCategory)) {
        chosen.push(q);
        chosenIds.add(q.id);
      }
    }
  }

  const remainingPool = sortByAdaptive(
    allQuestions.filter((q) => !chosenIds.has(q.id)),
    explicitPlayerId,
    termId
  );
  const needed = Math.max(0, 10 - chosen.length);
  const finalTen = shuffle([...chosen, ...remainingPool.slice(0, needed)]);

  return finalTen.map((q) => ({
    ...q,
    type: 'choice',
    topicId: quizConfig.id,
    topicTitle: quizConfig.title,
    topicIcon: quizConfig.icon || '🏆',
    topicHint: q.hint || quizConfig.hint,
    hint: q.hint || quizConfig.hint,
    options: shuffle([...(q.options || [])]),
    showExplanationOnCorrect: true,
    explanation: q.explanation || `The correct answer is "${q.answer}".`
  }));
}

/**
 * Turn a structured Arabic section JSON into interactive Lessons + Games,
 * Practice sets, and a Section Final Quiz.
 */
export function createArabicSectionTopics(sectionData, quizCategories = []) {
  const weekId = sectionData.weekId || 'ar_section';
  const weekTitle = sectionData.weekTitle || 'Arabic';
  const weekSubtitle = sectionData.weekSubtitle || '';
  const sectionIcon = sectionData.sectionIcon || '🌙';

  const topics = [];

  for (const lesson of sectionData.lessons || []) {
    topics.push({
      id: lesson.id,
      weekId,
      weekTitle,
      weekSubtitle,
      sectionIcon,
      mode: 'lesson',
      title: lesson.title,
      icon: lesson.icon || sectionIcon,
      description: lesson.description,
      hint: lesson.hint,
      cardCount: (lesson.cards || []).length,
      lessonData: lesson,
      levels: [1]
    });
  }

  if (sectionData.quiz && Array.isArray(sectionData.practices)) {
    for (const practice of sectionData.practices) {
      const poolSize = (sectionData.quiz.questions || []).filter(
        (q) => !practice.category || q.category === practice.category
      ).length;
      const sessionCount = Math.min(practice.questionCount || 10, poolSize || 10);
      topics.push({
        id: practice.id,
        weekId,
        weekTitle,
        weekSubtitle,
        sectionIcon,
        mode: 'practice',
        practiceLabel: practice.practiceLabel || 'Arabic Practice',
        title: practice.title,
        icon: practice.icon || '✏️',
        description: practice.description,
        hint: practice.hint,
        questionCount: sessionCount,
        totalPoolSize: poolSize,
        practiceData: practice,
        levels: [1],
        getQuestions(level = 1, playerId = null, termId = 'q1') {
          return selectArabicPracticeQuestions(sectionData.quiz, practice, playerId, termId);
        }
      });
    }
  }

  if (sectionData.quiz) {
    const quiz = sectionData.quiz;
    topics.push({
      id: quiz.id,
      weekId,
      weekTitle,
      weekSubtitle,
      sectionIcon,
      mode: 'quiz',
      title: quiz.title,
      icon: quiz.icon || '🏆',
      description: quiz.description,
      hint: quiz.hint,
      questionCount: 10,
      quizData: quiz,
      levels: [1],
      getQuestions(level = 1, playerId = null, termId = 'q1') {
        return selectArabicQuizQuestions(quiz, quizCategories, playerId, termId);
      }
    });
  }

  return topics;
}

export default {
  id: 'arabic',
  title: 'Arabic',
  icon: '🌙',
  color: '#059669',
  lightColor: '#ECFDF5',
  sectionPicker: true,
  description: 'Interactive Arabic journey: 28 Letters, Letter Sounds & Harakat, Letter Shapes, and First Words!',
  topics: [
    ...createArabicSectionTopics(lettersData, ['letters_1', 'letters_2', 'letters_3', 'letters_4']),
    ...createArabicSectionTopics(soundsData, ['short_vowels', 'sukun_long']),
    ...createArabicSectionTopics(shapesData, ['positions', 'one_hand']),
    ...createArabicSectionTopics(wordsData, ['blending', 'vocabulary'])
  ]
};
