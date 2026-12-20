import type { AcademyArticle, ArticleReference } from './types';

/*
 * The academy's own reading helpers, kept apart from the screen so they can be
 * tested on their own: which domains have an article to show, the search over
 * the articles, the saved list, and the one check every reference must pass.
 */

/** Only the domains that have an article today: a filter must find a record. */
export function domainsWithArticles(
  domainOrder: readonly string[],
  articles: readonly AcademyArticle[],
): string[] {
  const has = new Set(articles.map((article) => article.domain));
  return domainOrder.filter((domain) => has.has(domain));
}

/**
 * The articles a search finds: the words must all appear in the title, summary,
 * domain or body (Persian letters are compared after normalisation of Arabic
 * yeh/kaf and the zero-width joiner is ignored).
 */
export function searchArticles(
  articles: readonly AcademyArticle[],
  query: string,
): AcademyArticle[] {
  const words = normalise(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [...articles];
  return articles.filter((article) => {
    const haystack = normalise(
      [article.title, article.summary, article.domain, ...article.body].join(' '),
    );
    return words.every((word) => haystack.includes(word));
  });
}

/** Which articles a reader saved, newest first, and never the same one twice. */
export function toggleBookmark(ids: readonly string[], id: string): string[] {
  if (!id || id.length > 80) return [...ids];
  if (ids.includes(id)) return ids.filter((saved) => saved !== id);
  return [id, ...ids];
}

export function isBookmarked(ids: readonly string[], id: string): boolean {
  return ids.includes(id);
}

/** Only an https address on the organisation's own page is made a link. */
export function safeReferences(article: AcademyArticle): ArticleReference[] {
  return article.references.filter(
    (reference) =>
      reference.label.trim().length > 0 && /^https:\/\/[a-z0-9.-]+\.[a-z]{2,}([/?#]|$)/i.test(reference.url),
  );
}

const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

function normalise(value: string): string {
  return value
    .replace(/[\u200c\u200f\u200e]/g, '')
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[۰-۹]/g, (digit) => PERSIAN_DIGITS.indexOf(digit).toString())
    .toLocaleLowerCase()
    .trim();
}
