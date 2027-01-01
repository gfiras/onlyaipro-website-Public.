"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { createClient, type Session } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const authClient = supabaseUrl && publishableKey
  ? createClient(supabaseUrl, publishableKey, { auth: { persistSession: true, autoRefreshToken: true } })
  : null;

type Rate = {
  id: string;
  service_code: string;
  service_name: string;
  amount: number;
  currency: string;
  billing_interval: string;
  verified: boolean;
  active: boolean;
  effective_at: string | null;
  verified_at: string | null;
  verification_notes: string | null;
};

export default function AdminServiceRatesPage() {
  const [session, setSession] = useState<Session | null>(null);
  const [rates, setRates] = useState<Rate[]>([]);
  const [code, setCode] = useState("solution_setup");
  const [name, setName] = useState("OnlyAiPro solution setup");
  const [amount, setAmount] = useState("");
  const [interval, setInterval] = useState("one_time");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [approvalNotes, setApprovalNotes] = useState<Record<string, string>>({});

  const isAdmin = session?.user.app_metadata?.role === "admin";

  useEffect(() => {
    if (!authClient) return;
    authClient.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = authClient.auth.onAuthStateChange((_event, nextSession) => setSession(nextSession));
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session || !isAdmin) return;
    let active = true;
    setLoading(true);
    fetch("/api/admin/service-rates", {
      headers: { Authorization: `Bearer ${session.access_token}` },
      cache: "no-store"
    })
      .then(async (response) => {
        const payload = await response.json() as { rates?: Rate[]; error?: string };
        if (!response.ok) throw new Error(payload.error ?? "Could not load service price book.");
        if (active) setRates(payload.rates ?? []);
      })
      .catch((error: unknown) => {
        if (active) setMessage(error instanceof Error ? error.message : "Could not load service price book.");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [session, isAdmin]);

  async function approveRate(rateId: string) {
    if (!session) return;
    const verificationNotes = approvalNotes[rateId]?.trim() ?? "";
    if (verificationNotes.length < 20) {
      setMessage("Add an approval note of at least 20 characters before activating this rate.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/admin/service-rates", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`
        },
        body: JSON.stringify({ rate_id: rateId, verification_notes: verificationNotes })
      });
      const payload = await response.json() as { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Could not approve service rate.");
      setMessage("Service rate approved and activated. It can now be included in eligible customer quotes.");
      const refresh = await fetch("/api/admin/service-rates", {
        headers: { Authorization: `Bearer ${session.access_token}` },
        cache: "no-store"
      });
      const refreshed = await refresh.json() as { rates?: Rate[] };
      if (refresh.ok) setRates(refreshed.rates ?? []);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unexpected error.");
    } finally {
      setBusy(false);
    }
  }

  async function saveDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/admin/service-rates", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`
        },
        body: JSON.stringify({
          service_code: code,
          service_name: name,
          amount,
          currency: "USD",
          billing_interval: interval
        })
      });
      const payload = await response.json() as { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Could not save service rate.");
      setMessage("Draft rate saved. It is inactive and unverified, so it cannot appear in a customer quote.");
      const refresh = await fetch("/api/admin/service-rates", {
        headers: { Authorization: `Bearer ${session.access_token}` },
        cache: "no-store"
      });
      const refreshed = await refresh.json() as { rates?: Rate[] };
      if (refresh.ok) setRates(refreshed.rates ?? []);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unexpected error.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="content-page admin-page">
      <Link href="/admin">← Catalog administration</Link>
      <span className="kicker">PRIVATE WORKSPACE</span>
      <h1>OnlyAiPro service price book</h1>
      <p className="lead">
        Record proposed internal service rates in USD. Drafts stay inactive until an administrator
        explicitly approves them with an audit note. Only approved active rates can enter customer quotes.
      </p>
      {!session ? (
        <section className="detail-panel">
          <h2>Administrator sign-in required</h2>
          <p>Sign in through the catalog administration page, then return here.</p>
          <Link className="primary-link" href="/admin">Open administrator sign-in</Link>
        </section>
      ) : !isAdmin ? (
        <section className="detail-panel"><p>Administrator access required.</p></section>
      ) : (
        <>
          <form className="admin-form detail-panel" onSubmit={saveDraft}>
            <h2>New or update a draft rate</h2>
            <label>
              Service code
              <input required pattern="[a-z0-9]+(_[a-z0-9]+)*" maxLength={80} value={code} onChange={(event) => setCode(event.target.value)} />
            </label>
            <label>
              Service name
              <input required maxLength={160} value={name} onChange={(event) => setName(event.target.value)} />
            </label>
            <label>
              Amount (USD)
              <input required type="number" min="0" max="999999999.99" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} />
            </label>
            <label>
              Billing interval
              <select value={interval} onChange={(event) => setInterval(event.target.value)}>
                <option value="one_time">One time</option>
                <option value="month">Monthly</option>
                <option value="year">Yearly</option>
              </select>
            </label>
            <button className="primary-link" disabled={busy}>{busy ? "Saving…" : "Save inactive draft rate"}</button>
          </form>
          <section className="detail-panel admin-queue">
            <h2>Service rates</h2>
            {loading ? <p>Loading service price book…</p> : rates.length === 0 ? <p>No service rates recorded.</p> : rates.map((rate) => (
              <article className="admin-row" key={rate.id}>
                <div>
                  <strong>{rate.service_name}</strong>
                  <small>{rate.service_code} · {rate.billing_interval}</small>
                  <small>{rate.amount.toFixed(2)} {rate.currency}</small>
                </div>
                <div className="admin-rate-review">
                  <span className="status-pill">{rate.active && rate.verified ? "Active / verified" : "Draft / inactive"}</span>
                  {rate.active && rate.verified ? (
                    <small>Approved {rate.verified_at ? new Date(rate.verified_at).toLocaleString() : ""}. {rate.verification_notes ?? ""}</small>
                  ) : (
                    <>
                      <label>
                        Approval note (minimum 20 characters)
                        <textarea
                          minLength={20}
                          maxLength={1200}
                          value={approvalNotes[rate.id] ?? ""}
                          onChange={(event) => setApprovalNotes((current) => ({ ...current, [rate.id]: event.target.value }))}
                        />
                      </label>
                      <button type="button" disabled={busy || (approvalNotes[rate.id]?.trim().length ?? 0) < 20} onClick={() => approveRate(rate.id)}>
                        {busy ? "Saving…" : "Approve and activate"}
                      </button>
                    </>
                  )}
                </div>
              </article>
            ))}
          </section>
        </>
      )}
      {message && <p role="status" className="admin-message">{message}</p>}
    </main>
  );
}
