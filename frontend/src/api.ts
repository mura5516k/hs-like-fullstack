export type AuthUser = {
  id: string;
  email: string;
};

export type AuthResponse = {
  token: string;
  user: AuthUser;
};

export type RankingRow = {
  rank: number;
  id: string;
  name: string;
  level: number;
  exp: number;
  updatedAt: string;
};

export type RankingResponse = {
  sortBy: "level" | "exp";
  limit: number;
  total: number;
  rankings: RankingRow[];
};

const API_BASE = "http://localhost:3000/api/v1";

const fetchJson = async <T>(input: RequestInfo, init?: RequestInit): Promise<T> => {
  const response = await fetch(input, {
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {})
    },
    ...init
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(text || `Request failed: ${response.status}`);
  }

  return (await response.json()) as T;
};

export const signUp = (email: string, password: string) =>
  fetchJson<AuthResponse>(`${API_BASE}/auth/signup`, {
    method: "POST",
    body: JSON.stringify({ email, password })
  });

export const logIn = (email: string, password: string) =>
  fetchJson<AuthResponse>(`${API_BASE}/auth/login`, {
    method: "POST",
    body: JSON.stringify({ email, password })
  });

export const getRanking = (sortBy: "level" | "exp" = "level", limit = 10) =>
  fetchJson<RankingResponse>(`${API_BASE}/ranking?sortBy=${sortBy}&limit=${limit}`);
