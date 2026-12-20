import assert from 'node:assert/strict';
import test from 'node:test';
import {
  domainsWithArticles,
  isBookmarked,
  safeReferences,
  searchArticles,
  toggleBookmark,
} from './articles';
import { ACADEMY_DOMAINS, SEED_ARTICLES } from './seedData';

test('every requested subject has at least one Persian article to open', () => {
  // The ten subjects the owner asked for, each matched by the articles' own text
  // rather than by a hand-kept list of ids.
  const subjects = [
    ['اضطراب', 'اضطراب و استرس'],
    ['افسردگی', 'افسردگی و سلامت هیجانی'],
    ['روابط', 'روابط و زوج‌ها'],
    ['فرزندپروری', 'فرزندپروری و رشد کودک'],
    ['نوجوان', 'نوجوانی'],
    ['خواب', 'خواب و عادت‌های رفتاری'],
    ['عزت', 'عزت‌نفس'],
    ['تروما', 'تروما و سوگ'],
    ['عود', 'اعتیاد و پیشگیری از عود'],
    ['رشد فردی', 'رشد فردی'],
  ] as const;
  for (const [word, subject] of subjects) {
    const found = searchArticles(SEED_ARTICLES, word);
    assert.ok(found.length > 0, `${subject} has no article`);
  }
  assert.ok(SEED_ARTICLES.length >= 12);
});

test('a filter chip is offered only for a domain that has an article', () => {
  const offered = domainsWithArticles(ACADEMY_DOMAINS, SEED_ARTICLES);
  assert.ok(offered.length > 0);
  assert.ok(offered.length <= ACADEMY_DOMAINS.length);
  for (const domain of offered) {
    assert.ok(
      SEED_ARTICLES.some((article) => article.domain === domain),
      `${domain} is offered with no article behind it`,
    );
  }
  for (const article of SEED_ARTICLES) {
    assert.ok(ACADEMY_DOMAINS.includes(article.domain), `${article.id} is outside the domains`);
  }
});

test('a search must match every word it is given, and an empty search shows all', () => {
  assert.equal(searchArticles(SEED_ARTICLES, '').length, SEED_ARTICLES.length);
  assert.equal(searchArticles(SEED_ARTICLES, '   ').length, SEED_ARTICLES.length);
  assert.equal(searchArticles(SEED_ARTICLES, 'واژه‌ای که نیست').length, 0);
  const sleep = searchArticles(SEED_ARTICLES, 'خواب');
  assert.ok(sleep.length >= 1);
  for (const article of sleep) {
    const text = [article.title, article.summary, article.domain, ...article.body].join(' ');
    assert.ok(/خواب/.test(text));
  }
  // Arabic yeh and kaf and the zero-width joiner do not hide a match.
  assert.equal(
    searchArticles(SEED_ARTICLES, 'روانشناسي').length,
    searchArticles(SEED_ARTICLES, 'روان‌شناسی').length,
  );
});

test('a bookmark keeps one id once, newest first, and removes on the second tap', () => {
  assert.deepEqual(toggleBookmark([], 'art-a'), ['art-a']);
  assert.deepEqual(toggleBookmark(['art-b'], 'art-a'), ['art-a', 'art-b']);
  assert.deepEqual(toggleBookmark(['art-a', 'art-b'], 'art-b'), ['art-a']);
  assert.deepEqual(toggleBookmark(['art-a'], 'art-a'), []);
  assert.deepEqual(toggleBookmark(['art-a'], ''), ['art-a']);
  assert.equal(isBookmarked(['art-a'], 'art-a'), true);
  assert.equal(isBookmarked(['art-a'], 'art-b'), false);
  // Every seeded id is short enough to be kept.
  for (const article of SEED_ARTICLES) {
    assert.ok(toggleBookmark([], article.id).length === 1);
  }
});

test('every article carries a date, an author and a real https source it can open', () => {
  for (const article of SEED_ARTICLES) {
    assert.ok(article.publishedAt.trim().length > 0, `${article.id} has no date`);
    assert.ok(article.authorName.trim().length > 0, `${article.id} has no author`);
    assert.ok(article.authorCredential.trim().length > 0, `${article.id} has no credential line`);
    assert.ok(article.references.length > 0, `${article.id} has no references`);
    const safe = safeReferences(article);
    assert.ok(safe.length > 0, `${article.id} has no openable https reference`);
    for (const reference of safe) {
      assert.match(reference.url, /^https:\/\//);
      assert.ok(reference.label.trim().length > 0);
    }
  }
});

test('a reference that is not https is never made a link', () => {
  const article = SEED_ARTICLES[0];
  const withUnsafe = {
    ...article,
    references: [
      { label: 'good', url: 'https://www.who.int/health-topics/mental-health' },
      { label: 'plain', url: 'http://example.org/page' },
      { label: 'script', url: 'javascript:alert(1)' },
    ],
  };
  assert.deepEqual(
    safeReferences(withUnsafe).map((reference) => reference.label),
    ['good'],
  );
});
