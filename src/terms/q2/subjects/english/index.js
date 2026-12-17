import week1Data from './content/week1.json';
import revisionSheetData from './content/revision_sheet.json';
import { shuffle } from '../../../../utils/mathHelpers.js';
import { getItemOutcomes, getCurrentPlayer } from '../../../../player/playerStorage.js';

const QUIZ_CATEGORIES = ['phonics', 'vocabulary', 'nouns', 'agreement'];
const REVISION_SHEET_CATEGORIES = ['verb_agreement', 'proper_nouns', 'fill_blanks', 'noun_types'];

function sortByAdaptive(items, explicitPlayerId = null, termId = 'q2') {
  const playerId = explicitPlayerId || getCurrentPlayer()?.id;
  const outcomes = getItemOutcomes(playerId, termId, 'english');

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
 * Sample 10 adaptive practice questions from a single category inside quiz.questions,
 * prioritizing missed/unseen items and shuffling both question order and option order.
 */
export function selectPracticeCategoryQuestions(quizConfig, practiceConfig, explicitPlayerId = null, termId = 'q2') {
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
    topicIcon: practiceConfig.icon || '✏️',
    topicHint: q.hint || practiceConfig.hint,
    hint: q.hint || practiceConfig.hint,
    options: shuffle([...(q.options || [])]),
    showExplanationOnCorrect: true,
    explanation: q.explanation || `The correct answer is "${q.answer}".`
  }));
}

/**
 * Sample 10 random quiz questions with AT LEAST 2 from each category,
 * prioritizing missed/unseen items inside ('q2', 'english') and shuffling
 * both question order and option order.
 */
function selectAdaptiveQuizQuestions(quizConfig, categories, explicitPlayerId = null, termId = 'q2') {
  const allQuestions = Array.isArray(quizConfig?.questions) ? quizConfig.questions : [];

  const chosen = [];
  const chosenIds = new Set();

  // Guarantee at least 2 questions from each category
  for (const cat of categories) {
    const catPool = sortByAdaptive(
      allQuestions.filter((q) => q.category === cat),
      explicitPlayerId,
      termId
    );
    const picks = catPool.slice(0, 2);
    for (const q of picks) {
      chosen.push(q);
      chosenIds.add(q.id);
    }
  }

  // Fill remaining slots (up to 10 total) adaptively from remaining questions
  const remainingPool = sortByAdaptive(
    allQuestions.filter((q) => !chosenIds.has(q.id)),
    explicitPlayerId,
    termId
  );
  const needed = Math.max(0, 10 - chosen.length);
  const extras = remainingPool.slice(0, needed);

  const finalTen = shuffle([...chosen, ...extras]);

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

export function selectWeekQuizQuestions(quizConfig, explicitPlayerId = null, termId = 'q2') {
  return selectAdaptiveQuizQuestions(quizConfig, QUIZ_CATEGORIES, explicitPlayerId, termId);
}

export function selectRevisionSheetQuizQuestions(quizConfig, explicitPlayerId = null, termId = 'q2') {
  return selectAdaptiveQuizQuestions(quizConfig, REVISION_SHEET_CATEGORIES, explicitPlayerId, termId);
}

/**
 * Helper to turn any structured week/revision JSON file into clickable Q2 English
 * worksheet practice & quiz topics.
 */
function buildSectionTopics(sectionData, quizSelector, practiceLabelFallback = null) {
  const weekId = sectionData.weekId || 'week1';
  const weekTitle = sectionData.weekTitle || 'Week 1';
  const weekSubtitle = sectionData.weekSubtitle || '';

  const topics = [];

  if (sectionData.quiz && Array.isArray(sectionData.practices)) {
    sectionData.practices.forEach((practice) => {
      const poolSize = (sectionData.quiz.questions || []).filter(
        (q) => !practice.category || q.category === practice.category
      ).length;
      const sessionCount = Math.min(practice.questionCount || 10, poolSize || 10);
      topics.push({
        id: practice.id,
        weekId,
        weekTitle,
        weekSubtitle,
        mode: 'practice',
        ...(practice.practiceLabel || practiceLabelFallback
          ? { practiceLabel: practice.practiceLabel || practiceLabelFallback }
          : {}),
        title: practice.title,
        icon: practice.icon || '✏️',
        description: practice.description,
        hint: practice.hint,
        questionCount: sessionCount,
        totalPoolSize: poolSize,
        practiceData: practice,
        levels: [1],
        getQuestions(level = 1, playerId = null, termId = 'q2') {
          return selectPracticeCategoryQuestions(sectionData.quiz, practice, playerId, termId);
        }
      });
    });
  }

  if (sectionData.quiz) {
    const quiz = sectionData.quiz;
    topics.push({
      id: quiz.id,
      weekId,
      weekTitle,
      weekSubtitle,
      mode: 'quiz',
      title: quiz.title,
      icon: quiz.icon || '🏆',
      description: quiz.description,
      hint: quiz.hint,
      questionCount: 10,
      quizData: quiz,
      levels: [1],
      getQuestions(level = 1, playerId = null, termId = 'q2') {
        return quizSelector(quiz, playerId, termId);
      }
    });
  }

  return topics;
}

export function createWeekTopics(weekData = week1Data) {
  return buildSectionTopics(weekData, selectWeekQuizQuestions);
}

export function createRevisionSheetTopics(data = revisionSheetData) {
  return buildSectionTopics(data, selectRevisionSheetQuizQuestions, 'Q2 Revision Sheet');
}

/**
 * Q2 English Subject
 * Active with Week 1 and Q2 Revision Sheet!
 */
export default {
  id: 'english',
  title: 'English',
  icon: '📚',
  color: '#EC4899',
  lightColor: '#FDF2F8',
  description: 'Week 1 & Q2 Revision Sheet — Verb Agreement, Proper Nouns, Vocabulary & Identifying Nouns!',
  topics: [
    ...createWeekTopics(week1Data),
    ...createRevisionSheetTopics(revisionSheetData)
  ]
};
