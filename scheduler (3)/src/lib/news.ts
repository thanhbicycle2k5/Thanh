export function selectDiverseNews<T extends { source: string }>(
  articles: readonly T[],
  limit: number,
): T[] {
  const articlesBySource = new Map<string, T[]>();
  for (const article of articles) {
    const sourceArticles = articlesBySource.get(article.source) ?? [];
    sourceArticles.push(article);
    articlesBySource.set(article.source, sourceArticles);
  }

  const selected: T[] = [];
  const sources = [...articlesBySource.values()];
  for (let index = 0; selected.length < limit; index += 1) {
    let foundArticle = false;
    for (const sourceArticles of sources) {
      const article = sourceArticles[index];
      if (article) {
        selected.push(article);
        foundArticle = true;
        if (selected.length === limit) break;
      }
    }
    if (!foundArticle) break;
  }

  return selected;
}
