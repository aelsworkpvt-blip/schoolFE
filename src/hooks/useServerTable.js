import { useCallback, useEffect, useState } from "react";
import { normalizeApiError } from "../api/helpers";

const DEFAULT_QUERY = {
  page: 0,
  limit: 10,
  search: "",
  sortBy: "",
  sortOrder: "desc",
  filters: {},
};

function useServerTable(fetcher, options = {}) {
  const [query, setQuery] = useState({
    ...DEFAULT_QUERY,
    ...options.initialQuery,
    filters: options.initialQuery?.filters || {},
  });
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let isCurrent = true;

    const fetchData = async () => {
      setLoading(true);
      setError("");
      try {
        const result = await fetcher(query);
        if (!isCurrent) {
          return;
        }
        setRows(result?.rows || []);
        setTotal(result?.total || 0);
      } catch (err) {
        if (!isCurrent) {
          return;
        }
        setError(normalizeApiError(err, "Unable to fetch records"));
      } finally {
        if (isCurrent) {
          setLoading(false);
        }
      }
    };

    fetchData();
    return () => {
      isCurrent = false;
    };
  }, [fetcher, query, reloadTick]);

  const setSearch = useCallback((search) => {
    const normalized = String(search ?? "");
    setQuery((prev) => {
      if (prev.search === normalized && prev.page === 0) {
        return prev;
      }
      return { ...prev, search: normalized, page: 0 };
    });
  }, []);

  const setPage = useCallback((page) => {
    setQuery((prev) => {
      if (prev.page === page) {
        return prev;
      }
      return { ...prev, page };
    });
  }, []);

  const setLimit = useCallback((event) => {
    const limit = Number(event.target.value);
    if (!Number.isFinite(limit) || limit <= 0) {
      return;
    }
    setQuery((prev) => {
      if (prev.limit === limit && prev.page === 0) {
        return prev;
      }
      return { ...prev, limit, page: 0 };
    });
  }, []);

  const setFilter = useCallback((name, value) => {
    setQuery((prev) => {
      if (prev.filters?.[name] === value && prev.page === 0) {
        return prev;
      }
      return {
        ...prev,
        page: 0,
        filters: { ...prev.filters, [name]: value },
      };
    });
  }, []);

  const toggleSort = useCallback((field) => {
    setQuery((prev) => {
      const nextOrder =
        prev.sortBy !== field ? "asc" : prev.sortOrder === "asc" ? "desc" : "asc";
      return { ...prev, sortBy: field, sortOrder: nextOrder, page: 0 };
    });
  }, []);

  const reload = useCallback(() => {
    setReloadTick((prev) => prev + 1);
  }, []);

  return {
    query,
    rows,
    total,
    loading,
    error,
    setSearch,
    setPage,
    setLimit,
    setFilter,
    toggleSort,
    reload,
    setQuery,
  };
}

export default useServerTable;
