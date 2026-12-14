"use client";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { api } from "@/lib/api";
import type { HomeData } from "@/lib/home-types";

type HomeResource = { data: HomeData | null; error: string; loading: boolean; retry: () => void };
const Context = createContext<HomeResource | null>(null);
export function HomeDataProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<HomeData | null>(null), [error, setError] = useState(""), [loading, setLoading] = useState(true), [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true; setLoading(true); setError("");
    void api<HomeData>("/home").then((result) => { if (active) setData(result); }).catch((error: Error) => { if (active) setError(error.message); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [attempt]);
  return <Context.Provider value={{ data, error, loading, retry: () => setAttempt((value) => value + 1) }}>{children}</Context.Provider>;
}
export function useHomeData() { const value = useContext(Context); if (!value) throw new Error("HomeDataProvider is required"); return value; }
