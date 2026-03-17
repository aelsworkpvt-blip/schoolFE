const TRAINER_STORAGE_KEY = "gym_admin_trainers_v1";

function safeJsonParse(value, fallback) {
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

function createId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `trainer_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

function normalizeString(value) {
  return String(value || "").trim();
}

function normalizeStringArray(values = []) {
  return Array.from(
    new Set(
      (Array.isArray(values) ? values : [])
        .map((value) => normalizeString(value))
        .filter(Boolean)
    )
  );
}

function normalizeNumber(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function normalizeTrainer(item = {}) {
  return {
    id: item.id || createId(),
    gymId: normalizeString(item.gymId),
    fullName: normalizeString(item.fullName),
    phoneNumber: normalizeString(item.phoneNumber),
    whatsappNumber: normalizeString(item.whatsappNumber),
    email: normalizeString(item.email),
    gender: normalizeString(item.gender).toUpperCase(),
    photo: normalizeString(item.photo),
    trainerType: normalizeString(item.trainerType).toUpperCase() || "PERSONAL",
    specializations: normalizeStringArray(item.specializations),
    experienceYears: normalizeNumber(item.experienceYears),
    workingDays: normalizeStringArray(item.workingDays).map((value) => value.toUpperCase()),
    workingHoursStart: normalizeString(item.workingHoursStart),
    workingHoursEnd: normalizeString(item.workingHoursEnd),
    status: normalizeString(item.status).toUpperCase() || "ACTIVE",
    compensationEnabled: Boolean(item.compensationEnabled),
    paymentModel: normalizeString(item.paymentModel).toUpperCase(),
    fixedAmount: normalizeNumber(item.fixedAmount),
    perSessionRate: normalizeNumber(item.perSessionRate),
    commissionPercent: normalizeNumber(item.commissionPercent),
    createdAt: item.createdAt || new Date().toISOString(),
    updatedAt: item.updatedAt || item.createdAt || new Date().toISOString(),
  };
}

function readStoredTrainers() {
  if (typeof localStorage === "undefined") {
    return [];
  }
  const raw = localStorage.getItem(TRAINER_STORAGE_KEY);
  const parsed = safeJsonParse(raw || "[]", []);
  return Array.isArray(parsed) ? parsed.map(normalizeTrainer) : [];
}

function writeStoredTrainers(rows) {
  if (typeof localStorage === "undefined") {
    return;
  }
  localStorage.setItem(TRAINER_STORAGE_KEY, JSON.stringify(rows));
}

function matchSearch(row, search) {
  const normalizedSearch = normalizeString(search).toLowerCase();
  if (!normalizedSearch) {
    return true;
  }
  return [
    row.fullName,
    row.phoneNumber,
    row.whatsappNumber,
    row.email,
    row.trainerType,
    ...(row.specializations || []),
  ]
    .join(" ")
    .toLowerCase()
    .includes(normalizedSearch);
}

function sortRows(rows, sortBy, sortOrder = "asc") {
  if (!sortBy) {
    return rows;
  }

  const direction = String(sortOrder || "asc").toLowerCase() === "desc" ? -1 : 1;
  return [...rows].sort((left, right) => {
    const leftValue = left?.[sortBy];
    const rightValue = right?.[sortBy];

    if (leftValue === rightValue) {
      return 0;
    }

    if (leftValue === undefined || leftValue === null || leftValue === "") {
      return 1;
    }
    if (rightValue === undefined || rightValue === null || rightValue === "") {
      return -1;
    }

    if (typeof leftValue === "number" && typeof rightValue === "number") {
      return (leftValue - rightValue) * direction;
    }

    return String(leftValue).localeCompare(String(rightValue)) * direction;
  });
}

export async function getTrainers(query = {}) {
  const filters = query.filters || {};
  const rows = sortRows(
    readStoredTrainers()
      .filter((row) => (!filters.gymId ? true : row.gymId === filters.gymId))
      .filter((row) => (!filters.status ? true : row.status === String(filters.status).toUpperCase()))
      .filter((row) => matchSearch(row, query.search)),
    query.sortBy || "createdAt",
    query.sortOrder || "desc"
  );

  const page = Number(query.page || 0);
  const limit = Number(query.limit || 10);
  const start = page * limit;
  return {
    rows: rows.slice(start, start + limit),
    total: rows.length,
  };
}

export async function getTrainerById(trainerId) {
  const trainer = readStoredTrainers().find((row) => row.id === trainerId);
  if (!trainer) {
    throw new Error("Trainer not found");
  }
  return trainer;
}

export async function createTrainer(payload = {}) {
  const current = readStoredTrainers();
  const now = new Date().toISOString();
  const nextTrainer = normalizeTrainer({
    ...payload,
    id: createId(),
    createdAt: now,
    updatedAt: now,
  });
  writeStoredTrainers([nextTrainer, ...current]);
  return nextTrainer;
}

export async function updateTrainer(trainerId, payload = {}) {
  const current = readStoredTrainers();
  let updatedTrainer = null;
  const nextRows = current.map((row) => {
    if (row.id !== trainerId) {
      return row;
    }
    updatedTrainer = normalizeTrainer({
      ...row,
      ...payload,
      id: row.id,
      gymId: payload.gymId || row.gymId,
      createdAt: row.createdAt,
      updatedAt: new Date().toISOString(),
    });
    return updatedTrainer;
  });

  if (!updatedTrainer) {
    throw new Error("Trainer not found");
  }

  writeStoredTrainers(nextRows);
  return updatedTrainer;
}

export async function updateTrainerStatus(trainerId, status) {
  return updateTrainer(trainerId, { status: String(status || "").toUpperCase() });
}
