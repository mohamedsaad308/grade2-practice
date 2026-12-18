import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect, beforeEach } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import {
  cleanTextForSpeech,
  resolveAudioAssetUrl,
  getAudioManifestAssetPath,
  setAudioManifestForTests,
  loadAudioManifest,
  getManifestAudioPath,
  playSpeech,
  playSpeechSequence,
  stopSpeaking
} from '../utils/speech.js';
import { feedbackMessages } from '../feedback/messages.js';
import { getFeedbackAudioText } from '../feedback/feedbackManager.js';
import q1EnglishContent from '../../content-source/q1/english_content.json';
import {
  DEFAULT_TERM_ID,
  terms,
  isSubjectActive,
  getTermById,
  getSubjectsForTerm,
  getSubjectByTermAndId,
  getTopicByTermSubjectAndId
} from '../terms/index.js';
import {
  STORAGE_VERSION,
  STORAGE_KEY,
  LEGACY_STORAGE_KEY_V1,
  clearAllStorage,
  getAppState,
  createPlayer,
  getCurrentPlayer,
  setPlayerLastTerm,
  recordSessionCompletion,
  getPlayerTermStars,
  getPlayerTotalStars,
  getPlayerTopicAccuracyRows,
  resetPlayerProgress,
  recordItemOutcome,
  getItemOutcomes,
  addRecentQuestionSignatures,
  getRecentQuestionSignatures
} from '../player/playerStorage.js';
import {
  resolveRoute,
  buildHomeRoute,
  buildSubjectRoute,
  buildTopicRoute,
  getExitRoute
} from '../utils/routes.js';
import QuestionDispatcher from '../engine/QuestionDispatcher.jsx';
import HomeView from '../views/HomeView.jsx';
import SubjectTopicsView from '../views/SubjectTopicsView.jsx';
import FlashcardLesson, { tokenizeExampleSentence } from '../views/FlashcardLesson.jsx';
import SessionSummary from '../views/SessionSummary.jsx';
import ParentDashboard from '../views/ParentDashboard.jsx';
import revisionSheetData from '../terms/q2/subjects/english/content/revision_sheet.json';
import practiceQuestionsData from '../terms/q2/subjects/english/content/practice_questions.json';
import {
  selectRevisionSheetQuizQuestions,
  selectPracticeQuestionsQuizQuestions,
  selectPracticeCategoryQuestions
} from '../terms/q2/subjects/english/index.js';
import germanWeek1Data from '../terms/q2/subjects/german/content/week1.json';
import {
  selectWeekQuizQuestions as selectGermanWeekQuizQuestions,
  selectPracticeCategoryQuestions as selectGermanPracticeCategoryQuestions
} from '../terms/q2/subjects/german/index.js';
import readingWeek1Data from '../terms/q2/subjects/reading/content/week1.json';
import {
  selectWeekQuizQuestions as selectReadingWeekQuizQuestions,
  selectPracticeCategoryQuestions as selectReadingPracticeCategoryQuestions
} from '../terms/q2/subjects/reading/index.js';
import scienceWeek1Data from '../terms/q2/subjects/science/content/week1.json';
import {
  selectWeekQuizQuestions as selectScienceWeekQuizQuestions,
  selectPracticeCategoryQuestions as selectSciencePracticeCategoryQuestions
} from '../terms/q2/subjects/science/index.js';
import mathRevisionData from '../terms/q2/subjects/math/content/revision.json';
import mathMeasuringData from '../terms/q2/subjects/math/content/measuring.json';
import {
  selectRevisionQuizQuestions as selectMathRevisionQuizQuestions,
  selectMeasuringQuizQuestions as selectMathMeasuringQuizQuestions,
  selectPracticeCategoryQuestions as selectMathPracticeCategoryQuestions
} from '../terms/q2/subjects/math/index.js';
import arabicLettersData from '../terms/q1/subjects/arabic/content/letters.json';
import arabicSoundsData from '../terms/q1/subjects/arabic/content/sounds.json';
import arabicShapesData from '../terms/q1/subjects/arabic/content/shapes.json';
import arabicWordsData from '../terms/q1/subjects/arabic/content/words.json';
import {
  selectArabicPracticeQuestions,
  selectArabicQuizQuestions
} from '../terms/q1/subjects/arabic/index.js';

describe('School Term Registry, Routes, Migration & UI Isolation', () => {
  beforeEach(() => {
    clearAllStorage();
  });

  it('1. loads only Q1 and Q2 terms in the registry (no Q3/Q4)', () => {
    expect(terms.map((t) => t.id)).toEqual(['q1', 'q2']);
    expect(getTermById('q1').shortName).toBe('Q1');
    expect(getTermById('q1').title).toBe('First Quarter');
    expect(getTermById('q2').shortName).toBe('Q2');
    expect(getTermById('q2').title).toBe('Second Quarter');
    expect(getTermById('q3')).toBeNull();
    expect(getTermById('q4')).toBeNull();
    expect(DEFAULT_TERM_ID).toBe('q2');
  });

  it('2. Q2 has 6 subjects in exact order (English, Math, Science, Social, German, Reading): English, Math, Science, German, and Reading are active; Social stays Coming soon', () => {
    const q2Subjects = getSubjectsForTerm('q2');
    expect(q2Subjects.map((s) => s.title)).toEqual([
      'English',
      'Math',
      'Science',
      'Social',
      'German',
      'Reading'
    ]);
    expect(q2Subjects.map((s) => s.icon)).toEqual(['📚', '🔢', '🔬', '🌍', '🇩🇪', '📖']);

    // English is active with Q2 Revision Sheet (5 topics) + Q2 Practice Questions (7 topics) = 12 topics
    expect(isSubjectActive(q2Subjects[0])).toBe(true);
    expect(q2Subjects[0].topics.length).toBe(12);

    // Math is active with Operations Revision (4 topics) + Measuring Revision (4 topics)
    expect(isSubjectActive(q2Subjects[1])).toBe(true);
    expect(q2Subjects[1].topics.length).toBe(8);

    // Science is unlocked with Week 1 Earth's Habitats (3 lessons + 3 practices + 1 final quiz)
    expect(isSubjectActive(q2Subjects[2])).toBe(true);
    expect(q2Subjects[2].topics.length).toBe(7);

    // Social stays inactive Coming soon
    expect(q2Subjects[3].topics).toEqual([]);
    expect(isSubjectActive(q2Subjects[3])).toBe(false);

    // German is unlocked with Week 1 topics (3 lessons + 3 practices + 1 final quiz)
    expect(isSubjectActive(q2Subjects[4])).toBe(true);
    expect(q2Subjects[4].topics.length).toBe(7);

    // Reading is unlocked with Week 1 Elements of Drama practices and final quiz (3 practices + 1 final quiz)
    expect(isSubjectActive(q2Subjects[5])).toBe(true);
    expect(q2Subjects[5].topics.length).toBe(4);
  });

  it('3. every Q1 topic (and Q1 Review) is reachable via its canonical /#/q1/<subject>/<topic> route', () => {
    const q1 = getTermById('q1');
    expect(q1.subjects.length).toBeGreaterThanOrEqual(3);

    q1.subjects.forEach((subj) => {
      expect(isSubjectActive(subj)).toBe(true);

      const subjRoute = buildSubjectRoute('q1', subj.id);
      const resolvedSubj = resolveRoute(subjRoute, 'q2');
      expect(resolvedSubj.view).toBe('subject');
      expect(resolvedSubj.termId).toBe('q1');
      expect(resolvedSubj.subjectId).toBe(subj.id);

      subj.topics.forEach((topic) => {
        const topicRoute = buildTopicRoute('q1', subj.id, topic.id, topic.levels?.[1] || 1);
        const resolved = resolveRoute(topicRoute, 'q2');
        expect(resolved.view).toBe('practice');
        expect(resolved.termId).toBe('q1');
        expect(resolved.subjectId).toBe(subj.id);
        expect(resolved.topicId).toBe(topic.id);

        const resolvedTopicObj = getTopicByTermSubjectAndId('q1', resolved.subjectId, resolved.topicId);
        expect(resolvedTopicObj).toBe(topic);
      });
    });

    // Q1 Review route
    const reviewResolved = resolveRoute('#/q1/review', 'q2');
    expect(reviewResolved.view).toBe('practice');
    expect(reviewResolved.termId).toBe('q1');
    expect(reviewResolved.subjectId).toBe('review');
    const reviewTopic = getTopicByTermSubjectAndId('q1', reviewResolved.subjectId, reviewResolved.topicId);
    expect(reviewTopic).toBe(q1.reviewTopic);

    // Exit returns to the same subject inside the same term (or term home for review)
    expect(getExitRoute('q1', 'english')).toBe('#/q1/english');
    expect(getExitRoute('q1', 'review')).toBe('#/q1');
  });

  it('4. redirects legacy bookmark routes cleanly to Q1 while keeping /#/parent intact', () => {
    expect(resolveRoute('#/subject/english')).toEqual({
      view: 'subject',
      termId: 'q1',
      subjectId: 'english',
      redirectTo: '#/q1/english'
    });

    expect(resolveRoute('#/subject/math')).toEqual({
      view: 'subject',
      termId: 'q1',
      subjectId: 'math',
      redirectTo: '#/q1/math'
    });

    expect(resolveRoute('#/subject/soc_stud')).toEqual({
      view: 'subject',
      termId: 'q1',
      subjectId: 'social_studies',
      redirectTo: '#/q1/social_studies'
    });

    expect(resolveRoute('#/practice/math/math_more_less?level=3')).toEqual({
      view: 'practice',
      termId: 'q1',
      subjectId: 'math',
      topicId: 'math_more_less',
      level: 3,
      redirectTo: '#/q1/math/math_more_less?level=3'
    });

    expect(resolveRoute('#/practice')).toEqual({
      view: 'home',
      termId: 'q1',
      redirectTo: '#/q1'
    });

    expect(resolveRoute('#/parent')).toEqual({
      view: 'parent',
      termId: 'q2',
      redirectTo: null
    });
  });

  it('5. migrates v1 storage one-time into v2 keeping stars, sessions, accuracy, and item history inside Q1 without deleting v1', () => {
    const sampleV1State = {
      currentPlayerId: 'player_maya_old',
      players: [
        {
          id: 'player_maya_old',
          name: 'Maya',
          avatar: 'fox',
          createdAt: 1700000000000,
          stars: 24,
          sessionsCompleted: 3,
          topicStats: {
            synonyms: { attempts: 10, firstTryWins: 8, secondTryWins: 2 },
            math_more_less: { attempts: 10, firstTryWins: 10, secondTryWins: 0 }
          },
          recentQuestions: ['math_more_less_10_more_482'],
          itemOutcomes: {
            'synonyms-01': { firstTry: 1, missed: 0, lastOutcome: 'first_try' },
            'synonyms-03': { firstTry: 0, missed: 2, lastOutcome: 'missed' }
          }
        }
      ],
      settings: { soundEnabled: false, spokenPraiseEnabled: true }
    };

    // Mock localStorage in Node env if needed via global/window
    const mockStore = {
      [LEGACY_STORAGE_KEY_V1]: JSON.stringify(sampleV1State)
    };
    const origWindow = global.window;
    global.window = {
      localStorage: {
        getItem: (k) => mockStore[k] ?? null,
        setItem: (k, v) => { mockStore[k] = String(v); },
        removeItem: (k) => { delete mockStore[k]; }
      }
    };

    try {
      const migrated = getAppState();
      expect(migrated.version).toBe(STORAGE_VERSION);
      expect(migrated.version).toBe(2);
      expect(migrated.settings.soundEnabled).toBe(false);

      // Legacy v1 key must NEVER be deleted during migration
      expect(mockStore[LEGACY_STORAGE_KEY_V1]).toBeTruthy();
      expect(mockStore[STORAGE_KEY]).toBeTruthy();

      const maya = migrated.players[0];
      expect(maya.name).toBe('Maya');
      expect(maya.lastTerm).toBe('q2'); // Opens Q2 by default
      expect(maya.stars).toBe(24);
      expect(maya.sessionsCompleted).toBe(3);

      // Old progress moved cleanly into Q1
      expect(getPlayerTermStars(maya, 'q1')).toBe(24);
      expect(getPlayerTermStars(maya, 'q2')).toBe(0);
      expect(maya.termProgress.q1.topicStats.synonyms.firstTryWins).toBe(8);
      expect(maya.termProgress.q1.topicStats.math_more_less.attempts).toBe(10);
      expect(maya.termProgress.q1.recentQuestionsBySubject.math).toContain('math_more_less_10_more_482');
      expect(maya.termProgress.q1.itemOutcomesBySubject.english['synonyms-03'].lastOutcome).toBe('missed');

      // Record new session in Q2 -> total stars in header = Q1 + Q2
      recordSessionCompletion(maya.id, 'q2_sample_topic', 9, [{ firstTry: true }], 'q2');
      const updatedMaya = getCurrentPlayer();
      expect(getPlayerTermStars(updatedMaya, 'q1')).toBe(24);
      expect(getPlayerTermStars(updatedMaya, 'q2')).toBe(9);
      expect(getPlayerTotalStars(updatedMaya)).toBe(33);
      expect(updatedMaya.stars).toBe(33);

      // Resetting Q1 must NOT erase Q2
      resetPlayerProgress(maya.id, 'q1');
      const afterQ1Reset = getCurrentPlayer();
      expect(getPlayerTermStars(afterQ1Reset, 'q1')).toBe(0);
      expect(getPlayerTermStars(afterQ1Reset, 'q2')).toBe(9);
      expect(getPlayerTotalStars(afterQ1Reset)).toBe(9);
    } finally {
      global.window = origWindow;
    }
  });

  it('6. remembers last chosen term per player (new player starts on Q2) and isolates missed-first & recent memory per term and subject', () => {
    const p = createPlayer('Leo', 'lion');
    expect(p.lastTerm).toBe('q2');

    setPlayerLastTerm(p.id, 'q1');
    expect(getCurrentPlayer().lastTerm).toBe('q1');

    // Isolate missed item memory per term + subject
    recordItemOutcome(p.id, 'shared-item-1', false, 'q1', 'english');
    expect(getItemOutcomes(p.id, 'q1', 'english')['shared-item-1'].lastOutcome).toBe('missed');
    expect(getItemOutcomes(p.id, 'q2', 'english')).toEqual({});

    // Isolate no-repeat memory per term + subject
    addRecentQuestionSignatures(p.id, ['sig_a'], 'q1', 'math');
    expect(getRecentQuestionSignatures(p.id, 'q1', 'math')).toEqual(['sig_a']);
    expect(getRecentQuestionSignatures(p.id, 'q2', 'math')).toEqual([]);
    expect(getRecentQuestionSignatures(p.id, 'q1', 'review')).toEqual([]);
  });

  it('7. Q1 Review generates a 10-question mixed session strictly across Q1 subjects that renders cleanly', () => {
    const q1 = getTermById('q1');
    const questions = q1.reviewTopic.getQuestions(1, null);
    expect(questions.length).toBe(10);

    questions.forEach((q) => {
      const html = renderToString(
        React.createElement(QuestionDispatcher, {
          question: q,
          onSubmit: () => {},
          disabled: false,
          soundEnabled: false
        })
      );
      expect(html.length).toBeGreaterThan(30);
    });
  });

  it('8. HomeView (Q2 & Q1), Coming Soon screen, Q1 English Topic List, and ParentDashboard render cleanly', () => {
    const player = createPlayer('Adam', 'panda');
    recordSessionCompletion(player.id, 'synonyms', 8, [{ firstTry: true }], 'q1');
    const refreshed = getCurrentPlayer();

    // Home Q2: shows Q2 | Q1 pills, active subjects, and Coming soon subjects
    const clean = (html) => html.replace(/<!-- -->/g, '');

    const q2HomeHtml = clean(renderToString(
      React.createElement(HomeView, {
        player: refreshed,
        activeTermId: 'q2'
      })
    ));
    expect(q2HomeHtml).toContain('Q2');
    expect(q2HomeHtml).toContain('Q1');
    expect(q2HomeHtml).toContain('Coming soon');
    expect(q2HomeHtml).toContain('English');
    expect(q2HomeHtml).toContain('Math');
    expect(q2HomeHtml).toContain('Science');
    expect(q2HomeHtml).toContain('German');
    expect(q2HomeHtml).toContain('Reading');
    expect(q2HomeHtml).not.toContain('Q3');
    expect(q2HomeHtml).not.toContain('Q4');

    // Coming Soon screen when tapping an empty Q2 subject
    const q2Term = getTermById('q2');
    const q2Social = getSubjectByTermAndId('q2', 'social');
    const comingSoonHtml = clean(renderToString(
      React.createElement(SubjectTopicsView, {
        player: refreshed,
        term: q2Term,
        subject: q2Social
      })
    ));
    expect(comingSoonHtml).toContain('New topics are coming soon!');
    expect(comingSoonHtml).toContain('Back to Q2');

    // Home Q1: shows Q1 subjects and Q1 Review
    const q1HomeHtml = clean(renderToString(
      React.createElement(HomeView, {
        player: refreshed,
        activeTermId: 'q1'
      })
    ));
    expect(q1HomeHtml).toContain('Math');
    expect(q1HomeHtml).toContain('English');
    expect(q1HomeHtml).toContain('Reading');
    expect(q1HomeHtml).toContain('Q1 Review');

    // Q1 English topic list
    const q1Term = getTermById('q1');
    const q1English = getSubjectByTermAndId('q1', 'english');
    const engTopicListHtml = clean(renderToString(
      React.createElement(SubjectTopicsView, {
        player: refreshed,
        term: q1Term,
        subject: q1English
      })
    ));
    expect(engTopicListHtml).toContain('English Topics');
    expect(engTopicListHtml).toContain('Synonyms');
    expect(engTopicListHtml).toContain('Mixed English Review');

    // ParentDashboard shows term filters and Q1/Q2 star counts
    const parentHtml = clean(renderToString(
      React.createElement(ParentDashboard, {
        onBackToPractice: () => {},
        onPlayerStateChanged: () => {}
      })
    ));
    expect(parentHtml).toContain('All Terms');
    expect(parentHtml).toContain('Q1');
    expect(parentHtml).toContain('Q2');
    expect(parentHtml).toContain('Reset Q1');
    expect(parentHtml).toContain('Reset Q2');
    expect(parentHtml).toContain('Reset Everything');
    expect(parentHtml).toContain('8');
  });

  it('9. Q2 English opens a two-section picker (Q2 Revision Sheet & Q2 Practice Questions) without showing all cards at once and renders inside selected section cleanly', () => {
    const q2English = getSubjectByTermAndId('q2', 'english');
    expect(isSubjectActive(q2English)).toBe(true);
    expect(q2English.sectionPicker).toBe(true);
    expect(q2English.topics.length).toBe(12);

    const sampled = selectRevisionSheetQuizQuestions(revisionSheetData.quiz, null, 'q2');
    expect(sampled.length).toBe(10);

    const clean = (html) => html.replace(/<!-- -->/g, '');
    const q2Term = getTermById('q2');

    // Initial view: ONLY shows the 2 sections so the kid picks one (not all 12 topic cards!)
    const sectionPickerHtml = clean(renderToString(
      React.createElement(SubjectTopicsView, {
        player: { name: 'Maya', avatar: 'fox', stars: 0 },
        term: q2Term,
        subject: q2English
      })
    ));
    expect(sectionPickerHtml).toContain('Choose a Section');
    expect(sectionPickerHtml).toContain('Q2 Revision Sheet');
    expect(sectionPickerHtml).toContain('Q2 Practice Questions');
    expect(sectionPickerHtml).toContain('Open Section');
    expect(sectionPickerHtml).not.toContain('Worksheet 1: Choose the Correct Verb Agreement');
    expect(sectionPickerHtml).not.toContain('Part 1: Spelling (k, ck, Blends &amp; Clues)');

    // Route parsing supports ?section=...
    expect(resolveRoute('#/q2/english?section=q2_practice_questions')).toEqual({
      view: 'subject',
      termId: 'q2',
      subjectId: 'english',
      section: 'q2_practice_questions',
      redirectTo: null
    });

    // Inside Q2 Practice Questions section: shows ONLY Part 1-5 + Final Quiz, plus back to all sections button
    const practiceSectionHtml = clean(renderToString(
      React.createElement(SubjectTopicsView, {
        player: { name: 'Maya', avatar: 'fox', stars: 0 },
        term: q2Term,
        subject: q2English,
        initialSectionKey: 'q2_practice_questions'
      })
    ));
    expect(practiceSectionHtml).toContain('All English Sections');
    expect(practiceSectionHtml).toContain('Part 1: Spelling (k, ck, Blends &amp; Clues)');
    expect(practiceSectionHtml).toContain('Q2 Practice Questions Final Quiz');
    expect(practiceSectionHtml).not.toContain('Worksheet 1: Choose the Correct Verb Agreement');

    expect(getTopicByTermSubjectAndId('q2', 'english', 'w1_practice_phonics')).toBeNull();
    expect(getTopicByTermSubjectAndId('q2', 'english', 'w1_final_quiz')).toBeNull();

    const quizTopic = getTopicByTermSubjectAndId('q2', 'english', 'q2_rev_sheet_final_quiz');
    expect(quizTopic).toBeTruthy();
    const summaryHtml = clean(renderToString(
      React.createElement(SessionSummary, {
        summaryData: {
          stars: 8,
          score: 8,
          total: 10,
          termId: 'q2',
          subject: q2English,
          topic: quizTopic,
          missedQuestions: sampled.slice(0, 2)
        },
        player: { name: 'Maya', avatar: 'fox', stars: 8 },
        settings: { soundEnabled: false, spokenPraiseEnabled: false },
        onPlayAgain: () => {},
        onPracticeMissed: () => {},
        onBackToSubject: () => {},
        onBackToHome: () => {}
      })
    ));
    expect(summaryHtml).toContain('Play Again');
    expect(summaryHtml).toContain('Practice the ones I missed (2)');
  });

  it('10. FlashcardLesson renders visible example sentences with highlighted target word(s) on the front card', () => {
    const clean = (html) => html.replace(/<!-- -->/g, '');
    const q2English = getSubjectByTermAndId('q2', 'english');
    const sampleLesson = {
      id: 'sample_lesson',
      title: 'Sample Lesson',
      icon: '📖',
      cards: [
        {
          id: 'blend-l-clip',
          word: 'clip',
          example: 'I use a clip to hold my paper.',
          highlightWords: ['clip'],
          explanation: 'cl says /kl/ as in clip.'
        }
      ]
    };

    const { tokens } = tokenizeExampleSentence(sampleLesson.cards[0].example, ['clip']);
    const highlighted = tokens.filter((t) => t.type === 'word' && t.isTarget);
    expect(highlighted.length).toBe(1);

    const html = clean(renderToString(
      React.createElement(FlashcardLesson, {
        player: { name: 'Maya', avatar: 'fox', stars: 0 },
        termId: 'q2',
        subject: q2English,
        topic: {
          id: 'sample_lesson_clip',
          title: sampleLesson.title,
          icon: sampleLesson.icon,
          lessonData: sampleLesson
        },
        settings: { soundEnabled: true, spokenPraiseEnabled: true }
      })
    ));
    expect(html).toContain('flashcard-front-example-text');
    expect(html).toContain('sentence-target-word');
  });

  it('11. speech audio helper resolves GitHub Pages subpaths cleanly, sequences clips on one Audio element, and falls back to Web Speech for dynamic texts', () => {
    const origWindow = global.window;
    const fakeOrigin = 'https://example.github.io';

    try {
      // Subpath resolution (/grade2-practice/, without trailing slash, index.html, and root)
      global.window = { location: { origin: fakeOrigin, pathname: '/grade2-practice/' } };
      expect(resolveAudioAssetUrl('audio/sample.mp3')).toBe('https://example.github.io/grade2-practice/audio/sample.mp3');

      global.window = { location: { origin: fakeOrigin, pathname: '/grade2-practice' } };
      expect(resolveAudioAssetUrl('audio/sample.mp3')).toBe('https://example.github.io/grade2-practice/audio/sample.mp3');

      global.window = { location: { origin: fakeOrigin, pathname: '/grade2-practice/index.html' } };
      expect(resolveAudioAssetUrl('audio/sample.mp3')).toBe('https://example.github.io/grade2-practice/audio/sample.mp3');

      global.window = { location: { origin: 'http://localhost:4173', pathname: '/' } };
      expect(resolveAudioAssetUrl('/audio-manifest.json')).toBe('http://localhost:4173/audio-manifest.json');

      // Sequential playback & fallback verification
      const playedSrcs = [];
      const spokenFallback = [];
      let audioInstanceCount = 0;

      class MockAudio {
        constructor() {
          audioInstanceCount += 1;
          this._src = '';
          this.duration = 1.2;
          this.currentTime = 0;
        }
        set src(val) {
          this._src = val;
        }
        get src() {
          return this._src;
        }
        pause() {}
        removeAttribute() {}
        play() {
          playedSrcs.push(this._src);
          this.onplaying?.();
          this.onended?.();
          return Promise.resolve();
        }
      }

      global.window = {
        location: { origin: fakeOrigin, pathname: '/grade2-practice/' },
        Audio: MockAudio,
        SpeechSynthesisUtterance: function MockUtterance(text) {
          this.text = text;
        },
        speechSynthesis: {
          cancel: () => {},
          speak: (u) => {
            spokenFallback.push(u.text);
            u.onstart?.();
            u.onend?.();
          }
        }
      };

      setAudioManifestForTests({
        clip: 'audio/word_clip.mp3',
        'I use a clip to hold my paper.': 'audio/sent_clip.mp3'
      });

      let ended = false;
      const startedParts = [];
      playSpeechSequence(
        [
          { id: 'word', text: 'clip' },
          { id: 'example', text: 'I use a clip to hold my paper.' }
        ],
        {
          pauseMs: 0,
          onPartStart: (partId) => startedParts.push(partId),
          onEnd: () => {
            ended = true;
          }
        }
      );

      expect(ended).toBe(true);
      expect(startedParts).toEqual(['word', 'example']);
      expect(audioInstanceCount).toBe(1);
      expect(playedSrcs).toEqual([
        'https://example.github.io/grade2-practice/audio/word_clip.mp3',
        'https://example.github.io/grade2-practice/audio/sent_clip.mp3'
      ]);

      // Dynamic math question (not in manifest) falls back cleanly to speechSynthesis
      playSpeech('What number is 10 more than 482?');
      expect(spokenFallback).toEqual(['What number is 10 more than 482?']);
      stopSpeaking();
    } finally {
      setAudioManifestForTests(null);
      global.window = origWindow;
    }
  });

  it('12. audio-manifest.json covers Week 1 lessons/quiz, Q1 English texts, and feedback templates with existing non-empty MP3 files', () => {
    const publicDir = path.resolve(process.cwd(), 'public');
    const manifestPath = path.join(publicDir, 'audio-manifest.json');
    expect(fs.existsSync(manifestPath)).toBe(true);

    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
    expect(Object.keys(manifest).length).toBeGreaterThan(900);

    try {
      setAudioManifestForTests(manifest);

      const assertAudioClipExists = (rawText, lang = 'en-US') => {
        const cleaned = cleanTextForSpeech(rawText);
        if (!cleaned) return;
        const rel = getManifestAudioPath(cleaned, lang);
        expect(rel, `Missing audio-manifest entry for [${lang}]: ${cleaned}`).toBeTruthy();
        const mp3Path = path.join(publicDir, rel);
        expect(fs.existsSync(mp3Path), `Missing MP3 file on disk: ${rel}`).toBe(true);
        expect(fs.statSync(mp3Path).size).toBeGreaterThan(100);
      };

      // Every Q2 English Revision Sheet question, options, hint, and explanation
      revisionSheetData.quiz.questions.forEach((q) => {
        if (q.instruction) assertAudioClipExists(q.instruction.replace(/[:]+$/, ''));
        assertAudioClipExists(q.text);
        q.options.forEach((opt) => assertAudioClipExists(opt));
        if (q.hint) assertAudioClipExists(q.hint);
        if (q.explanation) assertAudioClipExists(q.explanation);
      });

      // Every Q2 English Practice Questions item (instruction, speechText/text, options, hint, explanation)
      practiceQuestionsData.quiz.questions.forEach((q) => {
        if (q.instruction) assertAudioClipExists(q.instruction.replace(/[:]+$/, ''));
        if (q.speechText) assertAudioClipExists(q.speechText);
        assertAudioClipExists(q.text);
        q.options.forEach((opt) => assertAudioClipExists(opt));
        if (q.hint) assertAudioClipExists(q.hint);
        if (q.explanation) assertAudioClipExists(q.explanation);
      });

      // Every Q1 Arabic section (letters, sounds, shapes, words) card, activity, and quiz item (native ar-EG + en-US clips)
      [arabicLettersData, arabicSoundsData, arabicShapesData, arabicWordsData].forEach((sec) => {
        (sec.lessons || []).forEach((lesson) => {
          const lessonLang = lesson.lang || 'ar-EG';
          (lesson.cards || []).forEach((card) => {
            const cardLang = card.lang || lessonLang;
            if (card.word) assertAudioClipExists(card.word, card.wordLang || cardLang);
            else if (card.frontTitle) assertAudioClipExists(card.frontTitle, card.frontTitleLang || cardLang);
            if (card.explanation) assertAudioClipExists(card.explanation, 'en-US');
            if (card.example) assertAudioClipExists(card.example, card.exampleLang || cardLang);
          });
          const act = lesson.activity;
          if (act?.type === 'match_pairs') {
            (act.allPairs || []).forEach(([left, right]) => {
              assertAudioClipExists(left, act.leftLang || lessonLang);
              assertAudioClipExists(right, act.rightLang || 'en-US');
            });
          } else if (act?.type === 'tap_choice') {
            (act.items || []).forEach((it) => {
              assertAudioClipExists(it.prompt, 'en-US');
              if (it.targetText) assertAudioClipExists(it.targetText, it.itemLang || act.itemLang || lessonLang);
              (it.options || []).forEach((opt) => assertAudioClipExists(opt, it.optionsLang || act.optionsLang || 'en-US'));
              if (it.explanation) assertAudioClipExists(it.explanation, 'en-US');
            });
          }
        });
        (sec.quiz?.questions || []).forEach((q) => {
          if (q.instruction) assertAudioClipExists(q.instruction.replace(/[:]+$/, ''), q.instructionLang || 'en-US');
          if (q.speechText) assertAudioClipExists(q.speechText, q.textLang || 'en-US');
          if (q.text) assertAudioClipExists(q.text, q.textLang || 'en-US');
          (q.options || []).forEach((opt) => assertAudioClipExists(opt, q.optionsLang || 'en-US'));
          if (q.hint) assertAudioClipExists(q.hint, 'en-US');
          if (q.explanation) assertAudioClipExists(q.explanation, 'en-US');
        });
      });

      // Every Q2 German Week 1 card, mini-activity, and quiz item (native de-DE + en-US clips)
      germanWeek1Data.lessons.forEach((lesson) => {
        const lessonLang = lesson.lang || 'de-DE';
        lesson.cards.forEach((card) => {
          const cardLang = card.lang || lessonLang;
          if (card.word) assertAudioClipExists(card.word, card.wordLang || cardLang);
          else if (card.frontTitle) assertAudioClipExists(card.frontTitle, card.frontTitleLang || cardLang);
          if (card.backTitle) assertAudioClipExists(card.backTitle, card.backTitleLang || cardLang);
          assertAudioClipExists(card.explanation, 'en-US');
          assertAudioClipExists(card.example, card.exampleLang || cardLang);
          if (card.exampleTranslation) assertAudioClipExists(card.exampleTranslation, 'en-US');
          if (Array.isArray(card.songLines) && card.songLines.length > 0) {
            const deVerse = card.songLines.map((l) => l.german).filter(Boolean).join(' ');
            const enVerse = card.songLines.map((l) => l.english).filter(Boolean).join(' ');
            if (deVerse) assertAudioClipExists(deVerse, 'de-DE');
            if (enVerse) assertAudioClipExists(enVerse, 'en-US');
          }
        });
        const act = lesson.activity;
        if (act?.type === 'tap_choice') {
          act.items.forEach((it) => {
            assertAudioClipExists(it.prompt, 'en-US');
            if (it.targetText) assertAudioClipExists(it.targetText, it.itemLang || act.itemLang || lessonLang);
            it.options.forEach((opt) => assertAudioClipExists(opt, it.optionsLang || act.optionsLang || 'en-US'));
            assertAudioClipExists(it.explanation, 'en-US');
          });
        } else if (act?.type === 'match_pairs') {
          act.allPairs.forEach(([left, right]) => {
            assertAudioClipExists(left, act.leftLang || lessonLang);
            assertAudioClipExists(right, act.rightLang || 'en-US');
          });
        }
      });
      germanWeek1Data.quiz.questions.forEach((q) => {
        if (Array.isArray(q.speechParts) && q.speechParts.length > 0) {
          q.speechParts.forEach((sp) => assertAudioClipExists(sp.text, sp.lang || 'en-US'));
        } else {
          if (q.instruction) assertAudioClipExists(q.instruction.replace(/[:]+$/, ''), q.instructionLang || 'en-US');
          assertAudioClipExists(q.speechText || q.text, q.textLang || 'en-US');
        }
        q.options.forEach((opt) => assertAudioClipExists(opt, q.optionsLang || 'en-US'));
        if (q.explanation) assertAudioClipExists(q.explanation, 'en-US');
      });

      // Every Q2 Reading Week 1 (Elements of Drama) practice, passage, and quiz item
      if (Array.isArray(readingWeek1Data.lessons)) {
        readingWeek1Data.lessons.forEach((lesson) => {
          lesson.cards.forEach((card) => {
            assertAudioClipExists(card.word || card.frontTitle, 'en-US');
            assertAudioClipExists(card.explanation, 'en-US');
            assertAudioClipExists(card.example, 'en-US');
          });
          const act = lesson.activity;
          if (act?.type === 'match_pairs') {
            act.allPairs.forEach(([left, right]) => {
              assertAudioClipExists(left, 'en-US');
              assertAudioClipExists(right, 'en-US');
            });
          } else if (act?.type === 'tap_choice') {
            act.items.forEach((it) => {
              assertAudioClipExists(it.prompt, 'en-US');
              if (it.targetText) assertAudioClipExists(it.targetText, 'en-US');
              it.options.forEach((opt) => assertAudioClipExists(opt, 'en-US'));
              assertAudioClipExists(it.explanation, 'en-US');
            });
          }
        });
      }
      readingWeek1Data.quiz.questions.forEach((q) => {
        if (q.instruction) assertAudioClipExists(q.instruction.replace(/[:]+$/, ''), 'en-US');
        if (q.passage?.title) assertAudioClipExists(q.passage.title, 'en-US');
        (q.passage?.sentences || []).forEach((s) => assertAudioClipExists(s, 'en-US'));
        assertAudioClipExists(q.text, 'en-US');
        q.options.forEach((opt) => assertAudioClipExists(opt, 'en-US'));
        if (q.explanation) assertAudioClipExists(q.explanation, 'en-US');
      });

      // Every Q2 Science Week 1 (Earth's Habitats) card, mini-activity, and quiz item
      scienceWeek1Data.lessons.forEach((lesson) => {
        lesson.cards.forEach((card) => {
          assertAudioClipExists(card.word || card.frontTitle, 'en-US');
          assertAudioClipExists(card.explanation, 'en-US');
          assertAudioClipExists(card.example, 'en-US');
        });
        const act = lesson.activity;
        if (act?.type === 'match_pairs') {
          act.allPairs.forEach(([left, right]) => {
            assertAudioClipExists(left, 'en-US');
            assertAudioClipExists(right, 'en-US');
          });
        } else if (act?.type === 'tap_choice') {
          act.items.forEach((it) => {
            assertAudioClipExists(it.prompt, 'en-US');
            if (it.targetText) assertAudioClipExists(it.targetText, 'en-US');
            it.options.forEach((opt) => assertAudioClipExists(opt, 'en-US'));
            assertAudioClipExists(it.explanation, 'en-US');
          });
        }
      });
      scienceWeek1Data.quiz.questions.forEach((q) => {
        if (q.instruction) assertAudioClipExists(q.instruction.replace(/[:]+$/, ''), 'en-US');
        if (q.passage?.title) assertAudioClipExists(q.passage.title, 'en-US');
        (q.passage?.sentences || []).forEach((s) => assertAudioClipExists(s, 'en-US'));
        assertAudioClipExists(q.text, 'en-US');
        q.options.forEach((opt) => assertAudioClipExists(opt, 'en-US'));
        if (q.explanation) assertAudioClipExists(q.explanation, 'en-US');
      });

      // Every Q2 Math Revision practice and quiz item
      if (Array.isArray(mathRevisionData.lessons)) {
        mathRevisionData.lessons.forEach((lesson) => {
          assertAudioClipExists(lesson.title, 'en-US');
          assertAudioClipExists(lesson.hint, 'en-US');
          lesson.cards.forEach((card) => {
            assertAudioClipExists(card.word || card.frontTitle, 'en-US');
            assertAudioClipExists(card.explanation, 'en-US');
            assertAudioClipExists(card.example, 'en-US');
          });
        });
      }
      mathRevisionData.quiz.questions.forEach((q) => {
        if (q.instruction) assertAudioClipExists(q.instruction.replace(/[:]+$/, ''), 'en-US');
        assertAudioClipExists(q.text, 'en-US');
        if (q.speechText) assertAudioClipExists(q.speechText, 'en-US');
        q.options.forEach((opt) => assertAudioClipExists(opt, 'en-US'));
        assertAudioClipExists(q.hint, 'en-US');
        if (q.explanation) assertAudioClipExists(q.explanation, 'en-US');
      });

      // Every Q2 Math Measuring Revision question item
      mathMeasuringData.quiz.questions.forEach((q) => {
        if (q.prompt) assertAudioClipExists(q.prompt.replace(/[:]+$/, ''), 'en-US');
        assertAudioClipExists(q.text, 'en-US');
        if (q.speechText) assertAudioClipExists(q.speechText, 'en-US');
        q.options.forEach((opt) => assertAudioClipExists(opt, 'en-US'));
        assertAudioClipExists(q.hint, 'en-US');
        if (q.explanation) assertAudioClipExists(q.explanation, 'en-US');
      });

      // Disambiguate shared words across English & German ('orange' -> separate MP3 clips!)
      const enOrange = getManifestAudioPath('orange', 'en-US');
      const deOrange = getManifestAudioPath('orange', 'de-DE');
      expect(enOrange).toBeTruthy();
      expect(deOrange).toBeTruthy();
      expect(deOrange).not.toBe(enOrange);

      // Every Q1 English topic instruction and item text
      q1EnglishContent.topics.forEach((topic) => {
        assertAudioClipExists(topic.instruction.replace(/[:]+$/, ''));
        topic.items.forEach((item) => {
          assertAudioClipExists(item.text);
        });
      });

      // Every praise/wrong/summary feedback template after stripping dynamic player name
      Object.values(feedbackMessages).forEach((templates) => {
        templates.forEach((tpl) => {
          const sampleRendered = tpl.replace(/{name}/g, 'Maya').replace(/{n}/g, '7');
          const audioKey = getFeedbackAudioText(sampleRendered, 'Maya');
          assertAudioClipExists(audioKey);
        });
      });
    } finally {
      setAudioManifestForTests(null);
    }
  });

  it('13. Q2 German Week 1 validates all 3 flashcard lessons (29 cards with English translations & transcriptions), 3 practices, and 60-question bank', () => {
    const q2German = getSubjectByTermAndId('q2', 'german');
    expect(isSubjectActive(q2German)).toBe(true);
    expect(q2German.topics.length).toBe(7);
    expect(germanWeek1Data.lessons.length).toBe(3);
    expect(germanWeek1Data.practices.length).toBe(3);
    expect(germanWeek1Data.quiz.questions.length).toBe(60);

    // Every card has transcription ("Say it"), translation, example + exampleTranslation, and umlauts highlight cleanly
    let totalCards = 0;
    germanWeek1Data.lessons.forEach((lesson) => {
      lesson.cards.forEach((card) => {
        totalCards += 1;
        expect(typeof card.transcription).toBe('string');
        expect(card.transcription.trim().length).toBeGreaterThan(1);
        expect(typeof card.translation).toBe('string');
        expect(card.translation.trim().length).toBeGreaterThan(1);
        expect(typeof card.example).toBe('string');
        expect(typeof card.exampleTranslation).toBe('string');
      });
    });
    expect(totalCards).toBe(29);

    // Unicode umlaut & ß highlighting check inside tokenizeExampleSentence
    const { tokens: gruenTokens } = tokenizeExampleSentence('Das ist grün. Ich mag grün.', ['grün']);
    expect(gruenTokens.filter((t) => t.type === 'word' && t.isTarget).length).toBe(2);
    const { tokens: jaegerTokens } = tokenizeExampleSentence('Weil mein Schatz ein Jäger ist.', ['Jäger']);
    expect(jaegerTokens.filter((t) => t.type === 'word' && t.isTarget).map((t) => t.text)).toEqual(['Jäger']);

    // Validate all 60 quiz questions (unique IDs, 3-4 unique options, exact answer in options)
    const seenIds = new Set();
    germanWeek1Data.quiz.questions.forEach((q) => {
      expect(seenIds.has(q.id)).toBe(false);
      seenIds.add(q.id);
      expect(q.options.length).toBeGreaterThanOrEqual(3);
      expect(q.options.length).toBeLessThanOrEqual(4);
      expect(new Set(q.options).size).toBe(q.options.length);
      expect(q.options).toContain(q.answer);
    });

    // Validate Topic Practice sampling per category & adaptive isolation under ('q2', 'german')
    germanWeek1Data.practices.forEach((practice) => {
      const picked = selectGermanPracticeCategoryQuestions(germanWeek1Data.quiz, practice, null, 'q2');
      expect(picked.length).toBe(10);
      picked.forEach((q) => {
        expect(q.category).toBe(practice.category);
        const html = renderToString(
          React.createElement(QuestionDispatcher, {
            question: q,
            onSubmit: () => {},
            disabled: false,
            soundEnabled: false
          })
        );
        expect(html.length).toBeGreaterThan(40);
      });
    });

    // Stratified 10-question final quiz guarantees >= 3 from each of 3 categories (colors, sentences, song)
    const sampledQuiz = selectGermanWeekQuizQuestions(germanWeek1Data.quiz, null, 'q2');
    expect(sampledQuiz.length).toBe(10);
    ['colors', 'sentences', 'song'].forEach((cat) => {
      expect(sampledQuiz.filter((q) => q.category === cat).length).toBeGreaterThanOrEqual(3);
    });

    // Render Q2 German Topics screen + Lesson 1 SVG paint splashes + Lesson 3 song card
    const clean = (html) => html.replace(/<!-- -->/g, '');
    const q2Term = getTermById('q2');
    const topicsHtml = clean(renderToString(
      React.createElement(SubjectTopicsView, {
        player: { name: 'Maya', avatar: 'fox', stars: 0 },
        term: q2Term,
        subject: q2German
      })
    ));
    expect(topicsHtml).toContain('Lesson 1: Die Farben (12 Colors)');
    expect(topicsHtml).toContain('Lesson 3: Song — Grün, grün, grün');
    expect(topicsHtml).toContain('Practice 1: Die Farben (Colors)');
    expect(topicsHtml).toContain('Week 1 Final Quiz: Die Farben');

    const colorLesson = getTopicByTermSubjectAndId('q2', 'german', 'w1_de_lesson1_colors');
    const colorLessonHtml = clean(renderToString(
      React.createElement(FlashcardLesson, {
        player: { name: 'Maya', avatar: 'fox', stars: 0 },
        termId: 'q2',
        subject: q2German,
        topic: colorLesson,
        settings: { soundEnabled: true, spokenPraiseEnabled: true }
      })
    ));
    expect(colorLessonHtml).toContain('Card 1 of 14');
    expect(colorLessonHtml).toContain('Die Farben!');
    expect(colorLessonHtml).toContain('color-palette-board');
    expect(colorLessonHtml).toContain('Say it:');
    expect(colorLessonHtml).toContain('Color Splash Pop!');
  });

  it('14. Q2 Reading Week 1 (Elements of Drama) validates 3 practices, 45-question bank, and mini script passages without lessons', () => {
    const q2Reading = getSubjectByTermAndId('q2', 'reading');
    expect(isSubjectActive(q2Reading)).toBe(true);
    expect(q2Reading.icon).toBe('📖');
    expect(q2Reading.topics.length).toBe(4);
    expect(readingWeek1Data.lessons).toBeUndefined();
    expect(readingWeek1Data.practices.length).toBe(3);
    expect(readingWeek1Data.quiz.questions.length).toBe(45);

    const clean = (html) => html.replace(/<!-- -->/g, '');

    // Validate all 45 quiz questions
    const seenIds = new Set();
    readingWeek1Data.quiz.questions.forEach((q) => {
      expect(seenIds.has(q.id)).toBe(false);
      seenIds.add(q.id);
      expect(q.options.length).toBeGreaterThanOrEqual(3);
      expect(q.options.length).toBeLessThanOrEqual(4);
      expect(new Set(q.options).size).toBe(q.options.length);
      expect(q.options).toContain(q.answer);
    });

    // Validate Topic Practice sampling per category & adaptive isolation under ('q2', 'reading')
    readingWeek1Data.practices.forEach((practice) => {
      const picked = selectReadingPracticeCategoryQuestions(readingWeek1Data.quiz, practice, null, 'q2');
      expect(picked.length).toBe(10);
      picked.forEach((q) => {
        expect(q.category).toBe(practice.category);
        const html = renderToString(
          React.createElement(QuestionDispatcher, {
            question: q,
            onSubmit: () => {},
            disabled: false,
            soundEnabled: false
          })
        );
        expect(html.length).toBeGreaterThan(40);
      });
    });

    // Stratified 10-question final quiz guarantees >= 3 from each of 3 categories (basics, elements, scenes)
    const sampledQuiz = selectReadingWeekQuizQuestions(readingWeek1Data.quiz, null, 'q2');
    expect(sampledQuiz.length).toBe(10);
    ['basics', 'elements', 'scenes'].forEach((cat) => {
      expect(sampledQuiz.filter((q) => q.category === cat).length).toBeGreaterThanOrEqual(3);
    });

    // Render Q2 Reading Topics screen, Home card, and Mini Script passage question
    const q2Term = getTermById('q2');
    const q2HomeHtml = clean(renderToString(
      React.createElement(HomeView, {
        player: { name: 'Maya', avatar: 'fox', stars: 0 },
        activeTermId: 'q2'
      })
    ));
    expect(q2HomeHtml).toContain('Reading');

    const topicsHtml = clean(renderToString(
      React.createElement(SubjectTopicsView, {
        player: { name: 'Maya', avatar: 'fox', stars: 0 },
        term: q2Term,
        subject: q2Reading
      })
    ));
    expect(topicsHtml).not.toContain('Lesson 1: What is Drama? (Story vs. Play)');
    expect(topicsHtml).not.toContain('Lesson 2: The 8 Elements of Drama');
    expect(topicsHtml).not.toContain('Lesson 3: Scenes &amp; Reading a Mini Script');
    expect(topicsHtml).toContain('Practice 1: Drama &amp; Story vs. Play');
    expect(topicsHtml).toContain('Practice 2: The 8 Elements of Drama');
    expect(topicsHtml).toContain('Practice 3: Scenes &amp; Mini Script Detective');
    expect(topicsHtml).toContain('Week 1 Final Quiz: Elements of Drama');

    const scriptQ = readingWeek1Data.quiz.questions.find((q) => q.id === 'q2-rd-w1-scn-05');
    expect(scriptQ?.passage?.sentences?.length).toBe(4);
    const scriptHtml = renderToString(
      React.createElement(QuestionDispatcher, {
        question: { ...scriptQ, type: 'choice' },
        onSubmit: () => {},
        disabled: false,
        soundEnabled: false
      })
    );
    expect(scriptHtml).toContain('The Lost Crown');
    expect(scriptHtml).toContain('Inside a sunny castle throne room');
  });

  it('15. audio manifest uses content-hashed URL, network-first Service Worker caching, transient error recovery, and awaits pending manifest load before Web Speech fallback', async () => {
    // 1. Versioned manifest query string matches public/audio-manifest.json SHA-1
    const manifestBytes = fs.readFileSync(path.resolve(process.cwd(), 'public', 'audio-manifest.json'));
    const expectedHash = crypto.createHash('sha1').update(manifestBytes).digest('hex').slice(0, 12);
    expect(getAudioManifestAssetPath()).toBe(`audio-manifest.json?v=${expectedHash}`);

    // 2. Service Worker must serve audio-manifest.json network-first with no-store & offline ignoreSearch fallback
    const swSource = fs.readFileSync(path.resolve(process.cwd(), 'public', 'sw.js'), 'utf-8');
    expect(swSource).toContain("url.pathname.endsWith('audio-manifest.json')");
    expect(swSource).toContain("fetch(request, { cache: 'no-store' })");
    expect(swSource).toContain('ignoreSearch: true');
    expect(swSource.indexOf("url.pathname.endsWith('audio-manifest.json')")).toBeLessThan(
      swSource.indexOf('General assets')
    );

    // 3. Service Worker registration bypasses HTTP cache for sw.js updates
    const mainSource = fs.readFileSync(path.resolve(process.cwd(), 'src', 'main.jsx'), 'utf-8');
    expect(mainSource).toContain("updateViaCache: 'none'");

    // 4. loadAudioManifest recovers from transient failure and playSpeechSequence waits for pending manifest
    const origWindow = global.window;
    const origFetch = global.fetch;
    const fetchCalls = [];
    const playedSrcs = [];
    const spokenFallback = [];

    class MockAudio {
      constructor() {
        this._src = '';
        this.muted = false;
      }
      set src(val) {
        this._src = val;
      }
      get src() {
        return this._src;
      }
      pause() {}
      removeAttribute() {}
      play() {
        if (!this.muted && this._src && !this._src.startsWith('data:')) {
          playedSrcs.push(this._src);
        }
        this.onplaying?.();
        this.onended?.();
        return Promise.resolve();
      }
    }

    try {
      setAudioManifestForTests(null);
      global.window = {
        location: { origin: 'https://example.github.io', pathname: '/grade2-practice/' },
        Audio: MockAudio,
        SpeechSynthesisUtterance: function MockUtterance(text) {
          this.text = text;
        },
        speechSynthesis: {
          cancel: () => {},
          speak: (u) => {
            spokenFallback.push(u.text);
            u.onstart?.();
            u.onend?.();
          }
        }
      };

      // Attempt 1 fails transiently -> must not poison manifestCache
      let attempt = 0;
      global.fetch = (url, opts) => {
        attempt += 1;
        fetchCalls.push({ url, opts });
        if (attempt === 1) {
          return Promise.reject(new Error('Transient network error'));
        }
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              'Drama (a Play)': 'audio/reading_drama.mp3'
            })
        });
      };

      const failedResult = await loadAudioManifest();
      expect(failedResult).toEqual({});

      // Now child taps 🔊 before manifest is loaded -> waits for retry fetch and plays neural MP3, NOT Web Speech
      await new Promise((resolve) => {
        playSpeechSequence([{ id: 'word', text: 'Drama (a Play)' }], {
          pauseMs: 0,
          onEnd: resolve
        });
      });

      expect(attempt).toBe(2);
      expect(fetchCalls[1].url).toBe(
        `https://example.github.io/grade2-practice/audio-manifest.json?v=${expectedHash}`
      );
      expect(fetchCalls[1].opts).toEqual({ cache: 'no-store' });
      expect(playedSrcs).toEqual([
        'https://example.github.io/grade2-practice/audio/reading_drama.mp3'
      ]);
      expect(spokenFallback).toEqual([]);
      stopSpeaking();
    } finally {
      setAudioManifestForTests(null);
      global.window = origWindow;
      global.fetch = origFetch;
    }
  });

  it('16. Q2 Science Week 1 (Earth\'s Habitats) validates all 3 flashcard lessons (23 cards with target highlights), 3 practices, and 45-question bank', () => {
    const q2Science = getSubjectByTermAndId('q2', 'science');
    expect(isSubjectActive(q2Science)).toBe(true);
    expect(q2Science.icon).toBe('🔬');
    expect(q2Science.topics.length).toBe(7);
    expect(scienceWeek1Data.lessons.length).toBe(3);
    expect(scienceWeek1Data.practices.length).toBe(3);
    expect(scienceWeek1Data.quiz.questions.length).toBe(45);

    const clean = (html) => html.replace(/<!-- -->/g, '');
    let totalCards = 0;

    scienceWeek1Data.lessons.forEach((lesson) => {
      lesson.cards.forEach((card) => {
        totalCards += 1;
        expect(typeof card.example).toBe('string');
        expect(card.example.trim().length).toBeGreaterThan(8);
        expect(typeof card.explanation).toBe('string');
        expect(card.explanation.trim().length).toBeGreaterThan(8);

        const targets = card.highlightWords?.length
          ? card.highlightWords
          : card.word
            ? [card.word]
            : [];
        expect(targets.length).toBeGreaterThan(0);

        const { tokens } = tokenizeExampleSentence(card.example, targets);
        const highlighted = tokens.filter((t) => t.type === 'word' && t.isTarget);
        expect(highlighted.length).toBeGreaterThan(0);

        const html = clean(renderToString(
          React.createElement(FlashcardLesson, {
            player: { name: 'Maya', avatar: 'fox', stars: 0 },
            termId: 'q2',
            subject: q2Science,
            topic: {
              id: `${lesson.id}_${card.id}`,
              title: lesson.title,
              icon: lesson.icon,
              lessonData: { ...lesson, cards: [card] }
            },
            settings: { soundEnabled: true, spokenPraiseEnabled: true }
          })
        ));
        expect(html).toContain('flashcard-front-example-text');
        expect(html).toContain('sentence-target-word');
      });
    });
    expect(totalCards).toBe(23);

    // Validate all 45 quiz questions
    const seenIds = new Set();
    scienceWeek1Data.quiz.questions.forEach((q) => {
      expect(seenIds.has(q.id)).toBe(false);
      seenIds.add(q.id);
      expect(q.options.length).toBeGreaterThanOrEqual(3);
      expect(q.options.length).toBeLessThanOrEqual(4);
      expect(new Set(q.options).size).toBe(q.options.length);
      expect(q.options).toContain(q.answer);
    });

    // Validate Topic Practice sampling per category & adaptive isolation under ('q2', 'science')
    scienceWeek1Data.practices.forEach((practice) => {
      const picked = selectSciencePracticeCategoryQuestions(scienceWeek1Data.quiz, practice, null, 'q2');
      expect(picked.length).toBe(10);
      picked.forEach((q) => {
        expect(q.category).toBe(practice.category);
        const html = renderToString(
          React.createElement(QuestionDispatcher, {
            question: q,
            onSubmit: () => {},
            disabled: false,
            soundEnabled: false
          })
        );
        expect(html.length).toBeGreaterThan(40);
      });
    });

    // Stratified 10-question final quiz guarantees >= 3 from each of 3 categories (dry_land, forest_tundra, water)
    const sampledQuiz = selectScienceWeekQuizQuestions(scienceWeek1Data.quiz, null, 'q2');
    expect(sampledQuiz.length).toBe(10);
    ['dry_land', 'forest_tundra', 'water'].forEach((cat) => {
      expect(sampledQuiz.filter((q) => q.category === cat).length).toBeGreaterThanOrEqual(3);
    });

    // Render Q2 Science Topics screen & verify key topics render cleanly
    const q2Term = getTermById('q2');
    const topicsHtml = clean(renderToString(
      React.createElement(SubjectTopicsView, {
        player: { name: 'Maya', avatar: 'fox', stars: 0 },
        term: q2Term,
        subject: q2Science
      })
    ));
    expect(topicsHtml).toContain('Lesson 1: Garden, Desert &amp; Savanna');
    expect(topicsHtml).toContain('Lesson 2: Rainforests, Forests &amp; Tundra');
    expect(topicsHtml).toContain('Lesson 3: Freshwater, Wetlands &amp; Oceans');
    expect(topicsHtml).toContain("Week 1 Final Quiz: Earth&#x27;s Habitats");
  });

  it('17. Q2 Math Revision validates 3 practice sets and 45-question bank without lesson cards', () => {
    const q2Math = getSubjectByTermAndId('q2', 'math');
    expect(isSubjectActive(q2Math)).toBe(true);
    expect(q2Math.icon).toBe('🔢');
    expect(q2Math.topics.length).toBe(8);
    expect(mathRevisionData.practices.length).toBe(3);
    expect(mathRevisionData.quiz.questions.length).toBe(45);

    const clean = (html) => html.replace(/<!-- -->/g, '');

    // Validate all 45 quiz questions (unique IDs, 4 unique options, correct answer in options)
    const seenIds = new Set();
    mathRevisionData.quiz.questions.forEach((q) => {
      expect(seenIds.has(q.id)).toBe(false);
      seenIds.add(q.id);
      expect(q.options.length).toBe(4);
      expect(new Set(q.options).size).toBe(4);
      expect(q.options).toContain(q.answer);
    });

    // Validate Practice sampling per category (10 questions each)
    mathRevisionData.practices.forEach((practice) => {
      const picked = selectMathPracticeCategoryQuestions(mathRevisionData.quiz, practice, null, 'q2');
      expect(picked.length).toBe(10);
      picked.forEach((q) => {
        expect(q.category).toBe(practice.category);
        const html = renderToString(
          React.createElement(QuestionDispatcher, {
            question: q,
            onSubmit: () => {},
            disabled: false,
            soundEnabled: false
          })
        );
        expect(html.length).toBeGreaterThan(40);
      });
    });

    // Stratified 10-question final quiz guarantees >= 3 from each category (addition, subtraction, mixed)
    const sampledQuiz = selectMathRevisionQuizQuestions(mathRevisionData.quiz, null, 'q2');
    expect(sampledQuiz.length).toBe(10);
    ['addition', 'subtraction', 'mixed'].forEach((cat) => {
      expect(sampledQuiz.filter((q) => q.category === cat).length).toBeGreaterThanOrEqual(3);
    });

    // Render Q2 Math Topics screen & verify Section "Revision", practices, and final quiz appear without lesson cards
    const q2Term = getTermById('q2');
    const topicsHtml = clean(renderToString(
      React.createElement(SubjectTopicsView, {
        player: { name: 'Maya', avatar: 'fox', stars: 0 },
        term: q2Term,
        subject: q2Math
      })
    ));
    expect(topicsHtml).toContain('Revision');
    expect(topicsHtml).not.toContain('Lesson 1:');
    expect(topicsHtml).not.toContain('Treasure Quest (Island Math Adventure)');
    expect(topicsHtml).toContain('Practice 1: ➕ Addition Quests');
    expect(topicsHtml).toContain('Practice 2: ➖ Subtraction Quests');
    expect(topicsHtml).toContain('Practice 3: 🔄 Mixed Adventure Clues');
    expect(topicsHtml).toContain('Revision Final Quiz: Grand Adventure Math Quest');
  });

  it('18. Q2 Math Measuring Revision validates 3 practice sets, 50-question bank with measuring visuals (rulers, meters, estimate cards), and final quiz', () => {
    const q2Math = getSubjectByTermAndId('q2', 'math');
    expect(mathMeasuringData.weekId).toBe('measuring_revision');
    expect(mathMeasuringData.weekTitle).toBe('Measuring Revision');
    expect(mathMeasuringData.practices.length).toBe(3);
    expect(mathMeasuringData.quiz.questions.length).toBe(50);

    const clean = (html) => html.replace(/<!-- -->/g, '');

    // Validate all 50 quiz questions (unique IDs, 4 unique options, correct answer in options, valid measuringVisual)
    const seenIds = new Set();
    mathMeasuringData.quiz.questions.forEach((q) => {
      expect(seenIds.has(q.id)).toBe(false);
      seenIds.add(q.id);
      expect(q.options.length).toBe(4);
      expect(new Set(q.options).size).toBe(4);
      expect(q.options).toContain(q.answer);
      expect(q.measuringVisual).toBeDefined();
    });

    // Validate Practice sampling per category (10 questions each)
    mathMeasuringData.practices.forEach((practice) => {
      const picked = selectMathPracticeCategoryQuestions(mathMeasuringData.quiz, practice, null, 'q2');
      expect(picked.length).toBe(10);
      picked.forEach((q) => {
        expect(q.category).toBe(practice.category);
        const html = renderToString(
          React.createElement(QuestionDispatcher, {
            question: q,
            onSubmit: () => {},
            disabled: false,
            soundEnabled: false
          })
        );
        expect(html.length).toBeGreaterThan(40);
        // Verify measuring visual renders in HTML
        expect(html).toContain('measuring-visual-container');
      });
    });

    // Stratified 10-question final quiz guarantees >= 3 from each category (estimating, ruler_cm, comparing)
    const sampledQuiz = selectMathMeasuringQuizQuestions(mathMeasuringData.quiz, null, 'q2');
    expect(sampledQuiz.length).toBe(10);
    ['estimating', 'ruler_cm', 'comparing'].forEach((cat) => {
      expect(sampledQuiz.filter((q) => q.category === cat).length).toBeGreaterThanOrEqual(3);
    });

    // Render Q2 Math Topics screen & verify Measuring Revision section appears alongside Operations Revision
    const q2Term = getTermById('q2');
    const topicsHtml = clean(renderToString(
      React.createElement(SubjectTopicsView, {
        player: { name: 'Maya', avatar: 'fox', stars: 0 },
        term: q2Term,
        subject: q2Math
      })
    ));
    expect(topicsHtml).toContain('Revision');
    expect(topicsHtml).toContain('Measuring Revision');
    expect(topicsHtml).toContain('Practice 1: 📏 Estimating Length');
    expect(topicsHtml).toContain('Practice 2: 📐 Measuring with Rulers');
    expect(topicsHtml).toContain('Practice 3: ⚖️ Comparing Lengths &amp; Heights');
    expect(topicsHtml).toContain('Revision Final Quiz: Measuring Master Challenge');
  });

  it('19. Q2 English Revision Sheet validates all 33 questions across 4 parts (Verb Agreement, Proper Nouns, Vocabulary Blanks, Identifying Nouns) and Final Quiz', () => {
    const q2English = getSubjectByTermAndId('q2', 'english');
    expect(revisionSheetData.weekId).toBe('q2_revision_sheet');
    expect(revisionSheetData.weekTitle).toBe('Q2 Revision Sheet');
    expect(revisionSheetData.practices.length).toBe(4);
    expect(revisionSheetData.quiz.questions.length).toBe(33);

    const clean = (html) => html.replace(/<!-- -->/g, '');

    // Validate all 33 questions have unique IDs, 3-4 unique options, and exact answer inside options
    const seenIds = new Set();
    revisionSheetData.quiz.questions.forEach((q) => {
      expect(seenIds.has(q.id)).toBe(false);
      seenIds.add(q.id);
      expect(q.options.length).toBeGreaterThanOrEqual(3);
      expect(q.options.length).toBeLessThanOrEqual(4);
      expect(new Set(q.options).size).toBe(q.options.length);
      expect(q.options).toContain(q.answer);
    });

    // Validate Practice sampling returns all questions per category cleanly
    const expectedCounts = {
      verb_agreement: 9,
      proper_nouns: 5,
      fill_blanks: 10,
      noun_types: 9
    };
    revisionSheetData.practices.forEach((practice) => {
      const picked = selectPracticeCategoryQuestions(revisionSheetData.quiz, practice, null, 'q2');
      expect(picked.length).toBe(expectedCounts[practice.category]);
      picked.forEach((q) => {
        expect(q.category).toBe(practice.category);
        const html = renderToString(
          React.createElement(QuestionDispatcher, {
            question: q,
            onSubmit: () => {},
            disabled: false,
            soundEnabled: false
          })
        );
        expect(html.length).toBeGreaterThan(40);
      });
    });

    // Stratified 10-question final quiz guarantees >= 2 from each of 4 categories
    const sampledQuiz = selectRevisionSheetQuizQuestions(revisionSheetData.quiz, null, 'q2');
    expect(sampledQuiz.length).toBe(10);
    ['verb_agreement', 'proper_nouns', 'fill_blanks', 'noun_types'].forEach((cat) => {
      expect(sampledQuiz.filter((q) => q.category === cat).length).toBeGreaterThanOrEqual(2);
    });

    // Render Q2 English Topics screen inside Q2 Revision Sheet section & verify worksheets appear
    const q2Term = getTermById('q2');
    const topicsHtml = clean(renderToString(
      React.createElement(SubjectTopicsView, {
        player: { name: 'Maya', avatar: 'fox', stars: 0 },
        term: q2Term,
        subject: q2English,
        initialSectionKey: 'q2_revision_sheet'
      })
    ));
    expect(topicsHtml).toContain('Q2 Revision Sheet');
    expect(topicsHtml).toContain('Worksheet 1: Choose the Correct Verb Agreement');
    expect(topicsHtml).toContain('Worksheet 2: Find the Proper Noun');
    expect(topicsHtml).toContain('Worksheet 3: Vocabulary Fill in the Blanks');
    expect(topicsHtml).toContain('Worksheet 4: Person, Place, Thing, or Animal Nouns');
    expect(topicsHtml).toContain('Q2 Revision Sheet Final Quiz');
  });

  it('20. Q2 English Practice Questions validates all 173 questions across 6 parts (Spelling, Phonics, Vocab Sets 1-3, Strategy, Grammar) & Final Quiz', () => {
    const q2English = getSubjectByTermAndId('q2', 'english');
    expect(practiceQuestionsData.weekId).toBe('q2_practice_questions');
    expect(practiceQuestionsData.weekTitle).toBe('Q2 Practice Questions');
    expect(practiceQuestionsData.practices.length).toBe(6);
    expect(practiceQuestionsData.quiz.questions.length).toBe(173);

    const seenIds = new Set();
    practiceQuestionsData.quiz.questions.forEach((q) => {
      expect(seenIds.has(q.id)).toBe(false);
      seenIds.add(q.id);
      expect(q.options.length).toBeGreaterThanOrEqual(2);
      expect(q.options.length).toBeLessThanOrEqual(4);
      expect(new Set(q.options).size).toBe(q.options.length);
      expect(q.options).toContain(q.answer);
    });

    // Validate each of the 6 practice categories samples 10 valid questions & renders cleanly
    practiceQuestionsData.practices.forEach((practice) => {
      const picked = selectPracticeCategoryQuestions(practiceQuestionsData.quiz, practice, null, 'q2');
      expect(picked.length).toBe(10);
      picked.forEach((q) => {
        expect(q.category).toBe(practice.category);
        const html = renderToString(
          React.createElement(QuestionDispatcher, {
            question: q,
            onSubmit: () => {},
            disabled: false,
            soundEnabled: false
          })
        );
        expect(html.length).toBeGreaterThan(40);
      });
    });

    // Final Quiz draws >= 1 from each of the 6 categories (10 questions total)
    const sampledQuiz = selectPracticeQuestionsQuizQuestions(practiceQuestionsData.quiz, null, 'q2');
    expect(sampledQuiz.length).toBe(10);
    [
      'spelling',
      'phonics',
      'vocab_sets_1_2',
      'vocab_3_and_strategy',
      'grammar_sv',
      'grammar_nouns'
    ].forEach((cat) => {
      expect(sampledQuiz.filter((q) => q.category === cat).length).toBeGreaterThanOrEqual(1);
    });

    // Render Q2 Practice Questions section directly & verify all 6 parts + Final Quiz appear
    const clean = (html) => html.replace(/<!-- -->/g, '');
    const q2Term = getTermById('q2');
    const sectionHtml = clean(renderToString(
      React.createElement(SubjectTopicsView, {
        player: { name: 'Maya', avatar: 'fox', stars: 0 },
        term: q2Term,
        subject: q2English,
        initialSectionKey: 'q2_practice_questions'
      })
    ));
    expect(sectionHtml).toContain('Q2 Practice Questions');
    expect(sectionHtml).toContain('Part 1: Spelling');
    expect(sectionHtml).toContain('Part 2: Phonics');
    expect(sectionHtml).toContain('Part 3A: Vocabulary Sets 1 &amp; 2');
    expect(sectionHtml).toContain('Parts 3B &amp; 4: Vocab Set 3, Context Clues &amp; Multiple-Meaning');
    expect(sectionHtml).toContain('Part 5A: Grammar — Subject-Verb Agreement');
    expect(sectionHtml).toContain('Part 5B: Grammar — Nouns &amp; Proper Nouns');
    expect(sectionHtml).toContain('Q2 Practice Questions Final Quiz');
  });

  it('21. Q1 Arabic validates 4 interactive sections (Letters, Harakat Sounds, Shapes, First Words), section picker UI, flashcards, ArabicVisual cards, and quizzes', () => {
    const q1Arabic = getSubjectByTermAndId('q1', 'arabic');
    expect(q1Arabic).toBeDefined();
    expect(isSubjectActive(q1Arabic)).toBe(true);
    expect(q1Arabic.sectionPicker).toBe(true);
    expect(q1Arabic.icon).toBe('🌙');
    expect(q1Arabic.topics.length).toBe(18);

    expect(arabicLettersData.lessons.length).toBe(4);
    expect(arabicLettersData.quiz.questions.length).toBe(28);
    expect(arabicSoundsData.lessons.length).toBe(2);
    expect(arabicSoundsData.quiz.questions.length).toBe(27);
    expect(arabicShapesData.lessons.length).toBe(1);
    expect(arabicShapesData.quiz.questions.length).toBe(14);
    expect(arabicWordsData.lessons.length).toBe(2);
    expect(arabicWordsData.quiz.questions.length).toBe(16);

    const clean = (html) => html.replace(/<!-- -->/g, '');
    const q1Term = getTermById('q1');

    // HomeView for Q1 includes Arabic card
    const q1HomeHtml = clean(renderToString(
      React.createElement(HomeView, {
        player: { name: 'Maya', avatar: 'fox', stars: 0 },
        activeTermId: 'q1'
      })
    ));
    expect(q1HomeHtml).toContain('Arabic');

    // Initial Q1 Arabic view renders 4 clean Section Picker cards without dumping all 18 activities
    const pickerHtml = clean(renderToString(
      React.createElement(SubjectTopicsView, {
        player: { name: 'Maya', avatar: 'fox', stars: 0 },
        term: q1Term,
        subject: q1Arabic
      })
    ));
    expect(pickerHtml).toContain('1. Arabic Letters');
    expect(pickerHtml).toContain('2. Letter Sounds &amp; Harakat');
    expect(pickerHtml).toContain('3. Letter Shapes &amp; Positions');
    expect(pickerHtml).toContain('4. First Words &amp; Blending');
    expect(pickerHtml).not.toContain('Lesson 1: Letters أ to خ');

    // Opening Section 2 (Sounds & Harakat) shows its lessons, practices, and quiz
    const soundsSectionHtml = clean(renderToString(
      React.createElement(SubjectTopicsView, {
        player: { name: 'Maya', avatar: 'fox', stars: 0 },
        term: q1Term,
        subject: q1Arabic,
        initialSectionKey: 'ar_sec2_sounds'
      })
    ));
    expect(soundsSectionHtml).toContain('All Arabic Sections');
    expect(soundsSectionHtml).toContain('Short Vowels — Fatha, Kasra &amp; Damma');
    expect(soundsSectionHtml).toContain('Sukun (ـْ) &amp; Long Vowels');
    expect(soundsSectionHtml).toContain('Section 2 Quiz: Letter Sounds Master');

    // Validate all questions across all 4 sections + FlashcardLesson & QuestionDispatcher rendering
    [arabicLettersData, arabicSoundsData, arabicShapesData, arabicWordsData].forEach((sec) => {
      const seenIds = new Set();
      sec.quiz.questions.forEach((q) => {
        expect(seenIds.has(q.id)).toBe(false);
        seenIds.add(q.id);
        expect(q.options.length).toBeGreaterThanOrEqual(2);
        expect(new Set(q.options).size).toBe(q.options.length);
        expect(q.options).toContain(q.answer);
      });

      sec.practices.forEach((pr) => {
        const picked = selectArabicPracticeQuestions(sec.quiz, pr, null, 'q1');
        expect(picked.length).toBe(10);
        picked.forEach((q) => {
          const html = renderToString(
            React.createElement(QuestionDispatcher, {
              question: q,
              onSubmit: () => {},
              disabled: false,
              soundEnabled: false
            })
          );
          expect(html.length).toBeGreaterThan(40);
        });
      });

      const sampled = selectArabicQuizQuestions(sec.quiz, [], null, 'q1');
      expect(sampled.length).toBe(10);

      sec.lessons.forEach((lesson) => {
        const firstCardHtml = clean(renderToString(
          React.createElement(FlashcardLesson, {
            player: { name: 'Maya', avatar: 'fox', stars: 0 },
            termId: 'q1',
            subject: q1Arabic,
            topic: {
              id: lesson.id,
              title: lesson.title,
              icon: lesson.icon,
              lessonData: lesson
            },
            settings: { soundEnabled: true, spokenPraiseEnabled: true }
          })
        ));
        expect(firstCardHtml).toContain('Card 1 of');
      });
    });

    // Verify ArabicVisual renders cleanly for letter_card, haraka_sound, letter_shapes, and word_blend
    const harakaQ = arabicSoundsData.quiz.questions.find((q) => q.arabicVisual?.type === 'haraka_sound');
    const shapeQ = arabicShapesData.quiz.questions.find((q) => q.arabicVisual?.type === 'letter_shapes');
    const blendQ = arabicWordsData.quiz.questions.find((q) => q.arabicVisual?.type === 'word_blend');
    [harakaQ, shapeQ, blendQ].forEach((q) => {
      const html = renderToString(
        React.createElement(QuestionDispatcher, {
          question: { ...q, type: 'choice' },
          onSubmit: () => {},
          disabled: false,
          soundEnabled: false
        })
      );
      expect(html).toContain('arabic-visual-card');
    });
  });
});
