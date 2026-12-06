import { useCallback, useEffect, useRef, useState } from 'react';
import type { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import { api, errorMessage } from './api';

export const PAGE_SIZE = 10;
/** How close to the bottom (px) the next page starts loading */
const NEAR_END = 400;

export interface InfiniteList<T> {
  rows: T[];
  total: number;
  /** First page loading (or reloading after the filters changed) */
  loading: boolean;
  loadingMore: boolean;
  hasMore: boolean;
  error: string | null;
  /** Fields of the response besides data/pagination (e.g. a summary) */
  extra: Record<string, any>;
  loadMore: () => void;
  /** Starts again from the first page (filters changed, item created) */
  reset: () => void;
  /** Loads again what is already on screen, keeping the scroll (after editing a row) */
  refresh: () => Promise<void>;
}

/**
 * Pages of a list endpoint (`?page=&limit=`) appended as the user scrolls. Changing `params`
 * (e.g. a debounced search) starts again from the first page; late answers of old params are ignored.
 */
export function useInfiniteList<T extends { id: string }>(
  endpoint: string,
  params: Record<string, unknown>,
  { enabled = true, fallbackError = 'Não foi possível carregar a lista.' }: { enabled?: boolean; fallbackError?: string } = {}
): InfiniteList<T> {
  const [rows, setRows] = useState<T[]>([]);
  const [total, setTotal] = useState(0);
  const [extra, setExtra] = useState<Record<string, any>>({});
  const [loading, setLoading] = useState(enabled);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const key = JSON.stringify(params);
  const generation = useRef(0);
  const pages = useRef(0);
  const busy = useRef(false);
  const done = useRef(false);

  const fetchPage = useCallback(
    async (page: number, limit: number) => {
      const res = await api.get(endpoint, { params: { ...JSON.parse(key), page, limit } });
      const { data, pagination, success: _s, ...rest } = res.data ?? {};
      return { data: (data ?? []) as T[], total: Number(pagination?.total ?? (data ?? []).length), rest };
    },
    [endpoint, key]
  );

  const reset = useCallback(async () => {
    const gen = ++generation.current;
    busy.current = true;
    done.current = false;
    pages.current = 0;
    setLoading(true);
    setLoadingMore(false);
    setError(null);
    try {
      const r = await fetchPage(1, PAGE_SIZE);
      if (gen !== generation.current) return;
      pages.current = 1;
      done.current = r.data.length >= r.total || r.data.length < PAGE_SIZE;
      setRows(r.data);
      setTotal(r.total);
      setExtra(r.rest);
    } catch (e) {
      if (gen !== generation.current) return;
      setRows([]);
      setTotal(0);
      setError(errorMessage(e, fallbackError));
    } finally {
      if (gen === generation.current) {
        busy.current = false;
        setLoading(false);
      }
    }
  }, [fetchPage, fallbackError]);

  const loadMore = useCallback(async () => {
    if (busy.current || done.current || pages.current === 0) return;
    const gen = generation.current;
    busy.current = true;
    setLoadingMore(true);
    try {
      const r = await fetchPage(pages.current + 1, PAGE_SIZE);
      if (gen !== generation.current) return;
      pages.current += 1;
      // a row created meanwhile shifts the pages by one: skip what is already listed
      setRows((prev) => {
        const seen = new Set(prev.map((x) => x.id));
        const next = [...prev, ...r.data.filter((x) => !seen.has(x.id))];
        done.current = r.data.length < PAGE_SIZE || next.length >= r.total;
        return next;
      });
      setTotal(r.total);
      setExtra(r.rest);
    } catch (e) {
      if (gen === generation.current) setError(errorMessage(e, fallbackError));
    } finally {
      if (gen === generation.current) {
        busy.current = false;
        setLoadingMore(false);
      }
    }
  }, [fetchPage, fallbackError]);

  const refresh = useCallback(async () => {
    if (pages.current === 0) return reset();
    const gen = ++generation.current;
    busy.current = true;
    setLoadingMore(false); // a page still on its way is dropped
    try {
      const r = await fetchPage(1, pages.current * PAGE_SIZE);
      if (gen !== generation.current) return;
      done.current = r.data.length >= r.total || r.data.length < pages.current * PAGE_SIZE;
      setRows(r.data);
      setTotal(r.total);
      setExtra(r.rest);
      setError(null);
    } catch (e) {
      if (gen === generation.current) setError(errorMessage(e, fallbackError));
    } finally {
      if (gen === generation.current) busy.current = false;
    }
  }, [fetchPage, reset, fallbackError]);

  useEffect(() => {
    if (enabled) reset();
  }, [enabled, reset]);

  return {
    rows,
    total,
    loading,
    loadingMore,
    hasMore: !loading && rows.length < total,
    error,
    extra,
    loadMore,
    reset,
    refresh,
  };
}

/**
 * Props for the ScrollView that holds the list: loads the next page near the bottom, and keeps loading
 * while the content is shorter than the screen (otherwise there would be nothing to scroll).
 */
export function useScrollToLoad(list: Pick<InfiniteList<unknown>, 'hasMore' | 'loadMore' | 'loading' | 'loadingMore'>) {
  const viewport = useRef(0);
  const content = useRef(0);
  const { hasMore, loadMore, loading, loadingMore } = list;

  const check = useCallback(
    (offset = 0) => {
      if (hasMore && !loading && !loadingMore && viewport.current > 0 && offset + viewport.current >= content.current - NEAR_END) {
        loadMore();
      }
    },
    [hasMore, loadMore, loading, loadingMore]
  );
  const offset = useRef(0);

  // after a page arrives the content grows; if it still fits the screen, ask for the next one
  useEffect(() => {
    check(offset.current);
  }, [check]);

  return {
    scrollEventThrottle: 100,
    onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { contentOffset, layoutMeasurement, contentSize } = e.nativeEvent;
      offset.current = contentOffset.y;
      viewport.current = layoutMeasurement.height;
      content.current = contentSize.height;
      check(contentOffset.y);
    },
    onLayout: (e: LayoutChangeEvent) => {
      viewport.current = e.nativeEvent.layout.height;
      check(offset.current);
    },
    onContentSizeChange: (_w: number, h: number) => {
      content.current = h;
      check(offset.current);
    },
  };
}

/** The value after it stopped changing for `ms` (for search fields). */
export function useDebounced<T>(value: T, ms = 350): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export interface SearchList<T> {
  search: string;
  setSearch: (text: string) => void;
  /** The debounced, trimmed search actually sent to the API */
  term: string;
  list: InfiniteList<T>;
  /** Spread on the page's ScrollView (`<Page scroll={...}>`) */
  scroll: ReturnType<typeof useScrollToLoad>;
}

/**
 * The standard list of a screen: a search field (sent as `?search=`), extra `filters` (e.g. status) and pages of 10
 * that load as the page scrolls. Changing the search or a filter starts again from the top.
 */
export function useSearchList<T extends { id: string }>(
  endpoint: string,
  { filters = {}, initialSearch = '', fallbackError }: { filters?: Record<string, unknown>; initialSearch?: string; fallbackError?: string } = {}
): SearchList<T> {
  const [search, setSearch] = useState(initialSearch);
  // a new initial search (e.g. ?q= from a link of another screen) replaces what is typed
  useEffect(() => setSearch(initialSearch), [initialSearch]);
  const term = useDebounced(search.trim());
  const params = { ...filters, search: term || undefined };
  const list = useInfiniteList<T>(endpoint, params, { fallbackError });
  const scroll = useScrollToLoad(list);
  return { search, setSearch, term, list, scroll };
}
