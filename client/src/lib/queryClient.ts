import { QueryClient, QueryFunction } from "@tanstack/react-query";

let lastSessionExpiredAt = 0;
function handleSessionExpired() {
  const now = Date.now();
  if (now - lastSessionExpiredAt < 5000) return;
  lastSessionExpiredAt = now;
  if (typeof window === "undefined") return;
  const path = window.location.pathname + window.location.search;
  const publicPaths = ["/", "/auth", "/marketplace", "/pay/", "/year-in-review", "/valuation", "/trade-calculator"];
  const isPublic = publicPaths.some(p => path === p || path.startsWith(p));
  if (isPublic || path.startsWith("/auth")) return;
  const returnUrl = encodeURIComponent(path);
  window.location.href = `/auth?returnUrl=${returnUrl}&session=expired`;
}

async function throwIfResNotOk(res: Response) {
  if (!res.ok) {
    const text = (await res.text()) || res.statusText;
    if (res.status === 401) handleSessionExpired();
    throw new Error(`${res.status}: ${text}`);
  }
}

export async function apiRequest(
  method: string,
  url: string,
  data?: unknown | undefined,
): Promise<Response> {
  const res = await fetch(url, {
    method,
    headers: data ? { "Content-Type": "application/json" } : {},
    body: data ? JSON.stringify(data) : undefined,
    credentials: "include",
  });

  await throwIfResNotOk(res);
  return res;
}

type UnauthorizedBehavior = "returnNull" | "throw";
export const getQueryFn: <T>(options: {
  on401: UnauthorizedBehavior;
}) => QueryFunction<T> =
  ({ on401: unauthorizedBehavior }) =>
  async ({ queryKey }) => {
    const res = await fetch(queryKey.join("/") as string, {
      credentials: "include",
    });

    if (unauthorizedBehavior === "returnNull" && res.status === 401) {
      return null;
    }

    if (res.status === 401) handleSessionExpired();
    await throwIfResNotOk(res);
    return await res.json();
  };

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      queryFn: getQueryFn({ on401: "throw" }),
      refetchInterval: false,
      refetchOnWindowFocus: true,
      staleTime: 5 * 60 * 1000,
      retry: 1,
    },
    mutations: {
      retry: false,
    },
  },
});
