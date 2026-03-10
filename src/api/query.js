export function buildListParams(query = {}) {
  const params = {
    page: (query.page || 0) + 1,
    limit: query.limit || 10,
  };

  if (query.search) {
    params.search = query.search;
  }
  if (query.sortBy) {
    params.sortBy = query.sortBy;
    params.sortOrder = query.sortOrder || "asc";
  }

  const filters = query.filters || {};
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      params[key] = value;
    }
  });

  return params;
}

