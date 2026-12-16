"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { MetricTrade, Summary } from "@/lib/journal/metrics";
import { summarize } from "@/lib/journal/metrics";
import { createClient } from "@/lib/supabase/client";
import type { JournalAccountRow, JournalTradeRow } from "./types";

/**
 * Lädt Konten und Trades einmalig im Layout des Archivs. Weil der Provider im
 * Layout hängt, überlebt der State den Wechsel zwischen Übersicht, Dashboard,
 * Trades und Tages-Ansicht — kein Nachladen bei jedem Tab-Klick.
 *
 * Seit 16.12.2026 nur lesend: kein Standardkonto mehr anlegen, keine
 * Schreibwege. Das neue Journal ist DAD Journal (`/trading-journal`).
 */

interface JournalContextValue {
  accounts: JournalAccountRow[];
  activeAccountId: string;
  activeAccount: JournalAccountRow | null;
  setActiveAccountId: (id: string) => void;
  trades: JournalTradeRow[];
  metricTrades: MetricTrade[];
  summary: Summary;
  loading: boolean;
}

const JournalContext = createContext<JournalContextValue | null>(null);

const STORAGE_KEY = "cc:journal:activeAccount";

export function toMetricTrade(row: JournalTradeRow): MetricTrade {
  return {
    // net_pnl ist eine generierte Spalte; der Fallback greift nur, falls eine
    // Zeile älter als Migration 060 wäre.
    pnl: Number(row.net_pnl ?? row.gross_pnl),
    date: row.trade_date,
    exitTime: row.exit_time,
  };
}

export function JournalProvider({ children }: { children: React.ReactNode }) {
  const supabase = useMemo(() => createClient(), []);
  const [accounts, setAccounts] = useState<JournalAccountRow[]>([]);
  const [activeAccountId, setActiveAccountIdState] = useState("");
  const [trades, setTrades] = useState<JournalTradeRow[]>([]);
  const [loading, setLoading] = useState(true);

  const setActiveAccountId = useCallback((id: string) => {
    setActiveAccountIdState(id);
    try {
      window.localStorage.setItem(STORAGE_KEY, id);
    } catch {
      // Private-Mode o. ä. — die Auswahl gilt dann nur für diese Sitzung.
    }
  }, []);

  const reloadAccounts = useCallback(async () => {
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) return;

    const { data } = await supabase
      .from("journal_accounts")
      .select("id,name,broker,currency,created_at")
      .eq("user_id", auth.user.id)
      .order("created_at", { ascending: true });

    const list = (data ?? []) as JournalAccountRow[];

    setAccounts(list);
    if (list.length === 0) return;

    let stored: string | null = null;
    try {
      stored = window.localStorage.getItem(STORAGE_KEY);
    } catch {
      stored = null;
    }

    setActiveAccountIdState((prev) => {
      if (prev && list.some((a) => a.id === prev)) return prev;
      if (stored && list.some((a) => a.id === stored)) return stored;
      return list[0].id;
    });
  }, [supabase]);

  /** Reines Laden ohne State-Effekt — der Aufrufer entscheidet, ob er das Ergebnis noch will. */
  const fetchTrades = useCallback(
    async (accountId: string): Promise<JournalTradeRow[]> => {
      if (!accountId) return [];
      const { data, error } = await supabase
        .from("journal_trades")
        .select("*")
        .eq("account_id", accountId)
        .order("exit_time", { ascending: false });
      return error ? [] : ((data ?? []) as JournalTradeRow[]);
    },
    [supabase],
  );

  useEffect(() => {
    void (async () => {
      setLoading(true);
      await reloadAccounts();
      setLoading(false);
    })();
  }, [reloadAccounts]);

  useEffect(() => {
    // Abbruch-Guard: wechselt der Nutzer schnell das Konto, darf die langsamere
    // Antwort des alten Kontos die des neuen nicht überschreiben.
    let cancelled = false;
    void (async () => {
      const rows = await fetchTrades(activeAccountId);
      if (!cancelled) setTrades(rows);
    })();
    return () => {
      cancelled = true;
    };
  }, [activeAccountId, fetchTrades]);

  const metricTrades = useMemo(() => trades.map(toMetricTrade), [trades]);
  const summary = useMemo(() => summarize(metricTrades), [metricTrades]);
  const activeAccount = useMemo(
    () => accounts.find((a) => a.id === activeAccountId) ?? null,
    [accounts, activeAccountId],
  );

  const value = useMemo<JournalContextValue>(
    () => ({
      accounts,
      activeAccountId,
      activeAccount,
      setActiveAccountId,
      trades,
      metricTrades,
      summary,
      loading,
    }),
    [
      accounts,
      activeAccountId,
      activeAccount,
      setActiveAccountId,
      trades,
      metricTrades,
      summary,
      loading,
    ],
  );

  return <JournalContext.Provider value={value}>{children}</JournalContext.Provider>;
}

export function useJournal(): JournalContextValue {
  const ctx = useContext(JournalContext);
  if (!ctx) throw new Error("useJournal muss innerhalb von <JournalProvider> verwendet werden.");
  return ctx;
}
