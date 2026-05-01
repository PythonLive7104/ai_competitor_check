import { useQuery } from "@tanstack/react-query";
import { useLayoutEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { Input } from "../components/ui/Input";
import { apiFetch } from "../services/apiClient";
import { me } from "../services/authService";
import { useThemeStore } from "../store/themeStore";

export function MarketingPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [sent, setSent] = useState<string | null>(null);
  const { dark } = useThemeStore();

  useLayoutEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);

  const { data: user, isFetched } = useQuery({
    queryKey: ["me"],
    queryFn: me,
    retry: false,
    staleTime: 60_000,
  });

  const signedIn = Boolean(user);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setSent(null);
    try {
      await apiFetch("/contact/", {
        method: "POST",
        body: JSON.stringify({ name, email, message }),
      });
      setSent("Thanks — we received your message.");
    } catch {
      setSent("Could not send right now — try again.");
    }
  }

  return (
    <div className="min-h-screen bg-white text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <header className="border-b border-slate-200/80 dark:border-slate-800">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-6">
          <span className="text-sm font-semibold text-indigo-600 dark:text-indigo-400">Compintel</span>
          <div className="flex flex-wrap items-center justify-end gap-3">
            {!isFetched ? (
              <span className="text-xs text-slate-400">…</span>
            ) : signedIn && user ? (
              <>
                <span className="hidden text-xs text-slate-500 sm:inline dark:text-slate-400">
                  {user.display_name || user.email}
                </span>
                <Link
                  className="text-sm font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-400"
                  to="/app"
                >
                  Dashboard
                </Link>
              </>
            ) : (
              <>
                <Link className="text-sm text-slate-600 hover:text-slate-900 dark:text-slate-300" to="/login">
                  Sign in
                </Link>
                <Link to="/signup">
                  <Button className="!py-1.5 !text-xs">Start free trial</Button>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-20 px-6 py-16">
        <section className="space-y-6">
          <p className="text-sm font-medium text-indigo-600 dark:text-indigo-400">Competitive intelligence</p>
          <h1 className="max-w-2xl text-4xl font-semibold tracking-tight sm:text-5xl">
            Track competitors. Detect changes. Act faster.
          </h1>
          <p className="max-w-xl text-slate-600 dark:text-slate-300">
            URL-based monitoring, structured snapshots, and AI briefs you can export and share — without the enterprise
            bloat.
          </p>
          {signedIn && user ? (
            <div className="flex flex-wrap items-center gap-3">
              <Link to="/app">
                <Button type="button">Go to dashboard</Button>
              </Link>
              <span className="text-sm text-slate-500 dark:text-slate-400">Signed in as {user.email}</span>
            </div>
          ) : (
            <Link to="/signup">
              <Button>Start free trial</Button>
            </Link>
          )}
          {isFetched && signedIn && user ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Competitors you add are{" "}
              <strong className="font-medium text-slate-700 dark:text-slate-300">scraped automatically</strong> — we
              fetch the homepage and store a text snapshot for monitoring and reports.
            </p>
          ) : null}
        </section>

        <section className="grid gap-4 sm:grid-cols-3">
          {[
            {
              t: "Automated monitoring",
              d: "Add a competitor URL — we auto-fetch the homepage and save a clean text snapshot (plus manual refresh anytime).",
            },
            { t: "AI-powered insights", d: "Weekly, change, and strategy briefs with consistent structure." },
            { t: "Exportable reports", d: "PDF export and read-only public links for stakeholders." },
          ].map((x) => (
            <Card key={x.t} className="p-5">
              <div className="font-medium">{x.t}</div>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{x.d}</p>
            </Card>
          ))}
        </section>

        <section>
          <h2 className="text-2xl font-semibold">Pricing</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Card className="p-5">
              <div className="text-sm font-semibold">Free</div>
              <div className="mt-2 text-3xl font-semibold">$0</div>
              <ul className="mt-3 space-y-2 text-sm text-slate-600 dark:text-slate-300">
                <li>3 competitors</li>
                <li>Manual refresh</li>
              </ul>
            </Card>
            <Card className="border-indigo-200 p-5 dark:border-indigo-900/50">
              <div className="text-sm font-semibold">Pro</div>
              <div className="mt-2 text-3xl font-semibold">$29/mo</div>
              <ul className="mt-3 space-y-2 text-sm text-slate-600 dark:text-slate-300">
                <li>Unlimited competitors</li>
                <li>Full AI briefs</li>
              </ul>
            </Card>
          </div>
        </section>

        <section>
          <h2 className="text-2xl font-semibold">Testimonials</h2>
          <div className="mt-4 grid gap-4 md:grid-cols-3">
            {[
              {
                q: "We finally stopped losing track of competitor positioning every quarter.",
                a: "Jordan — PM, B2B SaaS",
              },
              {
                q: "Exports are clean enough to hand to execs without cleanup.",
                a: "Riya — Founder",
              },
              {
                q: "It’s the first CI tool my team actually opens weekly.",
                a: "Mateo — Product Marketing",
              },
            ].map((t) => (
              <Card key={t.a} className="p-5 text-sm">
                <p className="text-slate-700 dark:text-slate-200">“{t.q}”</p>
                <p className="mt-3 text-xs text-slate-500">{t.a}</p>
              </Card>
            ))}
          </div>
        </section>

        <section className="grid gap-8 md:grid-cols-2">
          <div>
            <h2 className="text-2xl font-semibold">Contact</h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              Tell us what you’re trying to monitor — we read every note.
            </p>
          </div>
          <Card className="p-6">
            <form className="space-y-4" onSubmit={(e) => void send(e)}>
              <Input placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} />
              <Input
                type="email"
                placeholder="Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
              <textarea
                className="min-h-[120px] w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-900"
                placeholder="Message"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                required
              />
              <Button type="submit" className="w-full">
                Send
              </Button>
              {sent && <p className="text-sm text-emerald-600 dark:text-emerald-400">{sent}</p>}
            </form>
          </Card>
        </section>

        <footer className="border-t border-slate-200 pt-8 text-xs text-slate-500 dark:border-slate-800">
          <div className="flex flex-wrap gap-4">
            <span>Product</span>
            <span>Pricing</span>
            <span>Terms</span>
            <span>Privacy</span>
          </div>
        </footer>
      </main>
    </div>
  );
}
