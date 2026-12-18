import React from 'react';

/**
 * Kid-friendly visual cards for Q1 Arabic:
 * 1. 'letter_card': Giant RTL Arabic letter badge + optional picture word & pronunciation clue
 * 2. 'haraka_sound': Highlighted letter + Haraka vowel sign with kid-friendly mouth/motion cue
 * 3. 'letter_shapes': 4-position shape strip (Beginning, Middle, End, Standalone)
 * 4. 'word_blend': Colorful letter-by-letter blending strip leading to the full Arabic word
 */
export default function ArabicVisual({ visual, compact = false }) {
  if (!visual) return null;

  const { type } = visual;

  if (type === 'letter_card') {
    const {
      letter = 'أ',
      name = 'Alif',
      soundHint = '/a/',
      emoji = '',
      word = '',
      wordMeaning = '',
      accent = '#059669'
    } = visual;

    return (
      <div className={`arabic-visual-card ${compact ? 'arabic-visual-compact' : ''}`}>
        <div className="arabic-letter-hero-row">
          <div className="arabic-letter-tile" style={{ '--ar-accent': accent }} dir="rtl" lang="ar">
            {letter}
          </div>
          {emoji && word && (
            <div className="arabic-word-preview" dir="rtl" lang="ar">
              <span className="arabic-preview-emoji" aria-hidden="true">{emoji}</span>
              <span className="arabic-preview-word">{word}</span>
              {wordMeaning && <span className="arabic-preview-en" dir="ltr">{wordMeaning}</span>}
            </div>
          )}
        </div>
        <div className="arabic-meta-pills">
          {name && <span className="arabic-pill arabic-pill-name">{name}</span>}
          {soundHint && <span className="arabic-pill arabic-pill-sound">🔊 {soundHint}</span>}
        </div>
      </div>
    );
  }

  if (type === 'haraka_sound') {
    const {
      syllable = 'بَ',
      harakaName = 'Fatha (ـَ)',
      mouthCue = '😮 Open mouth up! /a/',
      exampleWord = '',
      exampleEmoji = '',
      badgeColor = '#0284C7'
    } = visual;

    return (
      <div className={`arabic-visual-card arabic-haraka-card ${compact ? 'arabic-visual-compact' : ''}`}>
        <div className="arabic-haraka-top">
          <div className="arabic-haraka-syllable" style={{ borderColor: badgeColor, color: badgeColor }} dir="rtl" lang="ar">
            {syllable}
          </div>
          <div className="arabic-haraka-info">
            <span className="arabic-haraka-badge" style={{ backgroundColor: badgeColor }}>
              {harakaName}
            </span>
            <p className="arabic-haraka-cue">{mouthCue}</p>
            {exampleWord && (
              <div className="arabic-haraka-example">
                {exampleEmoji && <span aria-hidden="true">{exampleEmoji}</span>}
                <span className="arabic-inline-word" dir="rtl" lang="ar">{exampleWord}</span>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (type === 'letter_shapes') {
    const {
      letterName = 'Baa (ب)',
      activePosition = 'start', // 'start' | 'middle' | 'end' | 'isolated' | 'all'
      forms = { start: 'بـ', middle: 'ـبـ', end: 'ـب', isolated: 'ب' },
      ruleNote = ''
    } = visual;

    const boxes = [
      { key: 'start', label: 'Start', form: forms.start },
      { key: 'middle', label: 'Middle', form: forms.middle },
      { key: 'end', label: 'End', form: forms.end },
      { key: 'isolated', label: 'Alone', form: forms.isolated }
    ];

    return (
      <div className={`arabic-visual-card arabic-shapes-card ${compact ? 'arabic-visual-compact' : ''}`}>
        <div className="arabic-shapes-header">
          <span className="arabic-pill arabic-pill-name">🧩 {letterName}</span>
          {ruleNote && <span className="arabic-shapes-note">{ruleNote}</span>}
        </div>
        <div className="arabic-shapes-grid">
          {boxes.map((b) => {
            const isActive = activePosition === 'all' || activePosition === b.key;
            return (
              <div
                key={b.key}
                className={`arabic-shape-box ${isActive ? 'arabic-shape-active' : 'arabic-shape-muted'}`}
              >
                <span className="arabic-shape-glyph" dir="rtl" lang="ar">{b.form}</span>
                <span className="arabic-shape-label">{b.label}</span>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (type === 'word_blend') {
    const {
      letters = [],
      word = '',
      emoji = '',
      meaning = ''
    } = visual;

    return (
      <div className={`arabic-visual-card arabic-blend-card ${compact ? 'arabic-visual-compact' : ''}`}>
        {letters.length > 0 && (
          <div className="arabic-blend-tiles" dir="rtl" lang="ar">
            {letters.map((ch, idx) => (
              <React.Fragment key={idx}>
                <span className="arabic-blend-tile">{ch}</span>
                {idx < letters.length - 1 && <span className="arabic-blend-plus">+</span>}
              </React.Fragment>
            ))}
          </div>
        )}
        <div className="arabic-blend-result">
          {emoji && <span className="arabic-preview-emoji" aria-hidden="true">{emoji}</span>}
          {word && <span className="arabic-blend-full-word" dir="rtl" lang="ar">{word}</span>}
          {meaning && <span className="arabic-pill arabic-pill-sound">{meaning}</span>}
        </div>
      </div>
    );
  }

  return null;
}
